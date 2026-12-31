import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanBook, cleanVisit, makeBook } from '../js/book.js';
import { makeSync } from '../js/sync.js';

const shops = Array.from({ length: 6 }, (_, i) => ({ id: `n${i}`, name: `Shop ${i}`, lat: 39.7 + i / 1000, lon: -104.9, dist: 111 * i }));
const newBook = () => makeBook({ label: 'Denver', place: { lat: 39.7, lon: -104.9 }, radius: 8000, skipChains: true, names: ['Ana', 'Bo'], found: { shops, unsure: [], partial: false }, now: 1000 });
const copy = (x) => structuredClone(x);
// Postgres hands fields back in its own order, so the pretend account does too.
const reorder = (v) => (Array.isArray(v) ? v.map(reorder) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().reverse().map((k) => [k, reorder(v[k])])) : v);

function account() {
  const rows = new Map();
  const photos = new Map();
  const offline = () => Object.assign(new Error('offline'), { code: 'offline' });
  return {
    rows, photos, down: false, writes: 0, before: null,
    check() { if (this.down) throw offline(); },
    async listItems() { this.check(); return [...rows].map(([id, r]) => ({ id, rev: r.rev })); },
    async getItems(ids) { this.check(); return ids.map((id) => ({ id, rev: rows.get(id).rev, data: reorder(copy(rows.get(id).data)) })); },
    async insertItem(id, data) { this.check(); await this.before?.(id); if (rows.has(id)) return null; this.writes++; rows.set(id, { rev: 1, data: copy(data) }); return 1; },
    async updateItem(id, rev, data) { this.check(); await this.before?.(id); const r = rows.get(id); if (r.rev !== rev) return null; this.writes++; rows.set(id, { rev: rev + 1, data: copy(data) }); return rev + 1; },
    async knownPhotos(ids) { this.check(); return ids.filter((id) => photos.has(id)); },
    async sendPhoto(id, jpeg) { this.check(); assert.ok(!photos.has(id), 'sent twice'); photos.set(id, jpeg); },
  };
}

function device(cloud, start = {}) {
  const d = { state: { names: null, namesAt: 0, books: [], ...copy(start) }, photos: new Map(), meta: { base: {}, sent: [] }, changes: 0, status: '' };
  d.sync = makeSync({
    state: d.state, cloud, saveState() {}, photos: { get: async (id) => d.photos.get(id) || null },
    meta: { load: () => copy(d.meta), save: (m) => (d.meta = copy(m)) },
    onChange: () => d.changes++, onStatus: (s) => (d.status = s),
  });
  d.shop = (i) => d.state.books[0].shops.find((x) => x.id === `n${i}`);
  /** Rate a shop, or write about a visit there. */
  d.rate = (i, at, beans) => Object.assign(d.shop(i), { beans, at });
  d.visit = (i, at, fields, id = 'v1') => {
    const s = d.shop(i);
    const was = s.visits.find((v) => v.id === id);
    s.visits = [...s.visits.filter((v) => v.id !== id), cleanVisit({ date: '2026-01-02', ...was, ...fields, id, at })];
  };
  d.read = (i, id = 'v1') => d.shop(i).visits.find((v) => v.id === id);
  return d;
}
async function pair() {
  const cloud = account();
  const a = device(cloud, { names: ['Ana', 'Bo'], namesAt: 5, books: [newBook()] });
  const b = device(cloud);
  await a.sync.run();
  await b.sync.run();
  return { cloud, a, b };
}
const settle = async (...ds) => { for (let i = 0; i < 2; i++) for (const d of ds) assert.equal(await d.sync.run(), true); };

test('a new device gets everything', async () => {
  const { a, b } = await pair();
  assert.deepEqual(b.state.names, ['Ana', 'Bo']);
  assert.deepEqual(b.state.books, a.state.books);
});

test('nothing is sent when nothing changed', async () => {
  const { cloud, a, b } = await pair();
  const { writes } = cloud;
  await settle(a, b);
  assert.equal(cloud.writes, writes);
  assert.equal(b.changes, 1);
});

test('both people write about the same visit offline, and both halves survive', async () => {
  const { a, b } = await pair();
  a.rate(0, 2000, [4, 0]);
  a.visit(0, 2000, { orders: ['Latte', ''], note: 'Rainy', photos: ['pa'] });
  b.rate(0, 3000, [0, 5]);
  b.visit(0, 3000, { orders: ['', 'Mocha'], note: 'Great cake', photos: ['pb'] });
  await settle(a, b);
  for (const d of [a, b]) {
    assert.deepEqual(d.shop(0).beans, [4, 5]);
    assert.deepEqual(d.read(0).orders, ['Latte', 'Mocha']);
    assert.equal(d.read(0).note, 'Rainy\n\nGreat cake');
    assert.deepEqual([...d.read(0).photos].sort(), ['pa', 'pb']);
  }
  assert.deepEqual(a.state, b.state);
});

