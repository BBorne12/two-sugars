// Building, checking and merging books. Pure functions only, so they are easy to test.
//
// A book is a place and the shops around it: coffee, ice cream, pizza or burgers. Each shop carries what the
// two of you recorded there: any number of visits, and `beans`, a 1 to 5 rating from each of you (shown as
// cones in an ice cream book, slices in a pizza book and so on).
//
// Nothing is ever deleted from a book, so a shop that isn't on your list is still there to be found:
//   out    it's off the list
//   check  why, or who says so. 'closed': you marked it closed for good. 'unsure': the maps have no recent
//          proof that it's open. 'open': you say it's open, so the maps can't take it off. '': the maps
//          say it's open (or, if it's out, it just wasn't for you).
import { metersBetween, samePlace } from './places.js';
import { idFor, sideOf } from './sides.js';

export const COVER_IDS = ['cherry', 'leaf', 'enamel', 'apricot', 'plum'];
export const MAX_PHOTOS = 8;
export const BOOK_SIZE = 100;
const MOST_SHOPS = 500;
const MOST_UNSURE = 100; // kept in the book so you can search them
const CHECKS = ['closed', 'unsure', 'open'];
const DETAILS = ['street', 'city', 'hours', 'web'];

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('');

/** The closest shops not already in the book. Chains come along but stay hidden if you skip them. */
export function pickShops(found, { skipChains = true, known = [], limit = BOOK_SIZE } = {}) {
  const fresh = [...found].sort((a, b) => a.dist - b.dist).filter((s) => !known.some((k) => samePlace(k, s)));
  if (!skipChains) return fresh.slice(0, limit);
  const own = fresh.filter((s) => !s.chain).slice(0, limit);
  const edge = own.length === limit ? (own.at(-1)?.dist ?? 0) : Infinity;
  return [...own, ...fresh.filter((s) => s.chain && s.dist <= edge).slice(0, limit / 2)];
}

/**
 * Shops from a search, with what your books already know. `mine` is every shop in them. A shop you have
 * elsewhere keeps the id it has there, so its visits and ratings show in both, and one you marked closed
 * for good stays closed.
 */
function settle(found, mine, check = '') {
  const taken = new Set();
  return found.map((s) => {
    const twins = mine.filter((m) => samePlace(m, s) && !taken.has(m.id));
    const twin = twins.find((m) => m.id === s.id) || twins[0];
    const said = twins.find((m) => m.check === 'closed' || m.check === 'open')?.check || check;
    if (twin) taken.add(twin.id);
    return { ...s, id: twin?.id || s.id, check: said, out: said === 'closed' || said === 'unsure' };
  });
}

/** What to put in a book from a search: the closest shops, and the ones to keep off the list but findable. */
function take(known, { shops = [], unsure = [] }, { skipChains, limit, mine = [] }) {
  const fresh = (list, check) => settle(list.filter((s) => !known.some((k) => samePlace(k, s))), mine, check);
  const all = [...fresh(shops), ...fresh(unsure.filter((s) => !s.chain), 'unsure')].sort((a, b) => a.dist - b.dist);
  const room = Math.max(0, MOST_UNSURE - known.filter((s) => s.check === 'unsure').length);
  return [
    ...pickShops(all.filter((s) => !s.out), { skipChains, limit }),
    ...all.filter((s) => s.check === 'closed'),
    ...all.filter((s) => s.check === 'unsure').slice(0, room),
  ].slice(0, MOST_SHOPS - known.length);
}

/** `found` is what findShops returns. */
export function makeBook({ label, place, radius, skipChains, names, found, side = 'sugars', books = [], mine = [], now = Date.now() }) {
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
    whole: !found.partial,
    checked: found.partial ? 0 : now,
    shops: take([], found, { skipChains, limit: BOOK_SIZE, mine }),
  });
}

// Shops from OpenStreetMap have ids like n123, and ones only Overture knows have 36 characters. The rest you added yourself.
const onlyOverture = (s) => s.id.length === 36;
const byHand = (s) => !onlyOverture(s) && !/^[nwr]\d+$/.test(s.id);

/**
 * Brings a book up to date with a new search. Shops with no recent proof leave the list, unless you've
 * been there or you say they're open. Ones with proof come back, and new ones join. A shop you added
 * yourself picks up its address, hours and website once the maps have it.
 * If only Overture answered, shops that OpenStreetMap might vouch for are left for next time.
 * `more` is how many to add even if the book is full enough. Returns what changed: { added, left }.
 */
