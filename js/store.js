// Saves everything on this device: books in localStorage, photos in IndexedDB.
// Also turns a book into a link, and everything into a backup file.
import { cleanBook, mergeBook } from './book.js';

const KEY = 'two-sugars';

// One damaged book must never take the others down with it.
function tryClean(b) {
  try {
    return [cleanBook(b)];
  } catch {
    return [];
  }
}

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return { names: s?.names || null, books: (s?.books || []).flatMap((b) => tryClean(b)) };
  } catch {
    return { names: null, books: [] };
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

// ---- Photos ----

let dbPromise;
const db = () =>
  (dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open('two-sugars-photos', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  }));

async function photoStore(mode, run) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction('photos', mode);
    const req = run(tx.objectStore('photos'));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const photoKey = (book, page) => `${book.id}/${page.id}`;
export const getPhoto = (key) => photoStore('readonly', (s) => s.get(key));
export const putPhoto = (key, blob) => photoStore('readwrite', (s) => s.put(blob, key));
export const dropPhoto = (key) => photoStore('readwrite', (s) => s.delete(key));

/** Shrink a camera photo so hundreds of them fit on the phone. */
export async function shrink(file, max = 1400) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k);
  cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  return new Promise((resolve, reject) =>
    cv.toBlob((b) => (b ? resolve(b) : reject(new Error('Couldn’t read that photo.'))), 'image/jpeg', 0.82),
  );
}

// ---- Links ----

const toB64 = (bytes) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};
const fromB64 = (t) => Uint8Array.from(atob(t.replaceAll('-', '+').replaceAll('_', '/')), (ch) => ch.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function packBook(book) {
  const bytes = new TextEncoder().encode(JSON.stringify(book));
  if (!globalThis.CompressionStream) return `j${toB64(bytes)}`;
  return `z${toB64(await pipe(bytes, new CompressionStream('deflate-raw')))}`;
}

export async function unpackBook(text) {
  let bytes = fromB64(text.slice(1));
  if (text[0] === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  return cleanBook(JSON.parse(new TextDecoder().decode(bytes)));
}

/** Add a book, or merge it if this device already has it. Returns true if it was new. */
export function addBook(state, book) {
  const i = state.books.findIndex((b) => b.id === book.id);
  if (i < 0) state.books.push(book);
  else state.books[i] = mergeBook(state.books[i], book);
  state.names ||= [...book.names];
  return i < 0;
}

// ---- Backup file ----

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

export async function backup(state) {
  const photos = {};
  for (const b of state.books)
    for (const p of b.pages) {
      const blob = await getPhoto(photoKey(b, p));
      if (blob) photos[photoKey(b, p)] = await toDataUrl(blob);
    }
  return new Blob([JSON.stringify({ app: KEY, names: state.names, books: state.books, photos })], { type: 'application/json' });
}

export async function restore(state, file) {
  const data = JSON.parse(await file.text());
  if (data?.app !== KEY || !Array.isArray(data.books)) throw new Error('That file isn’t a Two Sugars backup.');
  const books = data.books.map(cleanBook);
  if (!state.names && data.names?.length === 2) state.names = data.names.slice(0, 2).map((n) => String(n).slice(0, 40));
  for (const b of books) addBook(state, b);
  for (const [key, url] of Object.entries(data.photos || {})) {
    const known = books.some((b) => b.pages.some((p) => photoKey(b, p) === key));
    if (!known || !/^data:image\/jpeg;base64,/.test(url)) continue;
    if (!(await getPhoto(key))) await putPhoto(key, await (await fetch(url)).blob());
  }
  return books.length;
}
