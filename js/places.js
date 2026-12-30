// Finds coffee shops and place names using free OpenStreetMap services.
// No API key needed. Overpass is the main source; Photon is the backup.

const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const PHOTON = 'https://photon.komoot.io';

const CHAINS = /\b(starbucks|dunkin|tim hortons?|costa( coffee)?|caff[eè] nero|pret a manger|peet'?s|dutch bros|mccaf[eé]|mcdonald'?s|caribou coffee|second cup|gloria jean'?s|coffee bean (&|and) tea leaf|7 ?brew|scooter'?s coffee|biggby|black rock (coffee|beverage)|krispy kreme|panera|einstein bros|bruegger'?s|the human bean|greggs|tully'?s|doutor|luckin|mcd|subway|7-eleven|aroma joe'?s|ziggi'?s|paris baguette|85°?c)\b/i;
const NOT_COFFEE = /\b(boba|bubble tea|milk tea|hookah|shisha|vape|internet caf[eé]|cyber ?caf[eé]|smoothie|juice|frozen yogurt|ice cream|gelato|cafeteria|canteen)\b/i;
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

/** Turn a raw Overpass element into the small shop object the app stores. */
export function fromOverpass(el, center) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (!t.name || lat == null || lon == null) return null;
  return {
    id: `${el.type[0]}${el.id}`,
    name: t.name,
    lat,
    lon,
    street: [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '),
    city: t['addr:city'] || '',
    hours: t.opening_hours || '',
    web: httpUrl(t.website || t['contact:website']),
    dist: metersBetween(center, { lat, lon }),
    chain: Boolean(t['brand:wikidata']) || CHAINS.test(t.name),
    skip:
      (NOT_COFFEE.test(t.name) && !COFFEE.test(t.name)) ||
      (TEA.test(`${t.name} ${t.cuisine || ''}`) && !COFFEE.test(`${t.name} ${t.cuisine || ''}`)) ||
      (NOT_COFFEE_CUISINE.test(t.cuisine || '') && !/coffee/i.test(t.cuisine || '')) ||
      t.drive_through === 'only' ||
      t.takeaway === 'only' ||
      /^(private|no)$/.test(t.access || '') ||
      /^(closed|off)$/i.test(t.opening_hours || ''),
    coffee: COFFEE.test(t.name) || /coffee/i.test(t.cuisine || '') || t.shop === 'coffee',
  };
}

export function fromPhoton(f, center) {
  const p = f.properties || {};
  const [lon, lat] = f.geometry?.coordinates || [];
  if (!p.name || lat == null) return null;
  return {
    id: `${String(p.osm_type || 'N')[0].toLowerCase()}${p.osm_id}`,
    name: p.name,
    lat,
    lon,
    street: [p.housenumber, p.street].filter(Boolean).join(' '),
    city: p.city || '',
    hours: '',
    web: '',
    dist: metersBetween(center, { lat, lon }),
    chain: CHAINS.test(p.name),
    skip: (NOT_COFFEE.test(p.name) || TEA.test(p.name)) && !COFFEE.test(p.name),
    coffee: COFFEE.test(p.name),
  };
}

async function getJson(url, opts = {}, ms = 20000) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Every coffee shop we can find within `radius` meters of `center`. */
export async function findShops(center, radius) {
  const at = `(around:${Math.round(radius)},${center.lat.toFixed(4)},${center.lon.toFixed(4)})`;
  const query = `[out:json][timeout:25];(nwr["amenity"="cafe"]["name"]${at};nwr["shop"="coffee"]["name"]${at};);out center tags 700;`;
  for (const url of OVERPASS) {
    try {
      const data = await getJson(url, { method: 'POST', body: new URLSearchParams({ data: query }) }, 26000);
      // Overpass reports a timeout as a normal reply with a "remark" and missing results.
      if (data.remark && !data.elements?.length) throw new Error(data.remark);
      return data.elements.map((e) => fromOverpass(e, center)).filter(Boolean);
    } catch (err) {
      console.warn('Shop search failed, trying the next source.', url, err);
    }
  }
  const km = Math.max(1, Math.ceil(radius / 1000));
  const data = await getJson(
    `${PHOTON}/reverse?lat=${center.lat.toFixed(4)}&lon=${center.lon.toFixed(4)}&osm_tag=amenity:cafe&radius=${km}&limit=50`,
  );
  return data.features.map((f) => fromPhoton(f, center)).filter((s) => s && s.dist <= radius);
}

/** Search for a city, neighborhood, hotel or address. */
export async function searchPlaces(text) {
  const data = await getJson(`${PHOTON}/api/?q=${encodeURIComponent(text)}&limit=6&lang=en`, {}, 10000);
  const seen = new Set();
  return data.features
    .map((f) => {
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      const isTown = ['city', 'district', 'locality'].includes(p.type);
      const name = p.name || [p.housenumber, p.street].filter(Boolean).join(' ');
      const detail = [...new Set([isTown ? '' : p.city, p.state, p.country])].filter((x) => x && x !== name).join(', ');
      return { lat, lon, name, detail, label: (isTown ? name : p.city) || name || p.county || p.state || p.country };
    })
    .filter((p) => {
      const key = `${p.name}|${p.detail}`;
      if (!p.name || seen.has(key)) return false;
      return seen.add(key);
    });
}

/** The name of the town at a point, or '' if we can't tell. */
export async function townAt({ lat, lon }) {
  try {
    const data = await getJson(`${PHOTON}/reverse?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}&limit=1&lang=en`, {}, 8000);
    const p = data.features[0]?.properties || {};
    return p.city || (p.type === 'city' ? p.name : '') || p.county || p.state || '';
  } catch {
    return '';
  }
}

export function whereAmI() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser can’t share your location. Search for a place instead.'));
    navigator.geolocation.getCurrentPosition(
      // About 100 m of precision is plenty for finding coffee.
      (p) => resolve({ lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) }),
      (e) =>
        reject(
          new Error(
            e.code === 1
              ? 'Location is turned off for this site. Allow it in your browser settings, or search for a place instead.'
              : 'Couldn’t get your location just now. Try again, or search for a place instead.',
          ),
        ),
      { timeout: 15000, maximumAge: 300000 },
    );
  });
}
