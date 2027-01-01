import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { IDEAS, MOODS, ideaFor } from '../js/ideas.js';
import { COVER_IDS, addOwn, average, cleanBook, forLink, freshen, gather, makeBook, mergeBooks, pickShops, say, tally, whyHidden } from '../js/book.js';
import { SEARCH, combine, coreName, doorway, dropBulk, firstAnswer, fromOverpass, fromOverture, metersBetween, samePlace, sift, tellsOpen, vouchers } from '../js/places.js';
import { MAIN, SIDES, home, sideNamed, sideOf } from '../js/sides.js';
import { COVERS, coverArt, foil, logo, mark, tableScene } from '../js/art.js';
import { wear } from '../js/scratch.js';
import { squaresAround, tileId } from '../js/overture.js';
import { addBook, packBook, unpackBook } from '../js/store.js';

const place = { lat: 39.7392, lon: -104.9903 };
/** A shop `m` meters north of the middle. */
const shop = (i, m = 100 * (i + 1), more = {}) => ({ id: `n${i}`, name: `Number ${i}`, lat: place.lat + m / 111195, lon: place.lon, street: '', city: '', hours: '', web: '', dist: m, chain: false, ...more });
const shops = (n) => Array.from({ length: n }, (_, i) => shop(i));
/** What a search returns: shops with proof that they're open, and ones without. */
const search = (list, unsure = [], more = {}) => ({ shops: list, unsure, partial: false, ...more, reached: typeof more.reached === 'object' ? more.reached : { both: more.reached ?? 8000, overture: more.reached ?? 8000 } });
const make = ({ found = shops(20), unsure = [], partial = false, ...over } = {}) => makeBook({ label: 'Denver', place, radius: 8000, skipChains: true, names: ['Ana', 'Bo'], found: search(found, unsure, { partial }), now: 1000, ...over });
const visit = (id, more = {}) => ({ id, date: '2027-01-02', orders: ['', ''], note: '', photos: [], at: 5, ...more });
const names = (b) => b.shops.map((s) => s.name);
const listed = (b) => b.shops.filter((s) => !s.out).map((s) => s.id);
const find = (b, id) => b.shops.find((s) => s.id === id);

test('ideas are complete, and each shop goes through all of them', () => {
  assert.equal(new Set(IDEAS.map((x) => x.title)).size, IDEAS.length);
  for (const x of IDEAS) assert.ok(MOODS[x.mood] && x.text.length > 40, x.title);
  assert.equal(new Set(IDEAS.map((_, turn) => ideaFor('n123', ['Ana', 'Bo'], turn).title)).size, IDEAS.length);
  assert.deepEqual(ideaFor('n123', ['Ana', 'Bo']), ideaFor('n123', ['Ana', 'Bo']));
  for (let i = 0; i < 80; i++) assert.doesNotMatch(ideaFor(`n${i}`, ['Ana', 'Bo'], i).text, /[{}]/);
});

const sides = Object.keys(SIDES);
const others = sides.slice(1);
test('every side has all the same parts', () => {
  assert.deepEqual([sides[0], MAIN], ['sugars', 'sugars'], 'Two Sugars comes first');
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const colors = (side) => css.match(new RegExp(`\\[data-side=${side}\\] \\{([^}]*)\\}`))[1].match(/--[\w-]+(?=:)/g).filter((c) => !['--display', '--gutter'].includes(c));
  for (const side of others) {
    for (const parts of [SIDES, COVERS]) assert.deepEqual(Object.keys(parts[side]), Object.keys(parts.sugars), side);
    assert.deepEqual(Object.keys(SEARCH[side]).sort(), Object.keys(SEARCH.sugars).sort(), side);
    assert.deepEqual(colors(side), colors('sugars'), side);
    assert.match(css, new RegExp(`\\.on \\.${side} \\.a`), 'the rating marks are colored in');
  }
  for (const side of sides) {
    assert.deepEqual(Object.keys(COVERS[side]), COVER_IDS);
    for (const art of [logo(side), mark(side), foil(side), tableScene(side), ...COVER_IDS.map((id) => coverArt(id, side))]) assert.doesNotMatch(art, /undefined|NaN/, side);
  }
});

test('ideas make sense on every side', () => {
  const coffee = /coffee|café|barista|latte|espresso|\bsips?\b|\bmugs?\b|pastr|croissant|\bbeans?\b/i;
  const wrong = { scoops: /pizza|burger|\bfr(y|ies)\b|drinks?\b/i, slices: /ice cream|\bcones?\b|\bscoops?\b|burger|\bfr(y|ies)\b/i, patties: /ice cream|\bcones?\b|\bscoops?\b|pizza|\bslices?\b/i };
  for (const side of others)
    for (const x of IDEAS) {
      const { title, text } = { ...x, ...x.on[side] };
      assert.ok(title && text.length > 40);
      for (const not of [coffee, wrong[side]]) assert.doesNotMatch(`${title} ${text}`, not, `${side}: ${title}`);
      assert.equal(ideaFor('n1', ['Ana', 'Bo'], 0, side).mood, ideaFor('n1', ['Ana', 'Bo']).mood);
    }
});

