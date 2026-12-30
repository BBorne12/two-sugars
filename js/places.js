// Finds coffee shops and place names, with free services that need no key.
// Shops come from two open maps at once, because each knows places the other doesn't:
// OpenStreetMap (through Overpass) and Overture Maps. Place names come from Photon.
import { placesAround } from './overture.js';

const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const PHOTON = 'https://photon.komoot.io';
const PLENTY = 150; // more than a book holds, so the closest ones are never cut off

const CHAINS = /(?<!\p{L})(starbucks|dunkin|tim hortons?|costa( coffee)?|caff[eè] nero|pret a manger|peet'?s|dutch bros|mccaf[eé]|mcdonald'?s|caribou coffee|second cup|gloria jean'?s|coffee bean (&|and) tea leaf|7 ?brew|scooter'?s coffee|biggby|black rock (coffee|beverage)|krispy kreme|panera|einstein bros|bruegger'?s|the human bean|greggs|tully'?s|doutor|luckin|mcd|subway|7-eleven|aroma joe'?s|ziggi'?s|paris baguette|85°?c|capital one caf[eé])(?!\p{L})/iu;
const NOT_COFFEE = /(?<!\p{L})(milk tea|hookah|shisha|vape|internet caf[eé]|cyber ?caf[eé]|smoothies?|juice|frozen yogurt|ice cream|gelato|cafeteria|canteen)(?!\p{L})/iu;
const BOBA = /boba|bubble ?tea/i; // even when it sells coffee too
const NOT_COFFEE_CUISINE = /bubble_tea|ice_cream|frozen_yogurt|juice|smoothie/i;
const COFFEE = /coffee|espresso|roast|\bbrew|\bbeans?\b|java\b|kaff|kahv|koffie|kopi|barista|latte|mocha|\bperk|\bgrind|caf[eé]zinho|torrefa|torrefazione|r[oö]ster/i;
const TEA = /\bteas?\b|tea ?(house|room|bar)|matcha|\bchai\b/i;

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
const notCoffee = (name) => BOBA.test(name) || ((NOT_COFFEE.test(name) || TEA.test(name)) && !COFFEE.test(name));

// ---- OpenStreetMap ----

/** Turn a raw Overpass element into the small shop object the app stores. */
export function fromOverpass(el, center) {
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
    chain: Boolean(t['brand:wikidata']) || CHAINS.test(t.name),
    skip:
      notCoffee(about) ||
      (NOT_COFFEE_CUISINE.test(t.cuisine || '') && !/coffee/i.test(t.cuisine || '')) ||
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

async function overpass(center, radius) {
  const at = `(around:${Math.round(radius)},${center.lat.toFixed(5)},${center.lon.toFixed(5)})`;
  const kinds = ['["amenity"="cafe"]', '["shop"="coffee"]', '["craft"="coffee_roaster"]', '["cuisine"~"coffee"]', '["amenity"]["name"~"coffee|espresso",i]', '["shop"]["name"~"coffee|espresso",i]'];
  const query = `[out:json][timeout:25];(${kinds.map((k) => `nwr${k}["name"]${at};`).join('')});out center tags;`;
  let problem;
  // The main server turns people away for a moment when it's busy, so it gets a second chance.
  for (const [i, url] of [OVERPASS[0], ...OVERPASS].entries()) {
    try {
      if (i === 1) await pause(2500);
      const data = await getJson(url, { method: 'POST', body: new URLSearchParams({ data: query }) }, 26000);
      // Overpass reports a timeout as a normal reply with a "remark" and missing results.
      if (data.remark && /error|timed out/i.test(data.remark)) throw new Error(data.remark);
      return data.elements.map((e) => fromOverpass(e, center)).filter(Boolean);
    } catch (err) {
      problem = err;
      console.warn('Shop search failed, trying the next source.', url, err);
    }
  }
  throw problem;
}

/** Looks close by first, and only goes farther out if there aren't enough shops there. */
async function fromStreetMap(center, radius) {
  const near = radius > 8000 ? 8000 : 2500;
  if (near < radius) {
    const found = await overpass(center, near);
    if (found.filter((s) => !s.skip && !s.chain).length >= PLENTY) return found;
  }
  return overpass(center, radius);
}

// ---- Overture ----

const isCoffeeKind = (kind) => /^(coffee_shop|cafe|coffee_roastery)$/.test(kind);

export function fromOverture({ lat, lon, kind, tags }, center) {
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
    chain: CHAINS.test(name),
    skip:
      notCoffee(name) ||
      !(tags.confidence >= 0.5) || // Overture's own estimate that the place is real and still there
      (Boolean(tags.operating_status) && tags.operating_status !== 'open') ||
      !(isCoffeeKind(kind) || kind === 'bookstore' || /food_and_drink/.test(tags.taxonomy || '')),
  };
}

async function fromOvertureMaps(center, radius) {
  const want = (name, kind) => isCoffeeKind(kind) || /coffee|espresso/i.test(name);
  const enough = (places, meters) => places.map((p) => fromOverture(p, center)).filter((s) => !s.skip && !s.chain && s.dist <= meters).length >= PLENTY;
  return (await placesAround(center, radius, want, enough)).map((p) => fromOverture(p, center)).filter((s) => s.id && s.name);
}

// ---- Putting the two together ----

const EXTRA_WORDS = /^(the|and|y|e|et|coffee|coffees|cafe|cafes|caffe|co|company|shop|store|house|coffeehouse|coffeeshop|bar|roaster|roasters|roastery|roasting|roasted|espresso|llc|inc)$/;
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
  const apart = metersBetween(a, b);
  if (apart > 300) return false;
  const [x, y] = [coreName(a.name), coreName(b.name)];
  if (x === y) return apart <= (a.chain || b.chain ? 60 : 300); // chains really do open two on one block
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return short.length >= 4 && long.startsWith(`${short} `) && apart <= 150;
}

/** One list, closest first, with each shop in it once. Earlier lists win; later ones fill the gaps. */
export function combine(...lists) {
  const all = [];
  for (const s of lists.flatMap((l) => [...l].sort((a, b) => a.dist - b.dist).slice(0, 600))) {
    const known = all.find((k) => samePlace(k, s));
    if (!known) all.push({ ...s });
    else {
      for (const k of ['street', 'city', 'hours', 'web']) known[k] ||= s[k];
      known.chain ||= s.chain;
    }
  }
  return all.sort((a, b) => a.dist - b.dist || (a.id < b.id ? -1 : 1));
}

/**
 * The coffee shops within `radius` meters of `center`, closest first.
 * `partial` is true if one of the two maps didn't answer, so some shops may be missing.
 */
export async function findShops(center, radius) {
  const answers = await Promise.allSettled([within(30000, fromStreetMap(center, radius)), within(45000, fromOvertureMaps(center, radius))]);
  const [osm, overture] = answers.map((a) => (a.status === 'fulfilled' ? a.value : (console.warn('Shop search:', a.reason), null)));
  if (!osm && !overture) throw new Error('No shop search answered.');
  // Drop what isn't a coffee shop only after matching, so a "no" from one map counts for both.
  const no = [...(osm || []), ...(overture || [])].filter((s) => s.skip && notCoffee(s.name));
  const shops = combine((osm || []).filter((s) => !s.skip), (overture || []).filter((s) => !s.skip));
  return { partial: !osm || !overture, shops: shops.filter((s) => s.dist <= radius && !no.some((n) => samePlace(n, s))) };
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
