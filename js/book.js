// Building, checking and merging books. Pure functions only, so they are easy to test.
//
// A book is a place and the coffee shops, or ice cream shops, around it. Each shop carries what the two of
// you recorded there: any number of visits, and `beans`, a 1 to 5 rating from each of you (shown as cones
// in an ice cream book).
import { metersBetween, samePlace } from './places.js';
import { idFor, sideOf } from './sides.js';

export const COVER_IDS = ['cherry', 'leaf', 'enamel', 'apricot', 'plum'];
export const MAX_PHOTOS = 8;
export const BOOK_SIZE = 100;
const MOST_SHOPS = 400;

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('');

/** The closest shops not already in the book. Chains come along but stay hidden if you skip them. */
export function pickShops(found, { skipChains = true, known = [], limit = BOOK_SIZE } = {}) {
  const fresh = [...found].sort((a, b) => a.dist - b.dist).filter((s) => !known.some((k) => samePlace(k, s)));
  if (!skipChains) return fresh.slice(0, limit);
  const own = fresh.filter((s) => !s.chain).slice(0, limit);
  const edge = own.length === limit ? own.at(-1).dist : Infinity;
  return [...own, ...fresh.filter((s) => s.chain && s.dist <= edge).slice(0, limit / 2)];
}

export function makeBook({ label, place, radius, skipChains, names, found, whole = true, side = 'sugars', books = [], now = Date.now() }) {
  return cleanBook({
    id: idFor(side, newId()),
    label,
    lat: place.lat,
    lon: place.lon,
    radius,
    skipChains,
    names,
    cover: COVER_IDS[books.filter((b) => sideOf(b) === side).length % COVER_IDS.length],
    made: now,
    whole,
    shops: pickShops(found, { skipChains }),
  });
}

/** Add shops from a new search. Returns how many of them you can see. */
export function addShops(book, found, whole = true) {
  const limit = book.whole ? BOOK_SIZE / 2 : BOOK_SIZE; // a book that's missing some gets filled in one go
  const more = pickShops(found, { skipChains: book.skipChains, known: book.shops, limit }).slice(0, MOST_SHOPS - book.shops.length);
  book.shops = cleanBook({ ...book, shops: [...book.shops, ...more] }).shops;
  book.whole = whole;
  return more.filter((s) => !(book.skipChains && s.chain)).length;
}

export const isWalk = (book) => book.radius <= 2000;
export const tried = (record) => Boolean(record && (record.visits.length || record.beans.some(Boolean)));

// ---- Checking data that came from the shelf, a link or a backup file ----