test('a book stays on its side, wherever it goes', async () => {
  assert.equal(sideOf(make()), 'sugars');
  for (const side of others) {
    const b = make({ side, books: [make(), make()] });
    assert.deepEqual([sideOf(b), b.cover, make({ side, books: [b] }).cover], [side, 'cherry', 'leaf']);
    assert.match(b.id, /^[A-Za-z0-9_-]{1,40}$/, 'the database takes it');
    assert.equal(sideOf(await unpackBook(await packBook(b))), side);
    assert.equal(sideOf(mergeBooks(null, b, structuredClone(b))), side);
  }
  assert.deepEqual([home('sugars'), home('sugars', 'new'), home('slices'), home('slices', 'new')], ['#/', '#/new', '#/slices', '#/slices/new']);
  for (const word of ['sugars', 'book', '', 'constructor', undefined]) assert.equal(sideNamed(word), '', String(word));
  assert.equal(sideOf({ id: 'shots-abc' }), 'sugars', 'a side this version has never heard of');
});

test('pizza places and burger places are told from everything else', () => {
  const osm = (side, name, cuisine = '', amenity = 'restaurant') => fromOverpass({ type: 'node', id: 1, lat: place.lat, lon: place.lon, tags: { name, amenity, cuisine } }, place, SEARCH[side]);
  const over = (side, name, kind, group = /restaurant/.test(kind) ? 'food_and_drink' : 'services') => fromOverture({ ...place, kind, tags: { '@name': name, id: 'x', confidence: 0.9, taxonomy: JSON.stringify({ hierarchy: [group, kind] }) } }, place, SEARCH[side]);
  for (const [name, cuisine] of [['Cart-Driver', 'pizza'], ['Angelo’s Taverna', 'italian;pizza;pasta'], ['The PZA', 'italian;pasta;pizza'], ['Sexy Pizza', '']]) assert.equal(osm('slices', name, cuisine).skip, false, name);
  for (const [name, cuisine] of [['Corner Diner', 'american;sandwich;salad;pizza'], ['Pigtrain Coffee', 'coffee_shop;pizza;sandwich;burger']]) assert.equal(osm('slices', name, cuisine).skip, true, name);
  for (const [name, cuisine] of [['My Brother’s Bar', 'burger'], ['Park & Company', 'american;burger'], ['Zombie Burger', 'american;wings;ice_cream;burger']]) assert.equal(osm('patties', name, cuisine).skip, false, name);
  assert.equal(osm('patties', 'The Pub', 'american;wings;salad;burger').skip, true);
  for (const name of ['Domino’s', 'Papa Johns', 'Pizza Hut', 'Little Caesars']) assert.equal(osm('slices', name, 'pizza').chain, true, name);
  for (const name of ['McDonald’s', 'Burger King', 'Five Guys', 'Shake Shack', 'Wendy’s']) assert.equal(osm('patties', name, 'burger').chain, true, name);
  for (const [side, name, kind, ok] of [
    ['slices', 'Home Slice', 'pizza_restaurant', true], ['slices', 'Joe’s Pizza', 'italian_restaurant', true], ['slices', 'Pizza Equipment Supply', 'pizza_restaurant', false], ['slices', 'Pizza Law', 'legal_service', false],
    ['patties', 'Dirty Martin’s', 'burger_restaurant', true], ['patties', 'MrBeast Burger', 'burger_restaurant', false], ['patties', 'Dr. Ann Burger', 'internal_medicine', false],
  ]) assert.equal(over(side, name, kind).skip, !ok, name);
});

test('one name can be two shops, if they do different things', () => {
  const same = (a, b, apart = 30) => samePlace(shop(1, 0, { name: a }), shop(2, apart, { name: b }));
  assert.equal(same('Joe’s Coffee', 'Joe’s Pizza'), false);
  assert.equal(same('Joe’s Burgers', 'Joe’s Pizza'), false);
  for (const name of ['Joe’s', 'Joe’s Coffee & Ice Cream', 'Joes Coffee Roasters']) assert.equal(same('Joe’s Coffee', name), true, name);
  assert.equal(same('Redeemer Pizza', 'Redeemer Pizzeria', 200), true);
  const at = (a, b, street = '300 E Grand Ave') => samePlace(shop(1, 0, { name: a, street: '300 East Grand Avenue' }), shop(2, 30, { name: b, street }));
  assert.equal(at('Zombie Burger + Bird', 'Zombie Burger + Drink Lab'), true, 'an old name and a new one');
  assert.equal(at('Zombie Burger + Bird', 'Zombie Burger + Drink Lab', '410 E Grand Ave'), false);
});