test('erasing a note, photo or rating sticks, and an old copy does not bring it back', async () => {
  const { a, b } = await pair();
  a.rate(0, 2000, [3, 3]);
  a.visit(0, 2000, { note: 'Oops', photos: ['p1', 'p2'] });
  await settle(a, b);
  a.rate(0, 3000, [0, 3]);
  a.visit(0, 3000, { note: '', photos: ['p2'] });
  await settle(b, a, b);
  assert.deepEqual(b.shop(0).beans, [0, 3]);
  assert.equal(b.read(0).note, '');
  assert.deepEqual(b.read(0).photos, ['p2']);
});

test('a deleted visit stays deleted, unless the other person was still writing in it', async () => {
  const { a, b } = await pair();
  a.visit(0, 2000, { note: 'one' }, 'v1');
  a.visit(0, 2000, { note: 'two' }, 'v2');
  await settle(a, b);
  a.shop(0).visits = [];
  b.visit(0, 3000, { note: 'two, and more' }, 'v2');
  await settle(a, b);
  for (const d of [a, b]) assert.deepEqual(d.shop(0).visits.map((v) => v.note), ['two, and more']);
});

test('shops added on two devices both arrive, and one taken out stays out', async () => {
  const { a, b } = await pair();
  const add = (d, id) => (d.state.books[0] = cleanBook({ ...d.state.books[0], shops: [...d.state.books[0].shops, { ...shops[0], id, name: id }] }));
  add(a, 'xa');
  add(b, 'xb');
  Object.assign(a.shop(2), { out: true, at: 2000 });
  await settle(a, b);
  for (const d of [a, b]) {
    assert.equal(d.state.books[0].shops.length, 8);
    assert.equal(d.shop(2).out, true);
  }
  assert.deepEqual(a.state, b.state);
});

test('a book from the scratch-off days is upgraded the same way everywhere, and only sent once it changes', async () => {
  const cloud = account();
  const page = (i) => ({ id: String(i + 1), shop: { ...shops[i], dist: 5 }, ch: 'order-for', flip: true, status: i ? 'open' : 'done', at: 100, log: i ? null : { date: '2026-01-02', orders: ['Latte', ''], stars: [4, 5], note: 'Hi', again: true, photos: [] } });
  const old = { id: 'old1', label: 'Denver', lat: 39.7, lon: -104.9, radius: 8000, skipChains: true, names: ['Ana', 'Bo'], cover: 'leaf', made: 1, deleted: 0, vetoes: ['', ''], gone: [], spare: [], pages: [0, 1, 2].map(page) };
  cloud.rows.set('old1', { rev: 3, data: old });
  const [a, b] = [device(cloud), device(cloud)];
  // B is a phone that last synced with the old app: its saved copies are still in the old form.
  b.meta = { base: { old1: { rev: 3, data: copy(old) } }, sent: [] };
  b.state.books = [cleanBook(old)];
  await settle(a, b);
  assert.equal(cloud.writes, 0);
  assert.deepEqual(a.state.books, b.state.books);
  assert.equal(a.shop(0).visits[0].note, 'Hi');
  a.rate(1, 5000, [5, 0]);
  b.rate(2, 5000, [0, 5]);
  await settle(a, b);
  assert.deepEqual(a.state.books, b.state.books);
  assert.deepEqual([b.shop(0).beans, b.shop(1).beans, b.shop(2).beans], [[4, 5], [5, 0], [0, 5]]);
  assert.equal(cloud.rows.get('old1').data.pages, undefined);
});

test('a save that loses the race is merged and sent again', async () => {
  const { cloud, a, b } = await pair();
  a.visit(0, 2000, { note: 'from A' });
  b.visit(1, 2000, { note: 'from B' });
  let raced = false;
  cloud.before = async () => {
    if (raced) return;
    raced = true;
    await b.sync.run(); // B saves in the middle of A's save
  };
  await a.sync.run();
  cloud.before = null;
  await settle(a, b);
  assert.equal(b.read(0).note, 'from A');
  assert.equal(a.read(1).note, 'from B');
});

test('something typed while a save is on its way is not lost', async () => {
  const { cloud, a, b } = await pair();
  a.visit(0, 2000, { note: 'first' });
  cloud.before = async () => { cloud.before = null; a.visit(0, 3000, { note: 'second' }); };
  await a.sync.run();
  assert.equal(await a.sync.pending(), true);
  await settle(a, b);
  assert.equal(b.read(0).note, 'second');
  assert.equal(await a.sync.pending(), false);
});

test('offline changes wait, then go up', async () => {
  const { cloud, a, b } = await pair();
  cloud.down = true;
  a.visit(0, 2000, { note: 'no signal', photos: ['p1'] });
  a.photos.set('p1', 'abc');
  assert.equal(await a.sync.run(), false);
  assert.equal(a.status, 'offline');
  assert.equal(await a.sync.pending(), true);
  cloud.down = false;
  await settle(a, b);
  assert.equal(b.read(0).note, 'no signal');
  assert.equal(cloud.photos.get('p1'), 'abc');
  assert.equal(await a.sync.pending(), false);
});