export function freshen(book, found, { been = () => false, mine = [], more = 0, now = Date.now() } = {}) {
  let left = 0;
  const away = (s) => metersBetween(book, s);
  for (const s of book.shops) {
    const open = found.shops.find((f) => samePlace(f, s));
    const listing = open || found.unsure.find((f) => samePlace(f, s));
    if (listing) for (const k of DETAILS) s[k] ||= listing[k];
    if (open && s.check === 'unsure') Object.assign(s, { check: '', out: false });
    if (open || s.out || s.check === 'open' || byHand(s) || been(s) || away(s) >= found.reached[onlyOverture(s) ? 'overture' : 'both']) continue;
    Object.assign(s, { check: 'unsure', out: true });
    if (!(book.skipChains && s.chain)) left++;
  }
  const own = book.shops.filter((s) => !s.out && !s.chain);
  const edge = Math.max(0, ...own.map(away)); // new shops this close belong in the book, however full it is
  const inside = found.shops.filter((s) => !s.chain && s.dist <= edge && !book.shops.some((k) => samePlace(k, s))).length;
  const fresh = take(book.shops, found, { skipChains: book.skipChains, limit: Math.max(0, more, BOOK_SIZE - own.length, inside), mine });
  book.shops = cleanBook({ ...book, shops: [...book.shops, ...fresh] }).shops;
  book.whole ||= !found.partial;
  if (!found.partial) book.checked = now;
  return { added: fresh.filter((s) => !s.out && !(book.skipChains && s.chain)).length, left };
}

/** Adds a shop because you say it's there. Returns the one in the book, or null if the book is full. */
export function addOwn(book, shop, mine = []) {
  const known = book.shops.find((s) => samePlace(s, shop));
  if (known) return known;
  if (book.shops.length >= MOST_SHOPS) return null;
  const [mark] = settle([shop], mine);
  book.shops = cleanBook({ ...book, shops: [...book.shops, { ...mark, check: 'open', out: false }] }).shops;
  return book.shops.find((s) => s.id === mark.id);
}

/**
 * You say a shop is 'closed' for good or 'open' after all, so it changes in every one of `books` that has
 * it. "Open" leaves alone a shop you took out of another book because it wasn't for you.
 */
export function say(check, shop, book, books, now = Date.now()) {
  const same = books.flatMap((b) => b.shops.filter((s) => samePlace(s, shop)).map((s) => ({ b, s })));
  for (const { b, s } of same) if (check === 'closed' || b === book || ['closed', 'unsure'].includes(s.check)) Object.assign(s, { check, out: check === 'closed', at: now });
}

/** Why a shop isn't on the list: 'closed', 'unsure', 'out' or 'chain'. Blank if it is. Doubt alone doesn't hide a place you've been. */
export function whyHidden(book, shop, been) {
  if (shop.out && shop.check === 'unsure') return been ? '' : 'unsure';
  if (shop.out) return shop.check === 'closed' ? 'closed' : 'out'; // open, but not for you, counts as 'out'
  return book.skipChains && shop.chain && !been && shop.check !== 'open' ? 'chain' : '';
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
  out: s?.out === true,
  check: CHECKS.includes(s?.check) ? s.check : '',
  beans: pair(s?.beans, bean),
  ...(num(s?.scratched, 0, 9999) >= 1 && { scratched: Math.floor(num(s.scratched, 0, 9999)) }), // how many ideas you've uncovered here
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
    checked: num(raw.checked, 0, 1e14), // when we last made sure the shops are open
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
  const status = ({ out, check }) => ({ out, check }); // these two only make sense together
  return {
    id: mine.id,
    ...changed(facts(b), facts(mine), facts(theirs), facts(theirs)),
    ...changed(status(b), status(mine), status(theirs), status(newer)),
    beans: [0, 1].map((i) => changed(b.beans[i], mine.beans[i], theirs.beans[i], newer.beans[i])),
    scratched: Math.max(mine.scratched || 0, theirs.scratched || 0), // only ever goes up, so an older version of the app can't lose it
    at: newer.at,
    visits: mergeVisits(b.visits, mine.visits, theirs.visits),
  };
}

/** A phone that still has an older version of the app open doesn't know about `check` and drops it. Put it back. */
function withChecks(copy, base) {
  if (copy.shops.some((s) => s.check) || !base.shops.some((s) => s.check)) return copy;
  const before = new Map(base.shops.map((s) => [s.id, s]));
  return { ...copy, shops: copy.shops.map((s) => (before.get(s.id)?.out === s.out ? { ...s, check: before.get(s.id).check } : s)) };
}

/**
 * `base` is the version both copies last agreed on. Without one (a link or a backup), nothing
 * either of you wrote is dropped for a blank, and the book's own details come from `theirs`.
 */
export function mergeBooks(base, mine, theirs) {
  const b = base || { ...mine, shops: [] };
  [mine, theirs] = [withChecks(mine, b), withChecks(theirs, b)];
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
    checked: Math.max(mine.checked, theirs.checked),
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
  const shops = book.shops.filter((s) => !whyHidden(book, s, tried(s))).sort((a, b) => tried(b) - tried(a)).slice(0, 40);
  if (!shops.length) shops.push(book.shops[0]);
  const middle = (k) => +mean(shops.map((s) => s[k])).toFixed(3);
  return cleanBook({ ...book, whole: false, checked: 0, lat: middle('lat'), lon: middle('lon'), shops: shops.map((s) => ({ ...s, scratched: 0 })) });
}