test('Overture can vouch for a shop it calls something else', () => {
  const center = { lat: place.lat, lon: place.lon };
  const osm = [shop(1, 0, { name: 'Angelo’s Taverna', street: '620 East 6th Avenue', proof: 0 })];
  const sources = JSON.stringify([{ dataset: 'meta', update_time: '2026-12-07' }]);
  const listing = (name, status) => ({ ...center, kind: 'italian_restaurant', tags: { '@name': name, id: 'dfc996a6-b9ba-48ab-9f48-eeb8d3d9a495', confidence: 0.98, operating_status: status, sources } });
  const run = (...list) => sift(osm, vouchers(osm, list, center, SEARCH.slices), SEARCH.slices);
  assert.deepEqual(run().shops.length, 0);
  const found = run(listing('Angelo’s Taverna', 'open'), listing('Luca', 'open'));
  assert.deepEqual([found.shops.map((s) => s.name), found.unsure.length], [['Angelo’s Taverna'], 0], 'and it adds nothing of its own');
  assert.equal(run(listing('Angelo’s Taverna', 'permanently_closed')).shops.length, 0);
});

test('where Overture doesn’t say what’s open, its surest listings count', () => {
  const at = (confidence, operating_status = '', dataset = 'meta') => ({ ...place, kind: 'pizza_restaurant', tags: { '@name': 'Zero Zero', id: 'x', confidence, operating_status, sources: JSON.stringify([{ dataset }]) } });
  const [denver, lisbon, paris] = [[at(0.99, 'open'), at(0.97, 'open'), at(0.6)], [at(0.99), at(0.97), at(0.96, '', 'Foursquare')], [at(0.99, 'open'), at(0.99), at(0.98, 'open')]];
  assert.deepEqual([denver, lisbon, paris, []].map(tellsOpen), [true, false, false, true]);
  const read = (p, tells) => { const s = fromOverture(p, place, SEARCH.slices, tells); return [s.proof, s.doubt, s.closed]; };
  assert.deepEqual([at(0.96, 'open'), at(0.92, 'open'), at(0.99)].map((p) => read(p, true)), [[2, false, false], [0, false, false], [0, true, false]]);
  assert.deepEqual([at(0.96, 'open'), at(0.99), at(0.97), at(0.99, '', 'Foursquare'), at(0.8, '', 'AllThePlaces'), at(0.99, 'permanently_closed')].map((p) => read(p, false)),
    [[2, false, false], [1, false, false], [0, false, false], [0, false, false], [2, false, false], [0, false, true]]);
});

test('ice cream shops are told from everything else', () => {
  const on = (name, tags = {}) => fromOverpass({ type: 'node', id: 1, lat: place.lat, lon: place.lon, tags: { name, amenity: 'ice_cream', ...tags } }, place, SEARCH.scoops);
  assert.deepEqual([on('Little Man Ice Cream').skip, on('Mister Frosty Ice Cream Truck').skip, on('Dairy Queen').chain, on('Little Man Ice Cream').chain], [false, true, true, false]);
  const read = (name, kind) => fromOverture({ ...place, kind, tags: { '@name': name, id: 'x', confidence: 0.9 } }, place, SEARCH.scoops);
  for (const [name, kind] of [['Sweet Action', 'ice_cream_shop'], ['Lahaina Shave Ice', 'shaved_ice_shop'], ['Gelateria Venchi', 'restaurant'], ['Coffee And Gelato', 'coffee_shop']]) assert.equal(read(name, kind).skip, false, name);
  for (const [name, kind] of [['Reddy Ice', 'shaved_ice_shop'], ['Scoop Retail', 'shopping'], ['Curtis Park Creamery', 'mexican_restaurant'], ['Ice Cream Festival', 'festival_venue']]) assert.equal(read(name, kind).skip, true, name);
  for (const name of ['Micheladas Terry’s', 'Micheladeria Las De La Colonia', 'Carrito de Gelatinas', 'Euro Surgelati Italia', 'Marble Bar']) assert.doesNotMatch(name, SEARCH.scoops.named);
  for (const name of ['Paletería Don Rafa', 'Helados Betinho', 'Gelateria Fru Or', 'JB Scoops', 'Eiscafé Venezia', 'Curtis Park Creamery']) assert.match(name, SEARCH.scoops.named);
  assert.equal(on('Ben & Jerry’s').chain, true);
  assert.equal(samePlace(shop(1, 0, { name: 'Milk Box Ice Creamery' }), shop(2, 30, { name: 'Milkbox Ice Creamery' })), true);
  assert.equal(samePlace(shop(1, 0, { name: 'Sweet Cow Ice Cream' }), shop(2, 200, { name: 'Sweet Cow' })), true);
});

test('a book holds the closest shops, in order, however the search returned them', () => {
  const b = make({ found: shops(250).reverse() });
  assert.equal(b.shops.length, 100);
  assert.deepEqual(names(b), shops(100).map((s) => s.name));
});

test('a second book nearby still has the shops from the first', () => {
  const one = make();
  assert.deepEqual(names(make({ books: [one] })), names(one));
});