test('a photo already in the account is not sent again', async () => {
  const { cloud, a, b } = await pair();
  a.visit(0, 2000, { photos: ['p1'] });
  a.photos.set('p1', 'abc');
  await settle(a, b);
  b.photos.set('p1', 'abc'); // B looked at it, so B now holds a copy too
  await settle(b);
  assert.equal(cloud.photos.size, 1);
  assert.equal(await b.sync.pending(), false);
});

test('if the database is ever emptied, a device fills it again', async () => {
  const { cloud, a, b } = await pair();
  a.visit(0, 2000, { note: 'Keep me', photos: ['p1'] });
  a.photos.set('p1', 'abc');
  await settle(a, b);
  cloud.rows.clear();
  cloud.photos.clear();
  await settle(b, a);
  assert.equal(cloud.rows.size, 2);
  assert.equal(cloud.photos.get('p1'), 'abc');
  assert.equal(b.read(0).note, 'Keep me');
  assert.deepEqual(a.state, b.state);
});

test('a deleted book leaves every device but is kept, and can come back', async () => {
  const { cloud, a, b } = await pair();
  b.visit(0, 2000, { note: 'keep me' });
  a.state.books[0].deleted = 5000;
  await settle(a, b);
  assert.equal(b.state.books[0].deleted, 5000);
  assert.equal([...cloud.rows.values()].find((r) => r.data.shops).data.shops.find((x) => x.id === 'n0').visits[0].note, 'keep me');
  b.state.books[0].deleted = 0;
  await settle(b, a);
  assert.equal(a.state.books[0].deleted, 0);
});

test('books made before signing in join the account, and the account’s names win', async () => {
  const { cloud, a } = await pair();
  const mine = newBook();
  const c = device(cloud, { names: ['Bo', 'Annie'], namesAt: 9999, books: [mine] });
  await settle(c, a);
  assert.equal(a.state.books.length, 2);
  assert.deepEqual(c.state.names, ['Ana', 'Bo']);
});

test('renaming reaches the other device', async () => {
  const { a, b } = await pair();
  b.state.names = ['Anna', 'Bo'];
  b.state.namesAt = 9000;
  b.state.books[0].names = ['Anna', 'Bo'];
  await settle(b, a);
  assert.deepEqual(a.state.names, ['Anna', 'Bo']);
  assert.deepEqual(a.state.books[0].names, ['Anna', 'Bo']);
});

test('random edits on three devices always end up identical', async () => {
  let seed = 7;
  const rng = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 60; round++) {
    const { cloud, a, b } = await pair();
    const c = device(cloud);
    await c.sync.run();
    const all = [a, b, c];
    for (let step = 0; step < 25; step++) {
      const d = all[rng(3)];
      const i = rng(6);
      const at = 2000 + step;
      const id = `v${rng(3)}`;
      const kind = rng(7);
      if (kind === 0) d.rate(i, at, [rng(6), rng(6)]);
      if (kind === 1) d.visit(i, at, { note: `n${rng(4)}`, orders: [`o${rng(3)}`, ''] }, id);
      if (kind === 2) d.visit(i, at, { photos: [`p${rng(5)}`, `p${5 + rng(5)}`] }, id);
      if (kind === 3) d.state.books[0].deleted = rng(2) * at;
      if (kind === 4) d.shop(i).visits = d.shop(i).visits.filter((v) => v.id !== id);
      if (kind === 5) Object.assign(d.shop(i), [{ out: true, check: 'closed', at }, { out: false, check: 'open', at }, { out: true, check: 'unsure' }, { out: true, check: '', at }][rng(4)]);
      if (kind === 6) await d.sync.run();
    }
    for (let k = 0; k < 3; k++) await settle(...all);
    assert.deepEqual(b.state.books, a.state.books, `round ${round}`);
    assert.deepEqual(c.state.books, a.state.books, `round ${round}`);
  }
});

test('a shelf with no room for photos still saves everything else, and says so', async () => {
  const { cloud, a, b } = await pair();
  cloud.sendPhoto = async () => { cloud.tried = (cloud.tried || 0) + 1; throw Object.assign(new Error('full'), { code: 'full' }); };
  a.photos.set('p1', 'jpeg');
  a.visit(0, 100, { note: 'Lovely', photos: ['p1'] });
  assert.equal(await a.sync.run(), true);
  assert.equal(a.status, 'full');
  assert.equal(await a.sync.pending(), true, 'signing out would lose the photo, so it must warn');
  await a.sync.run();
  assert.equal(cloud.tried, 1, 'not sent over and over');
  assert.equal(a.status, 'full');
  await b.sync.run();
  assert.equal(b.read(0).note, 'Lovely');
});