const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, lo, hi, or = 0) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
const link = (v) => (/^https?:\/\//i.test(str(v, 500)) ? str(v, 500) : '');
const idOf = (v) => str(v, 40).replace(/[^\w-]/g, '');
const list = (v) => (Array.isArray(v) ? v : []);
const pair = (v, clean) => [clean(v?.[0]), clean(v?.[1])];
const bean = (v) => Math.round(num(v, 0, 5));
const place = (v, max) => +num(v, -max, max).toFixed(6);

export const cleanVisit = (v) => ({
  id: idOf(v?.id) || 'visit',
  date: /^\d{4}-\d\d-\d\d$/.test(v?.date) ? v.date : '',
  orders: pair(v?.orders, (o) => str(o, 120)),
  note: str(v?.note, 2000),
  photos: list(v?.photos).map(idOf).filter(Boolean).slice(0, MAX_PHOTOS),
  at: num(v?.at, 0, 1e14),
});

const cleanShop = (s) => ({
  id: idOf(s?.id) || 'shop',
  name: str(s?.name, 120) || 'A shop',
  lat: place(s?.lat, 90),
  lon: place(s?.lon, 180),
  street: str(s?.street, 120),
  city: str(s?.city, 80),
  hours: str(s?.hours, 200),
  web: link(s?.web),
  chain: s?.chain === true,
  out: s?.out === true, // taken out of this book
  beans: pair(s?.beans, bean),
  at: num(s?.at, 0, 1e14),
  visits: onePer(list(s?.visits).slice(0, 200).map(cleanVisit)).sort((a, b) => order(a.date, b.date) || order(a.id, b.id)),
});

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const onePer = (items) => [...new Map(items.map((x) => [x.id, x])).values()];

/** Books made while this was a scratch-off game had sealed pages. Keep their shops and anything written there. */
function fromPages(raw) {
  const pages = raw.pages.map((p) => {
    const log = p?.status === 'done' ? p.log || {} : null;
    return { ...p?.shop, beans: log?.stars, at: p?.at, visits: log ? [{ ...log, id: `page-${p.id}`, at: p.at }] : [] };
  });
  return { ...raw, whole: false, shops: [...list(raw.spare), ...pages] };
}

export function cleanBook(raw) {
  if (Array.isArray(raw?.pages) && !raw.shops) raw = fromPages(raw);
  if (!raw || !Array.isArray(raw.shops) || !raw.shops.length || !idOf(raw.id)) throw new Error('That isn’t a Two Sugars book.');
  const middle = { lat: place(raw.lat, 90), lon: place(raw.lon, 180) };
  const shops = onePer(raw.shops.slice(0, MOST_SHOPS).map(cleanShop));
  const away = new Map(shops.map((s) => [s.id, metersBetween(middle, s)]));
  return {
    id: idOf(raw.id),
    label: str(raw.label, 80) || 'Somewhere',
    ...middle,
    radius: num(raw.radius, 100, 100000, 8000),
    skipChains: raw.skipChains !== false,
    names: [str(raw.names?.[0], 40) || 'You', str(raw.names?.[1], 40) || 'Your partner'],
    cover: COVER_IDS.includes(raw.cover) ? raw.cover : COVER_IDS[0],
    made: num(raw.made, 0, 1e14),
    deleted: num(raw.deleted, 0, 1e14),
    whole: raw.whole === true, // false if the search that made it may have missed some shops
    shops: shops.sort((a, b) => away.get(a.id) - away.get(b.id) || order(a.id, b.id)),
  };
}

export const photosIn = (books) => [...new Set(books.flatMap((b) => b.shops.flatMap((s) => s.visits.flatMap((v) => v.photos))))];

// ---- Merging two copies of the same book ----

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Take whichever side changed since `base`. If both did, `both` decides. */
const changed = (base, mine, theirs, both) => (same(mine, theirs) || same(theirs, base) ? mine : same(mine, base) ? theirs : both);

function mergeNote(base, mine, theirs, mineNewer) {
  const both = mine.includes(theirs) ? mine : theirs.includes(mine) ? theirs : (mineNewer ? [theirs, mine] : [mine, theirs]).join('\n\n');
  return changed(base, mine, theirs, both).slice(0, 2000);
}

/** Two versions of one visit. Blanking something out counts as a change. */
export function mergeVisit(base, mine, theirs) {
  const b = base || cleanVisit({});
  const newer = mine.at >= theirs.at ? mine : theirs;
  const photos = [...new Set([...theirs.photos, ...mine.photos])];
  return {
    id: mine.id,
    date: changed(b.date, mine.date, theirs.date, newer.date),
    orders: [0, 1].map((i) => changed(b.orders[i], mine.orders[i], theirs.orders[i], newer.orders[i])),
    note: mergeNote(b.note, mine.note, theirs.note, newer === mine),
    // Both people's new photos stay. One that either of you took off is gone.
    photos: photos.filter((id) => !b.photos.includes(id) || (mine.photos.includes(id) && theirs.photos.includes(id))).slice(0, MAX_PHOTOS),
    at: newer.at,
  };
}

function mergeVisits(base, mine, theirs) {
  const find = (visits, id) => visits.find((v) => v.id === id);
  return onePer([...theirs, ...mine]).flatMap(({ id }) => {
    const [b, m, t] = [base, mine, theirs].map((visits) => find(visits, id));
    if (m && t) return [mergeVisit(b, m, t)];
    // On one side only: new there, or deleted on the other. Something edited since wins over the delete.
    return b && same(b, m || t) ? [] : [m || t];
  });
}

const facts = ({ name, lat, lon, street, city, hours, web, chain }) => ({ name, lat, lon, street, city, hours, web, chain });

function mergeShop(base, mine, theirs) {
  const b = base || { ...cleanShop({}), ...facts(mine) };
  const newer = mine.at >= theirs.at ? mine : theirs;
  return {
    id: mine.id,
    ...changed(facts(b), facts(mine), facts(theirs), facts(theirs)),
    out: changed(b.out, mine.out, theirs.out, newer.out),
    beans: [0, 1].map((i) => changed(b.beans[i], mine.beans[i], theirs.beans[i], newer.beans[i])),
    at: newer.at,
    visits: mergeVisits(b.visits, mine.visits, theirs.visits),
  };
}

/**
 * `base` is the version both copies last agreed on. Without one (a link or a backup), nothing
 * either of you wrote is dropped for a blank, and the book's own details come from `theirs`.
 */
export function mergeBooks(base, mine, theirs) {
  const b = base || { ...mine, shops: [] };
  const [before, there] = [b, theirs].map((book) => new Map(book.shops.map((s) => [s.id, s])));
  const here = new Set(mine.shops.map((s) => s.id));
  const pick = (k, both = theirs[k]) => changed(b[k], mine[k], theirs[k], both);
  return cleanBook({
    ...theirs,
    label: pick('label'),
    names: pick('names'),
    skipChains: pick('skipChains'),
    deleted: pick('deleted'),
    whole: pick('whole', true),
    // Shops are only ever added (or marked as taken out), so keep every one from both sides.
    shops: [
      ...mine.shops.map((s) => (there.has(s.id) ? mergeShop(before.get(s.id), s, there.get(s.id)) : s)),
      ...theirs.shops.filter((s) => !here.has(s.id)),
    ],
  });
}

// ---- What you've recorded ----

/** Which of the book's two people is which of `names`, or null if it's someone else's book. */
export function seats(book, names) {
  const [a, b] = book.names;
  return a === names[0] && b === names[1] ? [0, 1] : a === names[1] && b === names[0] ? [1, 0] : null;
}

/**
 * What the two of you recorded at each shop, by shop id. Books can overlap, so the same shop may be
 * in several: its beans and visits are gathered from all of them. Books a friend shared don't count.
 */
export function gather(books, names) {
  const out = new Map();
  for (const book of books) {
    const who = seats(book, names);
    if (!who) continue;
    for (const shop of book.shops) {
      if (!shop.visits.length && !shop.beans.some(Boolean)) continue;
      if (!out.has(shop.id)) out.set(shop.id, { shop, book, beans: [0, 0], since: [0, 0], visits: [] });
      const r = out.get(shop.id);
      who.forEach((k, i) => {
        if (shop.beans[k] && shop.at >= r.since[i]) [r.beans[i], r.since[i]] = [shop.beans[k], shop.at];
      });
      r.visits.push(...shop.visits.map((v) => ({ ...v, orders: who.map((k) => v.orders[k]), book: book.id })));
    }
  }
  for (const r of out.values()) r.visits.sort((a, b) => order(b.date, a.date) || b.at - a.at);
  return out;
}

const mean = (list) => (list.length ? list.reduce((x, y) => x + y, 0) / list.length : 0);
/** One number for the two of you, or 0 if neither has rated it. */
export const average = (record) => mean((record?.beans || []).filter(Boolean));

export function tally(records) {
  const all = [...records.values()];
  return {
    shops: all.length,
    visits: all.reduce((n, r) => n + r.visits.length, 0),
    averages: [0, 1].map((i) => mean(all.map((r) => r.beans[i]).filter(Boolean))),
    best: all.filter(average).sort((a, b) => average(b) - average(a) || b.beans.filter(Boolean).length - a.beans.filter(Boolean).length)[0] || null,
  };
}

// ---- Sharing ----

/**
 * A smaller copy for a link: shops you've recorded, then the closest, up to 40. The exact middle of
 * the book may be your home, so the copy uses the middle of its shops instead.
 */
export function forLink(book) {
  const shops = [...book.shops].filter((s) => !s.out && !(s.chain && book.skipChains)).sort((a, b) => tried(b) - tried(a)).slice(0, 40);
  if (!shops.length) shops.push(book.shops[0]);
  const middle = (k) => +mean(shops.map((s) => s[k])).toFixed(3);
  return cleanBook({ ...book, whole: false, lat: middle('lat'), lon: middle('lon'), shops });
}