test('chains come along marked, but only from the same area', () => {
  const found = [...shops(100), shop(500, 150, { chain: true }), shop(501, 90000, { chain: true })];
  const b = make({ found });
  assert.equal(b.shops.filter((s) => s.chain).length, 1);
  assert.equal(b.shops[1].id, 'n500');
  assert.equal(pickShops(found, { skipChains: false }).length, 100);
});

test('looking again adds only new shops, and fills a book that has room', () => {
  const b = make({ found: shops(5), partial: true });
  assert.deepEqual([b.whole, b.checked], [false, 0]);
  assert.deepEqual(freshen(b, search([...shops(8), shop(3, 401, { id: 'other-map', name: 'The Number 3 Café' })]), { now: 9 }), { added: 3, left: 0 });
  assert.deepEqual([b.shops.length, b.whole, b.checked], [8, true, 9]);
  assert.equal(freshen(b, search(shops(8))).added, 0);
  assert.equal(freshen(b, search(shops(300), [], { reached: 30000 })).added, 92);
  assert.equal(freshen(b, search(shops(300), [], { reached: 30000 })).added, 0, 'the monthly check doesn’t pile on more');
  assert.equal(freshen(b, search(shops(300), [], { reached: 30000 }), { more: 50 }).added, 50);
});

test('shops with no recent proof leave the list, but can still be found', () => {
  const b = make({ found: shops(6) });
  b.shops[1].visits = [visit('a')];
  say('open', b.shops[2], b, [b]);
  const own = addOwn(b, shop(50, 350, { id: 'abc123def456', name: 'Our Find' }));
  const been = (s) => s.visits.length > 0;
  const found = search([shop(0), shop(9, 250)], [shop(3)]);
  assert.deepEqual(freshen(b, { ...found, partial: true, reached: { both: 0, overture: 8000 } }, { been }), { added: 1, left: 0 }, 'OpenStreetMap may still vouch for these');
  assert.equal(b.checked, 1000);
  assert.deepEqual(freshen(b, search(found.shops, found.unsure, { reached: 550 }), { been }), { added: 0, left: 2 });
  assert.deepEqual(listed(b), ['n0', 'n1', 'n9', 'n2', own.id, 'n5'], 'been there, vouched for, added by hand, or out past the search');
  assert.deepEqual([find(b, 'n3').check, whyHidden(b, find(b, 'n3'), false), whyHidden(b, find(b, 'n3'), true)], ['unsure', 'unsure', '']);
  const uuid = 'dfc996a6-b9ba-48ab-9f48-eeb8d3d9a495';
  const other = make({ found: [shop(0), shop(1, 200, { id: uuid })] });
  assert.equal(freshen(other, search([], [], { partial: true, reached: { both: 0, overture: 8000 } })).left, 1);
  assert.deepEqual(listed(other), ['n0'], 'one only Overture knows needs only Overture');
  freshen(b, search([shop(3)], [], { reached: 0 }));
  assert.ok(listed(b).includes('n3'), 'proof brings it back');
  assert.deepEqual(make({ found: shops(2), unsure: [shop(3), shop(4, 500, { chain: true })] }).shops.map((s) => [s.id, s.check, s.out]), [['n0', '', false], ['n1', '', false], ['n3', 'unsure', true]]);
});

test('closed for good means every book, new ones too, until you say it’s open', () => {
  const [one, two, notForUs] = [make(), make({ side: 'scoops' }), make()];
  find(notForUs, 'n4').out = true;
  const books = [one, two, notForUs];
  const mine = () => books.flatMap((b) => b.shops);
  say('closed', find(one, 'n3'), one, books, 50);
  assert.ok(books.every((b) => find(b, 'n3').check === 'closed' && !listed(b).includes('n3')));
  const later = make({ mine: mine() });
  assert.deepEqual([find(later, 'n3').check, listed(later).length], ['closed', 19]);
  freshen(one, search(shops(20)));
  assert.equal(listed(one).includes('n3'), false, 'the maps don’t overrule you');
  say('open', find(two, 'n3'), two, books, 60);
  assert.ok(books.every((b) => listed(b).includes('n3')));
  freshen(one, search([]));
  assert.ok(listed(one).includes('n3'), 'nor the other way around');
  say('open', find(one, 'n4'), one, books);
  assert.equal(listed(notForUs).includes('n4'), false, '“Not for us” is about that book');
  assert.equal(addOwn(one, shop(70, 410, { id: 'abc123def456', name: 'Number 3' })).id, 'n3', 'adding one it has finds it');
});

