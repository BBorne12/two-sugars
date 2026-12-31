// Reads places from Overture Maps: free, open map data that knows many small shops OpenStreetMap doesn't.
//
// Each month's data is one enormous file on Overture's server (the "PMTiles" format), cut into map
// squares. We ask for only the few squares around you. A square is a "vector tile", a packed list of
// places. Both formats are small enough to read here without a library.
const CATALOG = 'https://stac.overturemaps.org/catalog.json';
const FILES = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles';

/** Walks through packed bytes. Numbers can pass 32 bits, so this multiplies instead of shifting. */
class Reader {
  constructor(bytes, pos = 0, end = bytes.length) {
    Object.assign(this, { bytes, pos, end });
  }
  number() {
    let value = 0;
    let scale = 1;
    for (;;) {
      const b = this.bytes[this.pos++];
      value += (b & 127) * scale;
      if (b < 128) return value;
      scale *= 128;
    }
  }
  /** Calls `use(field, reader or number)` for each field of a protobuf message. */
  fields(use) {
    while (this.pos < this.end) {
      const tag = this.number();
      const kind = tag & 7;
      if (kind === 0) use(tag >> 3, this.number());
      else {
        const size = kind === 2 ? this.number() : kind === 1 ? 8 : 4;
        use(tag >> 3, new Reader(this.bytes, this.pos, this.pos + size));
        this.pos += size;
      }
    }
  }
  numbers() {
    const out = [];
    while (this.pos < this.end) out.push(this.number());
    return out;
  }
  text() {
    return new TextDecoder().decode(this.bytes.subarray(this.pos, this.end));
  }
}

// ---- The big file ----

