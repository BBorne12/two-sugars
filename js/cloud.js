// Talks to the shared database (Supabase) with plain web requests.
import { CLOUD } from './config.js';

const KEY = 'two-sugars-session';
export const cloudReady = Boolean(CLOUD.url && CLOUD.key);

export class CloudError extends Error {
  constructor(message, status = 0, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// ---- This device's key, handed out in exchange for the PIN ----

function session() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}
export const signedIn = () => Boolean(session().device);
/** True if this device was in, until the PIN was changed somewhere else. */
export const shutOut = () => Boolean(session().out);

async function call(path, { method = 'GET', body, headers = {}, ms = 30000 } = {}) {
  const { device } = session();
  let res;
  try {
    res = await fetch(`${CLOUD.url}/rest/v1/${path}`, {
      method,
      cache: 'no-store',
      headers: {
        apikey: CLOUD.key,
        ...(device ? { 'x-two-sugars': device } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(ms),
    });
  } catch {
    throw new CloudError('Can’t reach your shelf right now.', 0, 'offline');
  }
  const text = await res.text().catch(() => '');
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON: an error page from something in between.
  }
  if (res.ok) return data;
  if (data?.message === 'two_sugars_locked') {
    if (session().device === device) localStorage.setItem(KEY, JSON.stringify({ out: true }));
    throw new CloudError('Type your PIN again to keep syncing.', 401, 'signed_out');
  }
  throw new CloudError(data?.message || `HTTP ${res.status}`, res.status, data?.code || '');
}

async function ask(name, body = {}) {
  const r = await call(`rpc/two_sugars_${name}`, { method: 'POST', body });
  if (r?.problem) throw new CloudError(r.problem, 400, r.problem);
  return r;
}

/** Has a PIN been chosen yet? */
export const started = () => ask('started');
export async function enter(code, choosing) {
  const { key } = await ask('enter', { code, choosing });
  localStorage.setItem(KEY, JSON.stringify({ device: key }));
}
export const changePin = (code) => ask('change_pin', { code });
export async function signOut() {
  await ask('leave').catch(() => {});
  localStorage.removeItem(KEY);
}

const PLAIN = {
  offline: 'Can’t reach your shelf right now. Check your connection and try again.',
  signed_out: 'The PIN was changed on another device. Type the new one.',
  six_digits: 'The PIN is six digits.',
  wrong_pin: 'That’s not the PIN. Try again.',
  too_many: 'Too many wrong tries. Wait an hour, then try again. Devices that are already in still work.',
  already_chosen: 'A PIN was already chosen on another device. Type that one.',
  not_chosen: 'There’s no PIN yet. Choose one.',
};
export const plain = (e) => PLAIN[e.code] || 'Something went wrong. Try again in a moment.';

// ---- Books and photos ----

const RETURN = { Prefer: 'return=representation' };

export const listItems = () => call('two_sugars_books?select=id,rev&limit=1000');
export const getItems = (ids) => call(`two_sugars_books?select=id,rev,data&id=in.(${ids.join(',')})`);

/** Both return the new version number, or null if another device got there first. */
export async function insertItem(id, data) {
  try {
    return (await call('two_sugars_books?select=rev', { method: 'POST', body: { id, data }, headers: RETURN }))[0].rev;
  } catch (e) {
    if (e.status === 409) return null;
    throw e;
  }
}
export async function updateItem(id, rev, data) {
  const rows = await call(`two_sugars_books?select=rev&id=eq.${id}&rev=eq.${rev}`, { method: 'PATCH', body: { data }, headers: RETURN });
  return rows[0]?.rev ?? null;
}

export const knownPhotos = async (ids) => (await call(`two_sugars_photos?select=id&id=in.(${ids.join(',')})`)).map((r) => r.id);

export async function sendPhoto(id, jpeg) {
  try {
    await call('two_sugars_photos', { method: 'POST', body: { id, jpeg }, headers: { Prefer: 'return=minimal' }, ms: 90000 });
  } catch (e) {
    if (e.status !== 409) throw e; // already there
  }
}
export const fetchPhoto = async (id) => (await call(`two_sugars_photos?select=jpeg&id=eq.${id}`, { ms: 90000 }))[0]?.jpeg || null;