test('a shop you added is tied to its listing once the maps have it', () => {
  const b = make({ found: shops(3) });
  const own = addOwn(b, { id: 'abc123def456', name: 'Fern Coffee', lat: place.lat, lon: place.lon, street: '', city: '' });
  own.visits.push(visit('a'));
  assert.deepEqual([own.check, own.out], ['open', false]);
  const listing = shop(8, 40, { name: 'Fern Coffee Roasters', street: '12 Elm St', city: 'Denver, CO', hours: 'Mo-Fr 07:00-15:00', web: 'https://fern.example/' });
  assert.equal(freshen(b, search([...shops(3), listing])).added, 0, 'it isn’t listed twice');
  const now = find(b, 'abc123def456');
  assert.deepEqual([now.name, now.street, now.city, now.hours, now.web, now.visits.length], ['Fern Coffee', '12 Elm St', 'Denver, CO', 'Mo-Fr 07:00-15:00', 'https://fern.example/', 1]);
  const next = make({ found: [listing], mine: b.shops });
  assert.deepEqual([next.shops[0].id, next.shops[0].name], ['abc123def456', 'Fern Coffee Roasters']);
  assert.equal(gather([b, next], ['Ana', 'Bo']).size, 1, 'so its visits show in both books');
});

test('OpenStreetMap results are read correctly', () => {
  const el = (tags) => fromOverpass({ type: 'way', id: 9, center: { lat: 39.74, lon: -104.99 }, tags }, place);
  assert.equal(el({ name: 'Little Owl' }).id, 'w9');
  assert.equal(el({}), null);
  for (const name of ['Starbucks', 'Capital One Café', 'McCafé']) assert.equal(el({ name }).chain, true, name);
  for (const name of ['Boba House', 'Taoboba Coffee', 'Platform Tea Bar', 'Internet Café 24h']) assert.equal(el({ name }).skip, true, name);
  for (const x of [{ name: 'Steam', cuisine: 'coffee_shop;tea' }, { name: 'Tea & Coffee Room' }, { name: 'X', access: 'customers' }, { name: 'Cart', takeaway: 'only' }]) assert.equal(el(x).skip, false, x.name);
  assert.equal(el({ name: 'X', website: 'javascript:alert(1)' }).web.startsWith('javascript'), false);
  assert.ok(Math.abs(metersBetween(place, { lat: 39.7482, lon: -104.9903 }) - 1000) < 10);
});

test('Overture results are read correctly', () => {
  const tags = { '@name': 'Gathering Grounds', id: 'dfc996a6-b9ba-48ab-9f48-eeb8d3d9a495', confidence: 0.77, addresses: '[{"country":"US","freeform":"203 W 1st St","locality":"Salida","region":"US-CO"}]', websites: '["http://example.com/x"]', taxonomy: '{"primary":"coffee_shop","hierarchy":["food_and_drink","coffee_shop"]}' };
  const read = (more = {}, kind = 'coffee_shop') => fromOverture({ ...place, kind, tags: { ...tags, ...more } }, place);
  assert.deepEqual([read().street, read().city, read().web, read().skip], ['203 W 1st St', 'Salida, CO', 'http://example.com/x', false]);
  assert.equal(read({ confidence: 0.2 }).skip, true);
  assert.deepEqual(['open', 'permanently_closed', 'temporarily_closed'].map((s) => read({ operating_status: s }).closed), [false, true, true]);
  const from = (dataset, operating_status, confidence = 0.96) => read({ sources: JSON.stringify([{ dataset }]), operating_status, confidence });
  assert.deepEqual([from('meta', 'open').proof, from('AllThePlaces', 'open', 0.8).proof, from('meta', 'open', 0.92).proof, from('meta').proof, from('Foursquare', 'open').proof, from('BrightQuery', 'open').proof], [2, 2, 0, 0, 0, 0]);
  assert.deepEqual([from('meta').doubt, from('meta', 'open').doubt, from('Foursquare').doubt], [true, false, false]);
  assert.equal(read({ '@name': 'Best Coffee Machines', taxonomy: '{"hierarchy":["shopping"]}' }, 'appliance_store').skip, true);
  assert.equal(read({ addresses: 'broken' }).street, '');
});

test('the same shop on both maps is listed once, with details from each', () => {
  const osm = [shop(1, 100, { name: 'Brown Dog Coffee Co.', hours: 'Mo-Fr 07:00-15:00' })];
  const overture = [shop(2, 120, { name: 'Brown Dog Coffee Company', street: '1 Main St' }), shop(3, 130, { name: 'Café Dawn' })];
  const all = combine(osm, overture);
  assert.deepEqual(all.map((s) => s.name), ['Brown Dog Coffee Co.', 'Café Dawn']);
  assert.deepEqual([all[0].hours, all[0].street], ['Mo-Fr 07:00-15:00', '1 Main St']);
  assert.equal(coreName('The Brown Dog Coffee House'), 'brown dog');
  assert.equal(coreName('The Coffee Shop'), 'the coffee shop');
  assert.equal(samePlace(shop(1, 0, { name: 'Bunny and Clydes' }), shop(2, 20, { name: 'Bunny and Clyde’s Corner Cafe and Market' })), true);
  assert.equal(samePlace(shop(1, 0, { name: 'Jeremiah’s' }), shop(2, 290, { name: 'Jeremiahs On The Go' })), false);
  assert.equal(samePlace(shop(1, 0, { name: 'Starbucks', chain: true }), shop(2, 150, { name: 'Starbucks', chain: true })), false);
});