async function bytesAt(url, start, length) {
  const r = await fetch(url, { headers: { Range: `bytes=${start}-${start + length - 1}` }, signal: AbortSignal.timeout(20000) });
  if (r.status !== 206) throw new Error(`Overture: HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}
const unzip = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

/** Where a square sits in the file's order (a Hilbert curve, so neighbors stay close together). */
export function tileId(z, x, y) {
  const n = 2 ** z;
  let id = (4 ** z - 1) / 3;
  for (let s = n / 2; s >= 1; s /= 2) {
    const rx = x & s ? 1 : 0;
    const ry = y & s ? 1 : 0;
    id += s * s * ((3 * rx) ^ ry);
    if (!ry) {
      if (rx) [x, y] = [n - 1 - x, n - 1 - y];
      [x, y] = [y, x];
    }
  }
  return id;
}

function readIndex(bytes) {
  const r = new Reader(bytes);
  const list = Array.from({ length: r.number() }, () => ({}));
  let id = 0;
  for (const e of list) e.id = id += r.number();
  for (const e of list) e.run = r.number();
  for (const e of list) e.length = r.number();
  list.forEach((e, i) => {
    const v = r.number();
    e.offset = v ? v - 1 : list[i - 1].offset + list[i - 1].length;
  });
  return list;
}

async function openFile(url) {
  const start = await bytesAt(url, 0, 16384);
  const view = new DataView(start.buffer);
  if (new TextDecoder().decode(start.subarray(0, 7)) !== 'PMTiles' || start[7] !== 3) throw new Error('Overture: unknown file format');
  const at = (i) => Number(view.getBigUint64(i, true));
  const root = readIndex(await unzip(start.subarray(at(8), at(8) + at(16))));
  const [parts, squares] = [at(40), at(56)];
  const indexes = new Map();
  const index = (e) => {
    if (!indexes.has(e.offset)) indexes.set(e.offset, bytesAt(url, parts + e.offset, e.length).then(unzip).then(readIndex));
    return indexes.get(e.offset);
  };
  return {
    zoom: start[101],
    /** The unpacked square, or null if nothing is there. */
    async square(x, y) {
      const id = tileId(this.zoom, x, y);
      let list = root;
      for (let depth = 0; depth < 4; depth++) {
        const e = list.findLast((i) => i.id <= id);
        if (!e || (e.run && id >= e.id + e.run)) return null;
        if (e.run) return unzip(await bytesAt(url, squares + e.offset, e.length));
        list = await index(e);
      }
      return null;
    },
  };
}

let opened;
function latest() {
  opened ||= (async () => {
    const r = await fetch(CATALOG, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`Overture: HTTP ${r.status}`);
    return openFile(`${FILES}/${(await r.json()).latest}/places.pmtiles`);
  })().catch((e) => {
    opened = null; // try again next time
    throw e;
  });
  return opened;
}

// ---- The places in a square ----

const readValue = (r) => {
  let v = '';
  r.fields((f, x) => {
    if (f === 1) v = x.text();
    else if (f === 2 || f === 3) {
      const d = new DataView(x.bytes.buffer, x.bytes.byteOffset + x.pos, x.end - x.pos);
      v = f === 2 ? d.getFloat32(0, true) : d.getFloat64(0, true);
    } else v = f === 7 ? Boolean(x) : x;
  });
  return v;
};
const signed = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);

/** Every place in a square that `want(name, kind)` accepts, as { lat, lon, tags }. */
export function readPlaces(bytes, z, x, y, want) {
  const out = [];
  new Reader(bytes).fields((field, layer) => {
    if (field !== 3) return;
    const features = [];
    const keys = [];
    const values = [];
    let extent = 4096;
    layer.fields((f, r) => {
      if (f === 2) features.push(r);
      else if (f === 3) keys.push(r.text());
      else if (f === 4) values.push(r);
      else if (f === 5) extent = r;
    });
    const nameKey = keys.indexOf('@name');
    const kindKey = keys.indexOf('taxonomy');
    const seen = new Map(); // a square can hold ten thousand places, so unpack only what we look at
    const value = (i) => {
      if (!seen.has(i)) seen.set(i, readValue(values[i]));
      return seen.get(i);
    };
    for (const feature of features) {
      let tags = [];
      let shape = [];
      feature.fields((f, r) => {
        if (f === 2) tags = r.numbers();
        else if (f === 4) shape = r.numbers();
      });
      let name = '';
      let kind = '';
      for (let i = 0; i < tags.length; i += 2) {
        if (tags[i] === nameKey) name = value(tags[i + 1]);
        else if (tags[i] === kindKey) kind = /"primary":"(\w+)"/.exec(value(tags[i + 1]))?.[1] || '';
      }
      if (!name || !want(name, kind)) continue;
      const [px, py] = [signed(shape[1]) / extent, signed(shape[2]) / extent];
      if (px < 0 || py < 0 || px >= 1 || py >= 1) continue; // a neighbor's place, repeated along the edge
      const n = 2 ** z;
      const place = { kind, lon: ((x + px) / n) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py)) / n))) * 180) / Math.PI, tags: {} };
      for (let i = 0; i < tags.length; i += 2) place.tags[keys[tags[i]]] = value(tags[i + 1]);
      out.push(place);
    }
  });
  return out;
}

/** The squares that touch a circle, nearest first, with how far away each one starts. */
export function squaresAround(center, radius, z) {
  const n = 2 ** z;
  const cos = Math.cos((center.lat * Math.PI) / 180);
  const x = ((center.lon + 180) / 360) * n;
  const y = ((1 - Math.asinh(Math.tan((center.lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const size = (40075017 * cos) / n; // meters across one square, here
  const reach = radius / size;
  const out = [];
  for (let i = Math.floor(x - reach); i <= Math.floor(x + reach); i++)
    for (let j = Math.max(0, Math.floor(y - reach)); j <= Math.min(n - 1, Math.floor(y + reach)); j++) {
      const from = Math.hypot(Math.max(i - x, 0, x - i - 1), Math.max(j - y, 0, y - j - 1)) * size;
      if (from <= radius) out.push({ x: ((i % n) + n) % n, y: j, from });
    }
  return out.sort((a, b) => a.from - b.from);
}

/**
 * Places around a point, working outward. Stops early once `enough(places, meters)` says the part
 * searched so far will do, so a big city doesn't cost a phone hundreds of megabytes.
 * `reached` is how far out it got, in meters.
 */
export async function placesAround(center, radius, want, enough, most = 160) {
  const file = await latest();
  const all = squaresAround(center, radius, file.zoom);
  const squares = all.slice(0, most);
  const found = [];
  for (let i = 0, size = 4; i < squares.length; i += size, size = i < 8 ? 4 : 8) {
    const batch = squares.slice(i, i + size);
    const got = await Promise.all(batch.map(async ({ x, y }) => {
      const bytes = await file.square(x, y);
      return bytes ? readPlaces(bytes, file.zoom, x, y, want) : [];
    }));
    found.push(...got.flat());
    if (squares[i + size] && enough(found, squares[i + size].from)) return { places: found, reached: squares[i + size].from };
  }
  return { places: found, reached: all[most]?.from ?? radius };
}
