import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanBook, cleanLog, makeBook, mergeThree } from '../js/book.js';
import { makeSync } from '../js/sync.js';

const shops = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, name: `Shop ${i}`, lat: 39.7, lon: -104.9, street: '', city: '', hours: '', web: '', dist: 500, chain: false, skip: false, coffee: true }));
const newBook = () => cleanBook(makeBook({ place: { label: 'Denver', lat: 39.7, lon: -104.9 }, radius: 8000, count: 6, skipChains: true, names: ['Ana', 'Bo'], shops, now: 1000 }));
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
  d.page = (i) => d.state.books[0].pages[i];
  d.log = (i, at, fields) => Object.assign(d.page(i), { status: 'done', at, log: cleanLog({ date: '2026-01-02', again: true, ...d.page(i).log, ...fields }) });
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

test('both people fill in the same date offline, and both halves survive', async () => {
  const { a, b } = await pair();
  a.log(0, 2000, { stars: [4, 0], orders: ['Latte', ''], note: 'Rainy', photos: ['pa'] });
  b.log(0, 3000, { stars: [0, 5], orders: ['', 'Mocha'], note: 'Great cake', photos: ['pb'] });
  await settle(a, b);
  for (const d of [a, b]) {
    const { log } = d.page(0);
    assert.deepEqual(log.stars, [4, 5]);
    assert.deepEqual(log.orders, ['Latte', 'Mocha']);
    assert.equal(log.note, 'Rainy\n\nGreat cake');
    assert.deepEqual([...log.photos].sort(), ['pa', 'pb']);
  }
  assert.deepEqual(a.state, b.state);
});

test('erasing a note or photo sticks, and an old copy does not bring it back', async () => {
  const { a, b } = await pair();
  a.log(0, 2000, { note: 'Oops', photos: ['p1', 'p2'] });
  await settle(a, b);
  a.log(0, 3000, { note: '', photos: ['p2'] });
  await settle(b, a, b);
  assert.equal(b.page(0).log.note, '');
  assert.deepEqual(b.page(0).log.photos, ['p2']);
});

test('different pages changed on two devices both arrive', async () => {
  const { a, b } = await pair();
  Object.assign(a.page(1), { status: 'open', at: 2000 });
  Object.assign(b.page(2), { status: 'open', at: 2000 });
  await settle(a, b);
  for (const d of [a, b]) assert.deepEqual(d.state.books[0].pages.map((p) => p.status), ['sealed', 'open', 'open', 'sealed', 'sealed', 'sealed']);
});

test('one swaps the shop while the other finishes the date: you keep the place you went', async () => {
  const { a, b } = await pair();
  Object.assign(a.page(0), { status: 'open', at: 1500 });
  await settle(a, b);
  const went = b.page(0).shop.id;
  const book = a.state.books[0];
  book.gone.push(book.pages[0].shop.id);
  Object.assign(a.page(0), { shop: book.spare.shift(), at: 9000 });
  b.log(0, 5000, { stars: [3, 3] });
  await settle(a, b);
  assert.equal(a.page(0).shop.id, went);
  assert.equal(a.page(0).status, 'done');
  assert.deepEqual(a.state, b.state);
});

test('a save that loses the race is merged and sent again', async () => {
  const { cloud, a, b } = await pair();
  a.log(0, 2000, { note: 'from A' });
  b.log(1, 2000, { note: 'from B' });
  let raced = false;
  cloud.before = async () => {
    if (raced) return;
    raced = true;
    await b.sync.run(); // B saves in the middle of A's save
  };
  await a.sync.run();
  cloud.before = null;
  await settle(a, b);
  assert.equal(b.page(0).log.note, 'from A');
  assert.equal(a.page(1).log.note, 'from B');
});

test('something typed while a save is on its way is not lost', async () => {
  const { cloud, a, b } = await pair();
  a.log(0, 2000, { note: 'first' });
  cloud.before = async () => { cloud.before = null; a.log(0, 3000, { note: 'second' }); };
  await a.sync.run();
  assert.equal(await a.sync.pending(), true);
  await settle(a, b);
  assert.equal(b.page(0).log.note, 'second');
  assert.equal(await a.sync.pending(), false);
});

test('offline changes wait, then go up', async () => {
  const { cloud, a, b } = await pair();
  cloud.down = true;
  a.log(0, 2000, { note: 'no signal', photos: ['p1'] });
  a.photos.set('p1', 'abc');
  assert.equal(await a.sync.run(), false);
  assert.equal(a.status, 'offline');
  assert.equal(await a.sync.pending(), true);
  cloud.down = false;
  await settle(a, b);
  assert.equal(b.page(0).log.note, 'no signal');
  assert.equal(cloud.photos.get('p1'), 'abc');
  assert.equal(await a.sync.pending(), false);
});

test('a photo already in the account is not sent again', async () => {
  const { cloud, a, b } = await pair();
  a.log(0, 2000, { photos: ['p1'] });
  a.photos.set('p1', 'abc');
  await settle(a, b);
  b.photos.set('p1', 'abc'); // B looked at it, so B now holds a copy too
  await settle(b);
  assert.equal(cloud.photos.size, 1);
  assert.equal(await b.sync.pending(), false);
});

test('if the database is ever emptied, a device fills it again', async () => {
  const { cloud, a, b } = await pair();
  a.log(0, 2000, { note: 'Keep me', photos: ['p1'] });
  a.photos.set('p1', 'abc');
  await settle(a, b);
  cloud.rows.clear();
  cloud.photos.clear();
  await settle(b, a);
  assert.equal(cloud.rows.size, 2);
  assert.equal(cloud.photos.get('p1'), 'abc');
  assert.equal(b.page(0).log.note, 'Keep me');
  assert.deepEqual(a.state, b.state);
});

test('a deleted book leaves every device but is kept, and can come back', async () => {
  const { cloud, a, b } = await pair();
  b.log(0, 2000, { note: 'keep me' });
  a.state.books[0].deleted = 5000;
  await settle(a, b);
  assert.equal(b.state.books[0].deleted, 5000);
  assert.equal([...cloud.rows.values()].find((r) => r.data.pages).data.pages[0].log.note, 'keep me');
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
  for (let round = 0; round < 40; round++) {
    const { cloud, a, b } = await pair();
    const c = device(cloud);
    await c.sync.run();
    const all = [a, b, c];
    for (let step = 0; step < 25; step++) {
      const d = all[rng(3)];
      const i = rng(6);
      const at = 2000 + step;
      const kind = rng(5);
      if (kind === 0 && d.page(i).status === 'sealed') Object.assign(d.page(i), { status: 'open', at });
      if (kind === 1) d.log(i, at, { note: `n${rng(4)}`, stars: [rng(6), rng(6)] });
      if (kind === 2) d.log(i, at, { photos: [`p${rng(5)}`, `p${5 + rng(5)}`] });
      if (kind === 3) d.state.books[0].deleted = rng(2) * at;
      if (kind === 4) await d.sync.run();
    }
    for (let k = 0; k < 3; k++) await settle(...all);
    assert.deepEqual(b.state.books, a.state.books, `round ${round}`);
    assert.deepEqual(c.state.books, a.state.books, `round ${round}`);
  }
});

test('merging a book with itself changes nothing', () => {
  const book = newBook();
  assert.deepEqual(mergeThree(book, copy(book), copy(book)), book);
});