test('being on a map isn’t proof that a shop is open', () => {
  const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
  const el = (timestamp, tags = {}, person = 1) => fromOverpass({ type: 'node', id: 9, ...place, timestamp, uid: person, tags: { name: 'X', ...tags } }, place);
  assert.deepEqual([el(ago(30)).proof, el(ago(1000)).proof, el(ago(1000), { check_date: ago(90).slice(0, 10) }).proof, el(ago(30), { check_date: '2019-01-01' }).proof, el().proof], [1, 0, 2, 1, 0]);
  const bulk = [...Array.from({ length: 7 }, () => el(ago(1), {}, 7)), el(ago(1), { check_date: ago(1) }, 7), el(ago(1), {}, 8)];
  assert.deepEqual(dropBulk(bulk).map((s) => s.proof), [0, 0, 0, 0, 0, 0, 0, 2, 1]);
  const is = (i, name, more) => shop(i, 100 + i, { name, ...more });
  const split = (osm, overture) => Object.values(sift(osm, overture)).map((l) => l.map((s) => s.name));
  assert.deepEqual(split([is(1, 'Fern', { proof: 1 }), is(2, 'Moss')], [is(3, 'Moss', { proof: 2 }), is(4, 'Old Mill')]), [['Fern', 'Moss'], ['Old Mill']]);
  assert.deepEqual(split([is(1, 'Fern', { proof: 2 }), is(2, 'Moss', { proof: 1 })], [is(3, 'Fern', { closed: true }), is(4, 'Moss', { doubt: true })]), [[], ['Fern', 'Moss']], 'closed on one map is closed');
});

test('a server that fails or stays silent doesn’t hold up the search', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const asked = [];
  const go = (act) => ((asked.length = 0), firstAnswer(['a', 'b'], (url) => (asked.push(url), act(url)), 20));
  const fail = () => Promise.reject(new Error('busy'));
  assert.equal(await go(async (url) => url), 'a');
  assert.equal(await go((url) => (url === 'a' ? new Promise(() => {}) : asked.length < 3 ? fail() : Promise.resolve(url))), 'b');
  assert.deepEqual(asked, ['a', 'b', 'b']);
  await assert.rejects(go(fail), /busy/);
  assert.deepEqual(asked, ['a', 'a', 'b', 'b']);
});

test('only one shop per address, unless there’s solid proof of both', () => {
  for (const street of ['1553 N Platte Street, Suite 130', '1553 Platte St', '1553 Platte St #4', '1553 PLATTE ST. Ste 2']) assert.equal(doorway(street), '1553 platte', street);
  assert.equal(doorway('Rua Augusta 12'), doorway('12 Rua Augusta'));
  for (const street of ['', 'Platte Street', '1553']) assert.equal(doorway(street), '', street);
  const at = (i, name, proof, street = '1553 Platte St') => shop(i, 100 + i, { name, proof, street });
  const names = (list) => sift(list, []).shops.map((s) => s.name);
  assert.deepEqual(names([at(1, 'Before', 1), at(2, 'Now', 2, '1553 Platte Street')]), ['Now']);
  assert.deepEqual(names([at(1, 'Stall A', 2), at(2, 'Stall B', 2), at(3, 'Next Door', 1, '1555 Platte St')]), ['Stall A', 'Stall B', 'Next Door']);
});

test('map squares are numbered and searched outward from you', () => {
  assert.deepEqual([[0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0], [2, 0, 0]].map((a) => tileId(...a)), [0, 1, 2, 3, 4, 5]);
  assert.equal(new Set(Array.from({ length: 1024 }, (_, i) => tileId(5, i % 32, i >> 5))).size, 1024);
  const around = squaresAround(place, 3000, 14);
  assert.equal(around[0].from, 0);
  assert.ok(around.every((s, i) => !i || s.from >= around[i - 1].from) && around.at(-1).from <= 3000);
  assert.ok(squaresAround({ lat: -18, lon: 179.999 }, 3000, 14).every((s) => s.x >= 0 && s.x < 2 ** 14), 'works across the date line');
});

const old = {
  id: 'oldbook', label: 'Denver', ...place, radius: 8000, skipChains: true, names: ['Ana', 'Bo'], cover: 'leaf', made: 500, deleted: 0, vetoes: ['', '2'], gone: ['n9'], spare: [shop(7)],
  pages: [
    { id: '1', shop: shop(4), ch: 'order-for', flip: true, status: 'done', at: 700, log: { date: '2026-12-30', orders: ['Latte', ''], stars: [4, 5], note: 'Rainy', again: true, photos: ['p1'] } },
    { id: '2', shop: shop(2), ch: 'blind-sip', flip: false, status: 'open', at: 600, log: null },
    { id: '3', shop: shop(1), ch: 'coin-walk', flip: false, status: 'sealed', at: 500, log: null },
  ],
};

