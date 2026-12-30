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

// ---- This device's key, handed out in exchange for the shelf's name and PIN ----

/** { device, shelf: { name, host, photos } }, or { out: true, shelf } once the PIN was changed somewhere else. */
function session() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}
const keep = (s) => localStorage.setItem(KEY, JSON.stringify(s));
export const signedIn = () => Boolean(session().device);
/** True if this device was in, until the PIN was changed somewhere else. */
export const shutOut = () => Boolean(session().out);
/** Your shelf's name, whether you're the host, and how many photos it holds. Empty until the first answer. */
export const shelf = () => session().shelf || {};

async function call(path, { method = 'GET', body, headers = {}, ms = 30000 } = {}) {
  const { device } = session();
  let res;
  try {
    res = await fetch(`${CLOUD.url}/${path.startsWith('functions/') ? path : `rest/v1/${path}`}`, {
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
    if (session().device === device) keep({ out: true, shelf: shelf() });
    throw new CloudError('Sign in again to keep syncing.', 401, 'signed_out');
  }
  if (data?.message === 'two_sugars_full') throw new CloudError('This shelf is full.', 413, 'full');
  throw new CloudError(data?.message || `HTTP ${res.status}`, res.status, data?.code || '');
}

async function post(path, body) {
  const r = await call(path, { method: 'POST', body });
  if (r?.problem) throw new CloudError(r.problem, 400, r.problem);
  return r;
}
const ask = (name, body = {}) => post(`rpc/two_sugars_${name}`, body);
/** The function that sends emails: see supabase/functions/two-sugars. */
const mail = (body) => post('functions/v1/two-sugars', body);

const letIn = ({ key, ...about }) => keep({ device: key, shelf: about });
export const enter = async (shelf_name, code) => letIn(await ask('enter', { shelf_name, code }));
/** Start a shelf with an invite, or choose a new PIN with a link for that. */
export const join = async (invite, shelf_name, code) => letIn(await ask('join', { invite, shelf_name, code }));
export const openInvite = (invite) => ask('open_invite', { invite });
export const changePin = (code) => ask('change_pin', { code });

/** Ask for the shelf's details again. Returns true if anything was new. */
async function learn(about) {
  const { device } = session();
  const now = await about;
  if (session().device !== device || JSON.stringify(now) === JSON.stringify(shelf())) return false;
  keep({ device, shelf: now });
  return true;
}
export const refreshShelf = () => learn(ask('about'));
export const rename = (shelf_name) => learn(ask('rename', { shelf_name }));

/** Ask the host for an invite: { name, email, note, website }, where website is a trap for bots. */
export const requestInvite = (fields) => mail({ do: 'ask', ...fields });

// For the host only.
/** Emails an invite to someone who asked. If the email didn't go, hands back the link: { sent, email, invite }. */
export const approve = (id) => mail({ do: 'approve', id });
export const dropRequest = (request) => ask('drop_request', { request });
export const invite = async (for_name) => (await ask('invite', for_name ? { for_name } : {})).invite;
export const couples = () => ask('couples');

export async function signOut() {
  await ask('leave').catch(() => {});
  localStorage.removeItem(KEY);
}

const PLAIN = {
  offline: 'Can’t reach your shelf right now. Check your connection and try again.',
  signed_out: 'The PIN was changed on another device. Sign in with the new one.',
  six_digits: 'The PIN is six digits.',
  no_match: 'That shelf name and PIN don’t match. Check both and try again.',
  too_many: 'Too many wrong tries. Wait an hour, then try again. Devices that are already in still work.',
  bad_name: 'A shelf name needs 3 to 40 letters or numbers.',
  name_taken: 'Another couple has that name. Try adding something to it.',
  bad_who: 'Add your name first.',
  bad_email: 'That email address doesn’t look right.',
  busy_today: 'Lots of people have asked today. Try again tomorrow.',
  no_request: 'That request has already been answered.',
  no_invite: 'This link has already been used, or it’s more than 30 days old.',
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
