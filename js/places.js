// Finds coffee shops, ice cream shops and place names, with free services that need no key.
// Shops come from two open maps at once, because each knows places the other doesn't:
// OpenStreetMap (through Overpass) and Overture Maps. Place names come from Photon.
//
// Both maps also list plenty of places that closed years ago, so being listed isn't enough. A shop needs
// recent proof that it's open (see `proof` below). The rest come back separately, as `unsure`.
import { placesAround } from './overture.js';

// The only two servers that cover the whole world and are open to an app like this one without a key.
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const PHOTON = 'https://photon.komoot.io';
const PLENTY = 150; // more than a book holds, so the closest ones are never cut off
const RECENT = 2 * 365 * 86400000; // how long a sighting on the map counts as proof
const BULK = 8; // this many shops updated by one person in a day was a tidy-up at a desk, not visits

const NOT_COFFEE = /(?<!\p{L})(milk tea|hookah|shisha|vape|internet caf[eé]|cyber ?caf[eé]|smoothies?|juice|frozen yogurt|ice cream|gelato|cafeteria|canteen)(?!\p{L})/iu;
const BOBA = /boba|bubble ?tea/i; // even when it sells coffee too
const NOT_COFFEE_CUISINE = /bubble_tea|ice_cream|frozen_yogurt|juice|smoothie/i;
const COFFEE = /coffee|espresso|roast|\bbrew|\bbeans?\b|java\b|kaff|kahv|koffie|kopi|barista|latte|mocha|\bperk|\bgrind|caf[eé]zinho|torrefa|torrefazione|r[oö]ster/i;
const TEA = /\bteas?\b|tea ?(house|room|bar)|matcha|\bchai\b/i;
const notCoffee = (name) => BOBA.test(name) || ((NOT_COFFEE.test(name) || TEA.test(name)) && !COFFEE.test(name));

const ICE_CREAM = /ice ?cream|creamery|(?<!\p{L})scoops?(?!\p{L})|froyo|frozen yog|yogurter|custard|sorbet|sorvet|(?<!\p{L})(gelat(o|er|i(?!n))|helad|gelad(o|aria)|paleter|never[ií]a|eis(caf[eé]|diele))|shaved? ice|dairy queen/iu;
const NOT_ICE_CREAM = /(?<!\p{L})(trucks?|catering|caterers?|wholesale|distribut\p{L}*|equipment|suppl(y|ies)|machines?|festival|associa\p{L}*|(reddy|twice the) ice)(?!\p{L})/iu;

/**
 * What to look for on each side.
 * osm: OpenStreetMap filters. kinds: Overture's own labels. named: names worth a look whatever the label,
 * as long as it's a kind of place that `could` be one. not: names that rule a place out.
 */