test('a scratch-off book becomes a list of shops, keeping what was written', () => {
  const b = cleanBook(old);
  assert.deepEqual(names(b), ['Number 1', 'Number 2', 'Number 4', 'Number 7']);
  assert.equal(b.whole, false);
  assert.deepEqual(b.shops[2].beans, [4, 5]);
  assert.deepEqual(b.shops[2].visits, [{ id: 'page-1', date: '2026-12-30', orders: ['Latte', ''], note: 'Rainy', photos: ['p1'], at: 700 }]);
  assert.deepEqual(cleanBook(b), b);
});

test('beans and visits show in every book that has the shop, but not in a friend’s', () => {
  const one = make();
  const two = make({ names: ['Bo', 'Ana'] });
  const friends = make({ names: ['Cy', 'Di'] });
  Object.assign(one.shops[0], { beans: [5, 0], at: 10, visits: [visit('a', { orders: ['Latte', 'Mocha'] })] });
  Object.assign(two.shops[0], { beans: [2, 0], at: 20, visits: [visit('b', { date: '2027-02-01', orders: ['Tea', ''] })] });
  friends.shops[1].beans = [1, 1];
  const all = gather([one, two, friends], ['Ana', 'Bo']);
  assert.equal(all.size, 1);
  const r = all.get('n0');
  assert.deepEqual(r.beans, [5, 2]);
  assert.deepEqual(r.visits.map((v) => v.orders), [['', 'Tea'], ['Latte', 'Mocha']]);
  assert.equal(average(r), 3.5);
  const t = tally(all);
  assert.deepEqual([t.shops, t.visits, t.averages, t.best.shop.id], [1, 2, [5, 2], 'n0']);
});

test('two people with the same name still have their own beans', () => {
  const b = make({ names: ['Sam', 'Sam'] });
  Object.assign(b.shops[0], { beans: [5, 1], at: 10 });
  assert.deepEqual(gather([b], ['Sam', 'Sam']).get('n0').beans, [5, 1]);
});

test('a book survives the trip through a link, without giving away where you live', async () => {
  const b = make({ found: shops(100), label: 'São Paulo ☕' });
  Object.assign(b.shops[90], { beans: [5, 4], at: 9, visits: [visit('a', { note: 'Loved it' })] });
  const text = await packBook(b);
  assert.match(text, /^[\w-]+$/);
  assert.ok(text.length < 8000, `link is ${text.length} characters`);
  const got = await unpackBook(text);
  assert.equal(got.label, b.label);
  assert.equal(got.shops.length, 40);
  assert.equal(got.shops.find((s) => s.id === 'n90').visits[0].note, 'Loved it');
  assert.ok(metersBetween(got, b) > 100);
  assert.deepEqual(got, forLink(b));
});

test('opening a link to a book you have adds to it and keeps your details', () => {
  const state = { names: null, books: [] };
  const b = make({ found: shops(60) });
  assert.equal(addBook(state, structuredClone(b)), true);
  assert.deepEqual(state.names, ['Ana', 'Bo']);
  state.books[0].shops[0].beans = [4, 0];
  const theirs = forLink(b);
  Object.assign(theirs.shops.find((s) => s.id === 'n0'), { beans: [0, 5], at: 50, visits: [visit('a')] });
  assert.equal(addBook(state, theirs), false);
  assert.equal(state.books.length, 1);
  const [mine] = state.books;
  assert.deepEqual([mine.lat, mine.lon, mine.whole, mine.shops.length], [b.lat, b.lon, true, 60]);
  assert.deepEqual(mine.shops[0].beans, [4, 5]);
  assert.equal(mine.shops[0].visits.length, 1);
});

test('merging keeps what each of you wrote, whichever phone goes first', () => {
  const base = make();
  const [mine, theirs] = [structuredClone(base), structuredClone(base)];
  Object.assign(mine.shops[0], { beans: [4, 0], at: 10, visits: [visit('a', { note: 'Rainy' })] });
  Object.assign(theirs.shops[0], { beans: [0, 5], at: 20, visits: [visit('b')] });
  theirs.shops[1].out = true;
  for (const m of [mergeBooks(null, mine, theirs), mergeBooks(base, theirs, mine)]) {
    assert.deepEqual(m.shops[0].beans, [4, 5]);
    assert.deepEqual(m.shops[0].visits.map((v) => v.id), ['a', 'b']);
    assert.equal(m.shops[1].out, true);
  }
  assert.deepEqual(mergeBooks(base, structuredClone(base), structuredClone(base)), base);
});

test('closing a shop on one phone and anything on the other both survive', () => {
  const base = make();
  const [mine, theirs] = [structuredClone(base), structuredClone(base)];
  say('closed', mine.shops[3], mine, [mine], 50);
  Object.assign(theirs.shops[3], { beans: [0, 4], at: 60 });
  Object.assign(theirs.shops[5], { check: 'unsure', out: true }); // the monthly check, on the other phone
  theirs.checked = 2000;
  say('open', mine.shops[5], mine, [mine], 50);
  for (const m of [mergeBooks(base, structuredClone(mine), structuredClone(theirs)), mergeBooks(base, structuredClone(theirs), structuredClone(mine))]) {
    assert.deepEqual([m.shops[3].check, m.shops[3].out, m.shops[3].beans], ['closed', true, [0, 4]]);
    assert.deepEqual([m.shops[5].check, m.shops[5].out], ['open', false], 'you know better than the maps');
    assert.equal(m.checked, 2000);
  }
});

