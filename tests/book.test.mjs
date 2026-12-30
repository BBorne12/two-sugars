import test from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGES, MOODS } from '../js/challenges.js';
import { challengeFor, cleanBook, makeBook, mergeBook, pickChallenges, rankShops, tally, usedIn } from '../js/book.js';
import { fromOverpass, fromPhoton, metersBetween } from '../js/places.js';
import { addBook, packBook, unpackBook } from '../js/store.js';

const place = { label: 'Denver', lat: 39.7392, lon: -104.9903 };
const shop = (i, more = {}) => ({ id: `n${i}`, name: `Shop ${i}`, lat: 39.7, lon: -104.9, street: '', city: '', hours: '', web: '', dist: 500, chain: false, skip: false, coffee: true, ...more });
const shops = (n) => Array.from({ length: n }, (_, i) => shop(i));
const make = (over = {}) => makeBook({ place, radius: 8000, count: 12, skipChains: true, names: ['Ana', 'Bo'], shops: shops(40), ...over });
const finish = (book, i, log) => {
  const copy = structuredClone(book);
  Object.assign(copy.pages[i], { status: 'done', at: log.at, log: { date: '2026-01-02', orders: ['', ''], stars: [0, 0], note: '', again: true, photos: [], ...log.fields } });
  return copy;
};

test('challenges are complete and unique', () => {
  assert.equal(new Set(CHALLENGES.map((c) => c.id)).size, CHALLENGES.length);
  assert.equal(new Set(CHALLENGES.map((c) => c.title)).size, CHALLENGES.length);
  for (const c of CHALLENGES) {
    assert.ok(MOODS[c.mood], c.id);
    assert.ok(c.text.length > 40 && c.mins >= 30, c.id);
  }
});

test('a book has the right number of pages, with no repeated shop or challenge', () => {
  const b = make({ count: 24 });
  assert.equal(b.pages.length, 24);
  assert.equal(new Set(b.pages.map((p) => p.shop.id)).size, 24);
  assert.equal(new Set(b.pages.map((p) => p.ch)).size, 24);
  assert.ok(b.spare.length > 0);
});

test('a second book avoids shops and challenges from the first', () => {
  const one = make({ count: 12 });
  const two = make({ count: 12, books: [one] });
  const used = usedIn([one]);
  assert.ok(two.pages.every((p) => !used.shops.has(p.shop.id) && !used.challenges.has(p.ch)));
});

test('a small town makes a shorter book, not a broken one', () => {
  assert.equal(make({ shops: shops(5) }).pages.length, 5);
  assert.equal(make({ shops: [] }).pages.length, 0);
});

test('chains, non-coffee places and same-name repeats are left out', () => {
  const list = [shop(1), shop(2, { name: 'shop 1!' }), shop(3, { chain: true }), shop(4, { skip: true })];
  assert.equal(rankShops(list).length, 1);
  assert.equal(rankShops(list, { skipChains: false }).length, 2);
});

test('challenges start repeating only once all have been used', () => {
  const used = new Set(CHALLENGES.slice(2).map((c) => c.id));
  const picks = pickChallenges(4, used);
  assert.ok(picks.includes(CHALLENGES[0].id) && picks.includes(CHALLENGES[1].id));
  assert.equal(new Set(picks).size, 4);
});

test('names go into the challenge text', () => {
  const page = { ch: 'order-for', flip: true };
  assert.match(challengeFor(page, ['Ana', 'Bo']).text, /^Bo orders for Ana, and Ana orders for Bo/);
});

test('OpenStreetMap results are read correctly', () => {
  const el = (tags) => fromOverpass({ type: 'way', id: 9, center: { lat: 39.74, lon: -104.99 }, tags }, place);
  assert.equal(el({ name: 'Little Owl' }).id, 'w9');
  assert.equal(el({}), null);
  assert.equal(el({ name: 'Starbucks' }).chain, true);
  assert.equal(el({ name: 'Boba House' }).skip, true);
  assert.equal(el({ name: 'Platform Tea Bar' }).skip, true);
  assert.equal(el({ name: 'Steam', cuisine: 'coffee_shop;tea' }).skip, false);
  assert.equal(el({ name: 'Steam', cuisine: 'coffee_shop;tea' }).coffee, true);
  assert.equal(el({ name: 'X', access: 'customers' }).skip, false);
  assert.equal(el({ name: 'X', website: 'javascript:alert(1)' }).web.startsWith('javascript'), false);
  const ph = fromPhoton({ properties: { osm_type: 'N', osm_id: 5, name: 'Owl' }, geometry: { coordinates: [-104.99, 39.74] } }, place);
  assert.equal(ph.id, 'n5');
  assert.ok(Math.abs(metersBetween(place, { lat: 39.7482, lon: -104.9903 }) - 1000) < 10);
});

test('a book survives the trip through a link', async () => {
  const b = make({ count: 24, place: { ...place, label: 'São Paulo ☕' } });
  const text = await packBook(b);
  assert.match(text, /^[\w-]+$/);
  assert.ok(text.length < 8000, `link is ${text.length} characters`);
  assert.deepEqual(await unpackBook(text), b);
});

test('merging keeps what each of you wrote, whichever phone goes first', () => {
  const base = make();
  const mine = finish(base, 0, { at: base.made + 10, fields: { stars: [4, 0], orders: ['Latte', ''], note: 'Rainy' } });
  const theirs = finish(base, 0, { at: base.made + 20, fields: { stars: [0, 5], orders: ['', 'Mocha'] } });
  theirs.pages[1].status = 'open';
  for (const m of [mergeBook(mine, theirs), mergeBook(theirs, mine)]) {
    assert.deepEqual(m.pages[0].log.stars, [4, 5]);
    assert.deepEqual(m.pages[0].log.orders, ['Latte', 'Mocha']);
    assert.equal(m.pages[0].log.note, 'Rainy');
    assert.equal(m.pages[1].status, 'open');
  }
});

test('an old copy never re-seals a finished page', () => {
  const base = make();
  const done = finish(base, 0, { at: base.made + 1, fields: {} });
  const stale = structuredClone(base);
  stale.pages[0].at = base.made + 999;
  assert.equal(mergeBook(stale, done).pages[0].status, 'done');
});

test('opening the same link twice does not duplicate the book', () => {
  const state = { names: null, books: [] };
  const b = make();
  assert.equal(addBook(state, b), true);
  assert.equal(addBook(state, structuredClone(b)), false);
  assert.equal(state.books.length, 1);
  assert.deepEqual(state.names, ['Ana', 'Bo']);
});

test('bad data from a link is refused or made safe', () => {
  assert.throws(() => cleanBook({}));
  assert.throws(() => cleanBook(null));
  const b = make();
  b.pages[0].shop.web = 'javascript:alert(1)';
  b.pages[0].status = 'done';
  b.pages[0].id = '"><img src=x>';
  b.cover = 'nope';
  const c = cleanBook(b);
  assert.equal(c.pages[0].shop.web, '');
  assert.ok(c.pages[0].log);
  assert.equal(c.pages[0].id, 'imgsrcx');
  assert.equal(c.cover, 'cherry');
});

test('averages follow the person, even if a book lists you the other way round', () => {
  const one = finish(make(), 0, { at: 1, fields: { stars: [5, 1] } });
  const two = finish(make({ names: ['Bo', 'Ana'] }), 0, { at: 1, fields: { stars: [1, 5] } });
  assert.deepEqual(tally([one, two], ['Ana', 'Bo']).averages, [5, 1]);
});