export const SEARCH = {
  sugars: {
    chains: /(?<!\p{L})(starbucks|dunkin|tim hortons?|costa( coffee)?|caff[eè] nero|pret a manger|peet'?s|dutch bros|mccaf[eé]|mcdonald'?s|caribou coffee|second cup|gloria jean'?s|coffee bean (&|and) tea leaf|7 ?brew|scooter'?s coffee|biggby|black rock (coffee|beverage)|krispy kreme|panera|einstein bros|bruegger'?s|the human bean|greggs|tully'?s|doutor|luckin|mcd|subway|7-eleven|aroma joe'?s|ziggi'?s|paris baguette|85°?c|capital one caf[eé])(?!\p{L})/iu,
    osm: ['["amenity"="cafe"]', '["shop"="coffee"]', '["craft"="coffee_roaster"]', '["cuisine"~"coffee"]', '["amenity"]["name"~"coffee|espresso",i]', '["shop"]["name"~"coffee|espresso",i]'],
    kinds: /^(coffee_shop|cafe|coffee_roastery)$/,
    named: /coffee|espresso/i,
    could: (kind, group) => kind === 'bookstore' || /food_and_drink/.test(group),
    not: notCoffee,
    notCuisine: (c) => NOT_COFFEE_CUISINE.test(c) && !/coffee/i.test(c),
    veto: true, // if one map's name for it rules it out, it's out on both
  },
  scoops: {
    chains: /(?<!\p{L})(baskin.?robbins|dairy queen|cold stone|h[aä]agen.?daz[sz]?|ben (&|and) jerry'?s|carvel|culver'?s|marble slab|maggie ?moo'?s|menchie'?s|yogurtland|pinkberry|sweet ?frog|tcby|rita'?s (italian|water) ice|bruster'?s|jeni'?s splendid|kilwins|dippin'? dots|freddy'?s frozen|andy'?s frozen custard|friendly'?s|oberweis|graeter'?s|handel'?s|orange leaf|red mango|braum'?s|good times burgers|kona ice|amorino|venchi|grom|llaollao|swensen'?s|nutrisa)(?!\p{L})/iu,
    osm: ['["amenity"="ice_cream"]', '["shop"="ice_cream"]', '["cuisine"~"ice_cream|gelato|frozen_yogurt|frozen_custard"]', '["amenity"]["name"~"ice ?cream|froyo|frozen (yogurt|custard)|scoops|(^|[ -])(gelato|gelater|helader)",i]', '["shop"~"^(confectionery|pastry|bakery|chocolate)$"]["name"~"ice ?cream|creamery|(^|[ -])(gelato|gelater|helader)",i]'],
    kinds: /^(ice_cream_shop|gelato_shop|frozen_yogurt_shop|shaved_ice_shop)$/,
    named: ICE_CREAM,
    could: (kind) => /^(dessert_shop|restaurant|fast_food_restaurant|italian_restaurant|cafe|coffee_shop|bakery|candy_store|chocolatier|bar|smoothie_juice_bar|bubble_tea_shop|food_stand|food_truck_stand)$/.test(kind),
    not: (name) => NOT_ICE_CREAM.test(name),
    notCuisine: () => false,
    veto: false, // a shop may also have a truck
  },
};

export function metersBetween(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(h)));
}