test('a phone on the older version doesn’t undo what’s closed or left out', () => {
  const base = make({ unsure: [shop(40, 450)] });
  say('closed', base.shops[2], base, [base]);
  const mine = structuredClone(base);
  const theirs = structuredClone(base);
  for (const s of theirs.shops) s.check = '';
  Object.assign(theirs, { checked: 0 });
  Object.assign(theirs.shops[0], { beans: [3, 0], at: 70 });
  const m = mergeBooks(base, mine, theirs);
  assert.deepEqual([find(m, 'n2').check, find(m, 'n40').check, find(m, 'n0').beans, m.checked], ['closed', 'unsure', [3, 0], 1000]);
});

test('an idea you scratched off stays uncovered, on both phones', () => {
  const base = make();
  assert.equal('scratched' in base.shops[0], false, 'books from before this don’t change, so there’s nothing new to send');
  const [mine, theirs] = [structuredClone(base), structuredClone(base)];
  find(mine, 'n1').scratched = 2;
  find(theirs, 'n1').scratched = 1;
  find(theirs, 'n2').scratched = 1;
  for (const merged of [mergeBooks(base, mine, theirs), mergeBooks(base, theirs, mine), mergeBooks(null, mine, theirs)])
    assert.deepEqual(['n1', 'n2', 'n3'].map((id) => find(merged, id).scratched), [2, 1, undefined]);
  // A phone on the older version drops it, and sends the book back without it.
  const old = structuredClone(mine);
  for (const s of old.shops) delete s.scratched;
  old.shops[0].beans = [5, 0];
  const merged = mergeBooks(mine, mine, old);
  assert.deepEqual([find(merged, 'n1').scratched, merged.shops[0].beans], [2, [5, 0]]);
  assert.ok(forLink(mine).shops.every((s) => !s.scratched), 'a friend gets to scratch their own');
  for (const bad of [-1, 0, 0.5, '3', null, NaN]) assert.equal('scratched' in cleanBook({ ...base, shops: [{ ...base.shops[0], scratched: bad }] }).shops[0], false, String(bad));
});

test('the foil falls away once enough of it is scratched, not before', () => {
  const panel = wear(300, 200);
  const swipe = (y) => panel.rub({ x: 0, y }, { x: 300, y }, 44);
  assert.equal(panel.share(), 0);
  panel.rub({ x: 150, y: 100 }, { x: 150, y: 100 }, 44);
  assert.ok(panel.share() > 0 && panel.share() < 0.05, 'one dab');
  swipe(20);
  const once = panel.share();
  swipe(20);
  assert.equal(panel.share(), once, 'the same place again changes nothing');
  swipe(100);
  swipe(180);
  assert.ok(once > 0.15 && once < 0.3 && panel.share() > 0.55 && panel.share() < 0.8, `${once}, ${panel.share()}`);
});

test('the app opens without a signal: every script is kept on the phone', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const f of readdirSync(new URL('../js/', import.meta.url))) assert.ok(sw.includes(`'js/${f}'`), f);
});

test('a shop you vouched for can still be not for you, one book at a time', () => {
  const [here, there] = [make(), make()];
  const mine = addOwn(here, { id: 'abc123', name: 'Corner Cup', lat: place.lat + 0.02, lon: place.lon, street: '', city: '' });
  const twin = addOwn(there, { id: 'abc123', name: 'Corner Cup', lat: place.lat + 0.02, lon: place.lon, street: '', city: '' });
  for (const s of [mine, twin]) s.out = true; // "Not for us", in each book
  assert.deepEqual([whyHidden(here, mine, false), whyHidden(here, mine, true)], ['out', 'out']);
  say('open', mine, here, [here, there]);
  assert.deepEqual([whyHidden(here, mine, false), whyHidden(there, twin, false)], ['', 'out']);
});

test('bad data from a link is refused or made safe', () => {
  for (const bad of [null, {}, { id: 'x', shops: [] }, { id: 'x', shops: 'no' }]) assert.throws(() => cleanBook(bad));
  const b = make();
  Object.assign(b.shops[0], { web: 'javascript:alert(1)', id: '"><img src=x>', beans: [99, 'five'], visits: [{ id: 'v', photos: ['../x', 7] }, null] });
  const c = cleanBook({ ...b, cover: 'nope' });
  assert.deepEqual([c.shops[0].web, c.shops[0].id, c.shops[0].beans, c.cover], ['', 'imgsrcx', [5, 0], 'cherry']);
  assert.deepEqual(c.shops[0].visits.find((v) => v.id === 'v').photos, ['x']);
});
