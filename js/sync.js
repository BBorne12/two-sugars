// Keeps this device and the shared shelf the same.
//
// For every row we remember the version this device and the shelf last agreed on (the "base").
// Anything different from the base is a change to send; if the shelf changed too, the two are merged.
import { cleanBook, mergeThree } from './book.js';

const NAMES = 'us';

const cleanNames = (d) => ({
  names: [0, 1].map((i) => String(d?.names?.[i] ?? '').slice(0, 40)),
  at: Number.isFinite(d?.at) ? d.at : 0,
});
const clean = (id, data) => (id === NAMES ? cleanNames(data) : cleanBook(data));
// Always compared in cleaned form, because the database doesn't keep the order of fields.
const text = (id, data) => JSON.stringify(clean(id, data));

function merge(id, base, mine, theirs) {
  if (id !== NAMES) return mergeThree(base, mine, theirs);
  if (!base) return theirs; // a device that just signed in takes the names you already chose
  return mine.at > theirs.at ? mine : theirs;
}

/**
 * state:  { names, namesAt, books }, the live object the app draws from
 * cloud:  listItems, getItems, insertItem, updateItem, knownPhotos, sendPhoto
 * photos: get(id) → base64 or null
 * meta:   load() / save() for { base, sent }
 */
export function makeSync({ state, saveState, cloud, photos, meta, onChange = () => {}, onStatus = () => {} }) {
  let running = null;
  let again = false;
  let photosChecked = false; // each time the app opens, make sure every photo really is on the shelf

  const localDocs = () => {
    const docs = new Map(state.books.map((b) => [b.id, b]));
    if (state.names) docs.set(NAMES, { names: state.names, at: state.namesAt || 0 });
    return docs;
  };
  const photoIds = () => [...new Set(state.books.flatMap((b) => b.pages.flatMap((p) => p.log?.photos || [])))];
  const putLocal = (id, data) => {
    if (id === NAMES) {
      state.names = data.names;
      state.namesAt = data.at;
      return;
    }
    const i = state.books.findIndex((b) => b.id === id);
    if (i < 0) state.books.push(data);
    else state.books[i] = data;
  };

  async function pull(m) {
    const rows = await cloud.listItems();
    // Nothing is ever deleted there, and versions only go up. A missing row or an older version
    // means the database was emptied or put back to an earlier day: fill it again from here.
    const there = new Map(rows.map((r) => [r.id, r.rev]));
    for (const id of Object.keys(m.base)) {
      if (there.get(id) >= m.base[id].rev) continue;
      delete m.base[id];
      photosChecked = false;
    }
    const stale = rows.filter((r) => m.base[r.id]?.rev !== r.rev).map((r) => r.id);
    let touched = false;
    for (let i = 0; i < stale.length; i += 20) {
      for (const row of await cloud.getItems(stale.slice(i, i + 20))) {
        let theirs;
        try {
          theirs = clean(row.id, row.data);
        } catch {
          continue; // written by a newer version of the app: leave it alone
        }
        // Read this device's copy only now, so nothing typed during the download is missed.
        const mine = localDocs().get(row.id);
        const merged = mine ? merge(row.id, m.base[row.id]?.data, clean(row.id, mine), theirs) : theirs;
        if (!mine || text(row.id, mine) !== text(row.id, merged)) {
          putLocal(row.id, merged);
          touched = true;
        }
        m.base[row.id] = { rev: row.rev, data: theirs };
      }
    }
    if (touched) {
      state.books.sort((a, b) => a.made - b.made);
      saveState();
    }
    meta.save(m);
    if (touched) onChange();
  }

  async function push(m) {
    let conflict = false;
    for (const [id, doc] of localDocs()) {
      const sending = clean(id, doc);
      const base = m.base[id];
      if (base && text(id, base.data) === JSON.stringify(sending)) continue;
      const rev = base ? await cloud.updateItem(id, base.rev, sending) : await cloud.insertItem(id, sending);
      if (rev == null) {
        conflict = true;
        continue;
      }
      m.base[id] = { rev, data: sending };
      meta.save(m);
    }
    return conflict;
  }

  async function sendPhotos(m) {
    const sent = new Set(photosChecked ? m.sent : []);
    const waiting = photoIds().filter((id) => !sent.has(id));
    // Ask first, so a photo another device already sent isn't uploaded twice.
    for (let i = 0; i < waiting.length; i += 50) for (const id of await cloud.knownPhotos(waiting.slice(i, i + 50))) sent.add(id);
    m.sent = [...sent];
    meta.save(m);
    photosChecked = true;
    for (const id of waiting) {
      if (sent.has(id)) continue;
      const jpeg = await photos.get(id);
      if (!jpeg) continue; // taken on another device, which will send it
      await cloud.sendPhoto(id, jpeg);
      sent.add(id);
      m.sent = [...sent];
      meta.save(m);
    }
  }

  async function once() {
    const m = meta.load();
    for (let tries = 0; tries < 6; tries++) {
      await pull(m);
      if (!(await push(m))) {
        await sendPhotos(m);
        return;
      }
    }
    throw new Error('Another device kept changing the same thing.');
  }

  /** True if something on this device isn't on the shelf yet. */
  async function pending() {
    const m = meta.load();
    for (const [id, doc] of localDocs()) if (!m.base[id] || text(id, m.base[id].data) !== text(id, doc)) return true;
    for (const id of photoIds())
      if (!m.sent.includes(id) && (await photos.get(id))) return true;
    return false;
  }

  /** Sync now. Calls made while one is running are folded into one more round. */
  function run() {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      onStatus('busy');
      try {
        do {
          again = false;
          await once();
        } while (again);
        onStatus('ok');
        return true;
      } catch (e) {
        onStatus(e.code === 'offline' ? 'offline' : e.code === 'signed_out' ? 'signed_out' : 'error', e);
        return false;
      } finally {
        running = null;
      }
    })();
    return running;
  }

  return { run, pending };
}
