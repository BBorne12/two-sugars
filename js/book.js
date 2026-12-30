// Building, checking and merging books. Pure functions only, so they are easy to test.
import { CHALLENGES, byId } from './challenges.js';

export const COVER_IDS = ['cherry', 'leaf', 'enamel', 'apricot', 'plum'];
const RESERVES = 12;
export const MAX_PHOTOS = 8;

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('');

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const plainName = (s) => s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');

/** Usable shops in a random order that favors real coffee places with good details. */
export function rankShops(shops, { skipChains = true, exclude = new Set(), rng = Math.random } = {}) {
  const seen = new Set();
  return shops
    .filter((s) => !s.skip && !exclude.has(s.id) && !(skipChains && s.chain))
    .map((s) => {
      const weight = 1 + (s.coffee ? 30 : 0) + (s.hours ? 1.5 : 0) + (s.web ? 1.5 : 0);
      return { s, key: rng() ** (1 / weight) };
    })
    .sort((x, y) => y.key - x.key)
    .map((x) => x.s)
    .filter((s) => {
      const k = plainName(s.name) || s.id;
      return !seen.has(k) && seen.add(k);
    });
}

/** Challenges you haven't had yet come first, with the moods spread evenly. */
export function pickChallenges(n, used = new Set(), rng = Math.random) {
  const spread = (list) => {
    const piles = {};
    for (const ch of shuffle(list, rng)) (piles[ch.mood] ||= []).push(ch.id);
    const order = shuffle(Object.values(piles), rng);
    const out = [];
    while (order.some((p) => p.length)) for (const p of order) if (p.length) out.push(p.pop());
    return out;
  };
  const fresh = spread(CHALLENGES.filter((x) => !used.has(x.id)));
  const again = spread(CHALLENGES.filter((x) => used.has(x.id)));
  return shuffle([...fresh, ...again].slice(0, n), rng);
}

export const slim = ({ id, name, lat, lon, street, city, hours, web, dist }) => ({
  id, name, lat: +lat.toFixed(5), lon: +lon.toFixed(5), street, city, hours, web, dist,
});

export function usedIn(books) {
  const shops = new Set();
  const challenges = new Set();
  for (const b of books) {
    for (const p of b.pages) {
      shops.add(p.shop.id);
      challenges.add(p.ch);
    }
    for (const id of b.gone) shops.add(id);
  }
  return { shops, challenges };
}

export function makeBook({ place, radius, count, skipChains, names, shops, books = [], rng = Math.random, now = Date.now() }) {
  const used = usedIn(books);
  const ranked = rankShops(shops, { skipChains, exclude: used.shops, rng }).map(slim);
  const chosen = ranked.slice(0, count);
  const challenges = pickChallenges(chosen.length, used.challenges, rng);
  return {
    id: newId(),
    label: place.label,
    lat: place.lat,
    lon: place.lon,
    radius,
    skipChains,
    names: [...names],
    cover: COVER_IDS[books.length % COVER_IDS.length],
    made: now,
    deleted: 0,
    vetoes: ['', ''],
    gone: [],
    spare: ranked.slice(count, count + RESERVES),
    pages: chosen.map((shop, i) => ({
      id: String(i + 1),
      shop,
      ch: challenges[i],
      flip: rng() < 0.5,
      status: 'sealed',
      at: now,
      log: null,
    })),
  };
}

/** The challenge text with your names in it. */
export function challengeFor(page, names) {
  const ch = byId[page.ch] || CHALLENGES[0];
  const [a, b] = page.flip ? [names[1], names[0]] : names;
  return { ...ch, text: ch.text.replaceAll('{a}', a).replaceAll('{b}', b) };
}

// ---- Checking data that came from a link or a backup file ----