const httpUrl = (u) => {
  if (!u) return '';
  try {
    const url = new URL(/^https?:/i.test(u) ? u : `https://${u}`);
    return /^https?:$/.test(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
};
const join = (parts, by = ' ') => parts.filter(Boolean).join(by);
const recent = (date) => Date.now() - Date.parse(date) < RECENT;
const isChain = (name, look) => look.chains.test(name.replaceAll('’', "'"));

// ---- OpenStreetMap ----

/** Turn a raw Overpass element into the small shop object the app stores. */
export function fromOverpass(el, center, look = SEARCH.sugars) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (!t.name || lat == null || lon == null) return null;
  const about = `${t.name} ${t.cuisine || ''}`;
  return {
    id: `${el.type[0]}${el.id}`,
    name: t.name,
    lat,
    lon,
    street: join([t['addr:housenumber'], t['addr:street']]),
    city: join([t['addr:city'], t['addr:city'] && t['addr:state']], ', '),
    hours: t.opening_hours || '',
    web: httpUrl(t.website || t['contact:website']),
    dist: metersBetween(center, { lat, lon }),
    chain: Boolean(t['brand:wikidata']) || isChain(t.name, look),
    // 2: someone confirmed it's there. 1: someone worked on its listing. 0: nothing lately.
    proof: [t.check_date, t['check_date:opening_hours'], t['survey:date']].some(recent) ? 2 : recent(el.timestamp) ? 1 : 0,
    edit: `${el.uid} ${el.timestamp?.slice(0, 10)}`, // who, and which day
    skip:
      look.not(about) ||
      look.notCuisine(t.cuisine || '') ||
      /^(vending_machine|office)$/.test(t.amenity || '') ||
      /^(private|no)$/.test(t.access || '') ||
      /^(closed|off)$/i.test(t.opening_hours || ''),
  };
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const within = (ms, work) => Promise.race([work, pause(ms).then(() => Promise.reject(new Error('Took too long.')))]);

async function getJson(url, opts = {}, ms = 20000) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Edits made in bulk don't show that anyone has seen the shop. */
export function dropBulk(list) {
  const sizes = new Map();
  for (const s of list) sizes.set(s.edit, (sizes.get(s.edit) || 0) + 1);
  return list.map((s) => (s.proof === 1 && sizes.get(s.edit) >= BULK ? { ...s, proof: 0 } : s));
}

function overpass(center, radius, look) {
  const at = `(around:${Math.round(radius)},${center.lat.toFixed(5)},${center.lon.toFixed(5)})`;
  const query = `[out:json][timeout:25];(${look.osm.map((k) => `nwr${k}["name"]${at};`).join('')});out center meta;`;
  const ask = async (url) => {
    const data = await getJson(url, { method: 'POST', body: new URLSearchParams({ data: query }) }, 26000);
    // Overpass reports a timeout as a normal reply with a "remark" and missing results.
    if (data.remark && /error|timed out/i.test(data.remark)) throw new Error(data.remark);
    return dropBulk(data.elements.map((e) => fromOverpass(e, center, look)).filter(Boolean));
  };
  return firstAnswer(OVERPASS, ask);
}

/**
 * Asks the servers in turn, moving on when one fails or keeps us waiting, and takes the first answer.
 * They turn people away for a moment when they're busy, so each one gets a second chance.
 */
export function firstAnswer(servers, ask, patience = 7000) {
  const turns = servers.flatMap((url) => [[url, 0], [url, 2500]]);
  return new Promise((resolve, reject) => {
    let waiting = 0;
    let timer;
    const next = async () => {
      clearTimeout(timer);
      if (!turns.length) return;
      const [url, wait] = turns.shift();
      waiting++;
      timer = setTimeout(() => {
        if (turns[0]?.[0] === url) turns.shift(); // no point asking a silent server twice
        next();
      }, patience + wait);
      try {
        await pause(wait);
        const answer = await ask(url);
        turns.length = 0;
        clearTimeout(timer);
        resolve(answer);
      } catch (err) {
        console.warn('Shop search failed, trying the next source.', url, err);
        waiting--;
        if (turns.length) next();
        else if (!waiting) reject(err);
      }
    };
    next();
  });
}

const counts = (s) => s.proof && !s.skip && !s.chain;
/** Looks close by first, and only goes farther out if there aren't enough shops there. `reached` is how far it got. */
async function fromStreetMap(center, radius, look) {
  const near = radius > 8000 ? 8000 : 2500;
  if (near < radius) {
    const list = await overpass(center, near, look);
    if (list.filter(counts).length >= PLENTY) return { list, reached: near };
  }
  return { list: await overpass(center, radius, look), reached: radius };
}

// ---- Overture ----

export function fromOverture({ lat, lon, kind, tags }, center, look = SEARCH.sugars) {
  const list = (k) => {
    try {
      return JSON.parse(tags[k])[0] || {};
    } catch {
      return {};
    }
  };
  const name = String(tags['@name'] || '').trim();
  const where = list('addresses');
  const site = list('websites');
  const status = tags.operating_status || '';
  const { dataset } = list('sources');
  return {
    id: tags.id,
    name,
    lat,
    lon,
    street: where.freeform || '',
    city: join([where.locality, where.locality && /^US-/.test(where.region) && where.region.slice(3)], ', '),
    hours: '',
    web: httpUrl(typeof site === 'string' ? site : ''),
    dist: metersBetween(center, { lat, lon }),
    chain: isChain(name, look),
    // Overture gathers listings from many companies. Only two of them keep up with closings well enough
    // to count as proof: Meta (a business's own page) and AllThePlaces (each chain's own list of stores).
    // Below 0.95, Meta's are mostly dead: OpenStreetMap has about 70% of the ones above, and 17% around 0.92.
    proof: status === 'open' && ((dataset === 'meta' && tags.confidence >= 0.95) || dataset === 'AllThePlaces') ? 2 : 0,
    closed: Boolean(status) && status !== 'open',
    doubt: dataset === 'meta' && !status, // there's a page, but nothing shows the place is open
    skip:
      look.not(name) ||
      !(tags.confidence >= 0.5) || // how sure Overture is that the place exists, or once did
      !(look.kinds.test(kind) || look.could(kind, tags.taxonomy || '')),
  };
}

async function fromOvertureMaps(center, radius, look) {
  const want = (name, kind) => look.kinds.test(kind) || look.named.test(name);
  const read = (p) => fromOverture(p, center, look);
  const enough = (places, meters) => places.map(read).filter((s) => counts(s) && s.dist <= meters).length >= PLENTY;
  const { places, reached } = await placesAround(center, radius, want, enough);
  return { list: places.map(read).filter((s) => s.id && s.name), reached };
}

// ---- Putting the two together ----

const EXTRA_WORDS = /^(the|and|y|e|et|coffee|coffees|cafe|cafes|caffe|co|company|shop|store|house|coffeehouse|coffeeshop|bar|roaster|roasters|roastery|roasting|roasted|espresso|ice|cream|icecream|creamery|gelato|gelateria|heladeria|parlou?r|llc|inc)$/;
/** "The Brown Dog Coffee Co." and "Brown Dog Coffee Company" both become "brown dog". */
export function coreName(name) {
  if (!cores.has(name)) cores.set(name, shorten(name));
  return cores.get(name);
}
const cores = new Map();
function shorten(name) {
  const words = name.toLowerCase().normalize('NFD').replace(/\p{M}|['’`.]/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.filter((w) => !EXTRA_WORDS.test(w)).join(' ') || words.join(' ');
}

/** Are these two listings the same shop? */
export function samePlace(a, b) {
  if (a.id === b.id) return true;
  if (Math.abs(a.lat - b.lat) > 0.003) return false; // over 300 meters: skip the slower math
  const apart = metersBetween(a, b);
  if (apart > 300) return false;
  const [x, y] = [coreName(a.name), coreName(b.name)];
  if (x === y || x.replaceAll(' ', '') === y.replaceAll(' ', '')) return apart <= (a.chain || b.chain ? 60 : 300); // chains really do open two on one block
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return short.length >= 4 && long.startsWith(`${short} `) && apart <= 150;
}

const MOST = 1000; // listings looked at from each map, closest first
/** One list, closest first, with each shop in it once. Earlier lists win; later ones fill the gaps. */
export function combine(...lists) {
  const all = [];
  for (const s of lists.flatMap((l) => [...l].sort((a, b) => a.dist - b.dist).slice(0, MOST))) {
    const known = all.find((k) => samePlace(k, s));
    if (!known) all.push({ ...s });
    else {
      for (const k of ['street', 'city', 'hours', 'web']) known[k] ||= s[k];
      for (const k of ['chain', 'closed', 'doubt']) known[k] ||= s[k];
      known.proof = Math.max(known.proof || 0, s.proof || 0);
    }
  }
  return all.sort((a, b) => a.dist - b.dist || (a.id < b.id ? -1 : 1));
}

const STREET_WORDS = /^(n|s|e|w|north|south|east|west|st|str|street|ave|av|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|pl|place|hwy|highway|pkwy|parkway)$/;
/** "1553 N Platte Street, Suite 130" and "1553 Platte St" both become "1553 platte". Blank without a house number. */
export function doorway(street) {
  const [main] = street.toLowerCase().normalize('NFD').replace(/\p{M}|[.'’]/gu, '').split(/,|#|(?<!\p{L})(?:suite|ste|unit|floor|fl|apt|bldg|building)(?!\p{L})/u);
  const words = main.split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STREET_WORDS.test(w));
  return words.length > 1 && words.some((w) => /^\d/.test(w)) ? words.sort().join(' ') : '';
}

/**
 * Splits what the two maps list into `shops`, with recent proof that they're open, and `unsure`, without.
 * Two shops can share an address, as in a food hall, but only if each one's proof is solid. Otherwise
 * the weaker one is probably who was there before.
 */
export function sift(osm, overture, look = SEARCH.sugars) {
  // Drop what isn't a shop only after matching, so a "no" from one map can count for both.
  const no = look.veto ? [...osm, ...overture].filter((s) => s.skip && look.not(s.name)) : [];
  const all = combine(osm.filter((s) => !s.skip), overture.filter((s) => !s.skip)).filter((s) => !no.some((n) => samePlace(n, s)));
  const open = (s) => !s.closed && (s.proof === 2 || (s.proof === 1 && !s.doubt));
  const solid = new Map();
  for (const s of all) {
    const at = doorway(s.street);
    if (at && open(s) && s.proof === 2) solid.set(at, [...(solid.get(at) || []), s]);
  }
  const replaced = (s) => s.proof < 2 && (solid.get(doorway(s.street)) || []).some((o) => metersBetween(o, s) < 150);
  const sure = new Set(all.filter((s) => open(s) && !replaced(s)));
  return { shops: [...sure], unsure: all.filter((s) => !sure.has(s)) };
}

/**
 * The coffee shops, or ice cream shops, within `radius` meters of `center`, closest first.
 * `shops` are ones we're confident are open, and `unsure` the rest. `reached` is how far out we got, in
 * meters, with `both` maps and with `overture` alone: past that, not being found means nothing.
 * `partial` is true if one of the two maps didn't answer, so some shops may be missing.
 */
export async function findShops(center, radius, side) {
  const look = SEARCH[side];
  const answers = await Promise.allSettled([within(35000, fromStreetMap(center, radius, look)), within(45000, fromOvertureMaps(center, radius, look))]);
  const [osm, overture] = answers.map((a) => (a.status === 'fulfilled' ? a.value : (console.warn('Shop search:', a.reason), null)));
  if (!osm && !overture) throw new Error('No shop search answered.');
  const lists = [osm, overture].map((m) => (m?.list || []).filter((s) => s.dist <= radius));
  const cut = lists.map((l) => (l.length > MOST ? l.map((s) => s.dist).sort((a, b) => a - b)[MOST] : radius));
  const [near, far] = [osm, overture].map((m, i) => Math.min(cut[i], m?.reached ?? 0));
  return { ...sift(...lists, look), partial: !osm || !overture, reached: { both: Math.min(near, far), overture: far } };
}

// ---- Places by name ----

const around = (p) => ({ area: p.district || p.locality || '', town: p.city || p.county || p.state || p.country || '' });

/** Search for a city, neighborhood, hotel, address or shop. With `near` (a book), only in and around its area. */
export async function searchPlaces(text, near = null) {
  const up = near && Math.max(15000, near.radius * 1.5) / 111320;
  const across = near && up / Math.max(0.1, Math.cos((near.lat * Math.PI) / 180));
  const box = near ? `&bbox=${[near.lon - across, near.lat - up, near.lon + across, near.lat + up].map((n) => n.toFixed(2))}` : '';
  const data = await getJson(`${PHOTON}/api/?q=${encodeURIComponent(text)}&limit=6&lang=en${box}`, {}, 10000);
  const seen = new Set();
  return data.features
    .map((f) => {
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      const street = join([p.housenumber, p.street]);
      const name = p.name || street;
      const isTown = p.type === 'city';
      const isArea = ['district', 'locality'].includes(p.type);
      const detail = [...new Set([p.name ? street : '', isTown ? '' : p.city, p.state, p.country])].filter((x) => x && x !== name).join(', ');
      const { area, town } = around(p);
      return { lat, lon, name, detail, street, city: p.city || '', area: isArea ? name : isTown ? '' : area, town: isTown ? name : town || name, exactly: isArea };
    })
    .filter((p) => {
      const key = `${p.name}|${p.detail}`;
      if (!p.name || seen.has(key)) return false;
      return seen.add(key);
    });
}

/** The neighborhood and town at a point, blank if we can't tell. */
export async function townAt({ lat, lon }) {
  try {
    const data = await getJson(`${PHOTON}/reverse?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}&limit=1&lang=en`, {}, 8000);
    const p = data.features[0]?.properties;
    if (!p) return { area: '', town: '' };
    return p.type === 'city' ? { area: '', town: p.name } : around(p);
  } catch {
    return { area: '', town: '' };
  }
}

/**
 * Where this device is right now, as { lat, lon, acc } with `acc` in meters.
 * A phone's first answer is often a rough guess from cell towers, so this keeps listening
 * for a few seconds until GPS settles, and never accepts an old, saved position.
 */
export function whereAmI() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser can’t share your location. Search for a place instead.'));
    let best = null;
    let timer;
    const finish = (end, value) => {
      navigator.geolocation.clearWatch(watch);
      clearTimeout(timer);
      end(value);
    };
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!best || coords.accuracy <= best.acc) best = { lat: +coords.latitude.toFixed(6), lon: +coords.longitude.toFixed(6), acc: Math.round(coords.accuracy) };
        if (best.acc <= 25) finish(resolve, best);
        else timer ??= setTimeout(() => finish(resolve, best), 7000);
      },
      (e) => {
        if (best && e.code !== 1) return finish(resolve, best);
        finish(
          reject,
          new Error(
            e.code === 1
              ? 'Location is turned off for this site. Allow it in your browser settings, or search for a place instead.'
              : 'Couldn’t get your location just now. Try again, or search for a place instead.',
          ),
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}