const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, lo, hi, or = 0) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
const link = (v) => (/^https?:\/\//i.test(str(v, 500)) ? str(v, 500) : '');
const idOf = (v) => str(v, 40).replace(/[^\w-]/g, '');

const cleanShop = (s) => ({
  id: idOf(s?.id),
  name: str(s?.name, 120) || 'Coffee shop',
  lat: num(s?.lat, -90, 90),
  lon: num(s?.lon, -180, 180),
  street: str(s?.street, 120),
  city: str(s?.city, 80),
  hours: str(s?.hours, 200),
  web: link(s?.web),
  dist: num(s?.dist, 0, 1e6),
});

export const cleanLog = (l) =>
  l && typeof l === 'object'
    ? {
        date: /^\d{4}-\d\d-\d\d$/.test(l.date) ? l.date : '',
        orders: [str(l.orders?.[0], 120), str(l.orders?.[1], 120)],
        stars: [Math.round(num(l.stars?.[0], 0, 5)), Math.round(num(l.stars?.[1], 0, 5))],
        note: str(l.note, 2000),
        again: l.again === true,
        photos: (Array.isArray(l.photos) ? l.photos : []).map(idOf).filter(Boolean).slice(0, MAX_PHOTOS),
      }
    : null;

export function cleanBook(raw) {
  if (!raw || !Array.isArray(raw.pages) || !raw.pages.length || !idOf(raw.id)) throw new Error('That isn’t a Two Sugars book.');
  return {
    id: idOf(raw.id),
    label: str(raw.label, 80) || 'Somewhere',
    lat: num(raw.lat, -90, 90),
    lon: num(raw.lon, -180, 180),
    radius: num(raw.radius, 100, 100000, 8000),
    skipChains: raw.skipChains !== false,
    names: [str(raw.names?.[0], 40) || 'You', str(raw.names?.[1], 40) || 'Your partner'],
    cover: COVER_IDS.includes(raw.cover) ? raw.cover : COVER_IDS[0],
    made: num(raw.made, 0, 1e14),
    deleted: num(raw.deleted, 0, 1e14),
    vetoes: [idOf(raw.vetoes?.[0]), idOf(raw.vetoes?.[1])],
    gone: (Array.isArray(raw.gone) ? raw.gone : []).slice(0, 200).map(idOf),
    spare: (Array.isArray(raw.spare) ? raw.spare : []).slice(0, 40).map(cleanShop),
    pages: raw.pages.slice(0, 60).map((p, i) => ({
      id: idOf(p?.id) || String(i + 1),
      shop: cleanShop(p?.shop),
      ch: byId[p?.ch] ? p.ch : CHALLENGES[i % CHALLENGES.length].id,
      flip: p?.flip === true,
      status: ['sealed', 'open', 'done'].includes(p?.status) ? p.status : 'sealed',
      at: num(p?.at, 0, 1e14),
      log: cleanLog(p?.log) || (p?.status === 'done' ? cleanLog({}) : null),
    })),
  };
}

// ---- Merging two copies of the same book, when we don't know what they started from (links, backups) ----

const RANK = { sealed: 0, open: 1, done: 2 };

function mergeLog(newer, older) {
  if (!newer || !older) return newer || older;
  const pair = (k) => [0, 1].map((i) => newer[k][i] || older[k][i]);
  return {
    date: newer.date || older.date,
    orders: pair('orders'),
    stars: pair('stars'),
    note: newer.note || older.note,
    again: newer.again,
    photos: [...new Set([...older.photos, ...newer.photos])].slice(0, MAX_PHOTOS),
  };
}

/** Combine both phones' copies. Nothing either of you wrote is dropped for a blank. */
export function mergeBook(mine, theirs) {
  const other = Object.fromEntries(theirs.pages.map((p) => [p.id, p]));
  return {
    ...mine,
    vetoes: [0, 1].map((i) => mine.vetoes[i] || theirs.vetoes[i]),
    gone: [...new Set([...mine.gone, ...theirs.gone])],
    pages: mine.pages.map((p) => {
      const q = other[p.id];
      if (!q) return p;
      const lead = RANK[p.status] !== RANK[q.status] ? (RANK[p.status] > RANK[q.status] ? p : q) : p.at >= q.at ? p : q;
      const [newer, older] = p.at >= q.at ? [p, q] : [q, p];
      return { ...lead, at: Math.max(p.at, q.at), log: mergeLog(newer.log, older.log) };
    }),
  };
}

// ---- Merging changes made on two devices since they last agreed ----

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Take whichever side changed. If both did, `both` decides. */
const changed = (base, mine, theirs, both) => (same(mine, theirs) || same(theirs, base) ? mine : same(mine, base) ? theirs : both);

function mergeNote(base, mine, theirs, mineNewer) {
  const both = mine.includes(theirs) ? mine : theirs.includes(mine) ? theirs : (mineNewer ? [theirs, mine] : [mine, theirs]).join('\n\n');
  return changed(base, mine, theirs, both).slice(0, 2000);
}

/** Changes from both devices to one date's log. Blanking something out counts as a change. */
export function mergeLogs(base, mine, theirs, mineNewer = true) {
  if (!mine || !theirs) return mine || theirs;
  const b = base || cleanLog({});
  const newer = (k, i) => changed(b[k][i], mine[k][i], theirs[k][i], mineNewer ? mine[k][i] : theirs[k][i]);
  const photos = [...new Set([...theirs.photos, ...mine.photos])];
  return {
    date: changed(b.date, mine.date, theirs.date, mineNewer ? mine.date : theirs.date),
    orders: [newer('orders', 0), newer('orders', 1)],
    stars: [newer('stars', 0), newer('stars', 1)],
    note: mergeNote(b.note, mine.note, theirs.note, mineNewer),
    again: changed(b.again, mine.again, theirs.again, mineNewer ? mine.again : theirs.again),
    // Both people's new photos stay. One that either of you took off is gone.
    photos: photos.filter((id) => !b.photos.includes(id) || (mine.photos.includes(id) && theirs.photos.includes(id))).slice(0, MAX_PHOTOS),
  };
}

function mergePage(base, mine, theirs) {
  const mineNewer = mine.at >= theirs.at;
  const higher = RANK[mine.status] >= RANK[theirs.status] ? mine.status : theirs.status;
  const status = changed(base.status, mine.status, theirs.status, higher);
  // If only one device finished the date, that is the shop and challenge you actually did.
  const didIt = mine.status !== theirs.status && status === 'done' ? (mine.status === 'done' ? mine : theirs) : null;
  const pick = (k) => (didIt ? didIt[k] : changed(base[k], mine[k], theirs[k], mineNewer ? mine[k] : theirs[k]));
  return {
    id: mine.id,
    shop: pick('shop'),
    ch: pick('ch'),
    flip: pick('flip'),
    status,
    at: Math.max(mine.at, theirs.at),
    log: mergeLogs(base.log, mine.log, theirs.log, mineNewer),
  };
}

/** `base` is the version both devices last agreed on. */
export function mergeThree(base, mine, theirs) {
  if (!base) return cleanBook({ ...mergeBook(mine, theirs), names: theirs.names, deleted: theirs.deleted });
  const find = (book, id) => book.pages.find((p) => p.id === id);
  const pages = mine.pages.map((p) => {
    const t = find(theirs, p.id);
    return t ? mergePage(find(base, p.id) || t, p, t) : p;
  });
  const gone = [...new Set([...theirs.gone, ...mine.gone])];
  const used = new Set([...gone, ...pages.map((p) => p.shop.id)]);
  return cleanBook({
    ...theirs,
    names: changed(base.names, mine.names, theirs.names, theirs.names),
    deleted: changed(base.deleted, mine.deleted, theirs.deleted, theirs.deleted),
    vetoes: [0, 1].map((i) => changed(base.vetoes[i], mine.vetoes[i], theirs.vetoes[i], theirs.vetoes[i])),
    gone,
    spare: changed(base.spare, mine.spare, theirs.spare, theirs.spare).filter((s) => !used.has(s.id)),
    pages,
  });
}

// ---- Numbers for the shelf ----

export function tally(books, names) {
  const done = books.flatMap((b) => b.pages.filter((p) => p.status === 'done').map((p) => ({ ...p, book: b })));
  // A shared book may list the two of you in the other order, so match by name.
  const avg = (name) => {
    const v = done.map((p) => p.log?.stars[p.book.names.indexOf(name)]).filter(Boolean);
    return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0;
  };
  const score = (p) => (p.log ? p.log.stars[0] + p.log.stars[1] : 0);
  const best = [...done].sort((x, y) => score(y) - score(x))[0];
  return {
    dates: done.length,
    towns: new Set(done.map((p) => p.book.label)).size,
    averages: names.map(avg),
    best: best && score(best) ? best : null,
  };
}
