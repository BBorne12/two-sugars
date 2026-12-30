// Talks to your account and database (Supabase) with plain web requests.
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

async function call(path, { method = 'GET', body, token, headers = {}, ms = 30000 } = {}) {
  let res;
  try {
    res = await fetch(CLOUD.url + path, {
      method,
      cache: 'no-store',
      headers: {
        apikey: CLOUD.key,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(ms),
    });
  } catch {
    throw new CloudError('Can’t reach your account right now.', 0, 'offline');
  }
  const text = await res.text().catch(() => '');
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON: an error page from something in between.
  }
  if (!res.ok) throw new CloudError(data?.msg || data?.message || `HTTP ${res.status}`, res.status, data?.error_code || data?.code || '');
  return data;
}

// ---- Being signed in ----

export function session() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

function keep(s) {
  const user = s.user || session()?.user;
  localStorage.setItem(
    KEY,
    JSON.stringify({
      token: s.access_token,
      refresh: s.refresh_token,
      until: Date.now() + (s.expires_in || 3600) * 1000,
      user: { id: user.id, email: user.email },
    }),
  );
}

export const forget = () => localStorage.removeItem(KEY);

/** A valid access token, renewed when needed. Only one tab renews at a time. */
async function token() {
  const fresh = (s) => s?.token && s.until - Date.now() > 60000;
  const now = session();
  if (fresh(now)) return now.token;
  const renew = async () => {
    const s = session(); // another tab may have just renewed it
    if (fresh(s)) return s.token;
    if (!s?.refresh) throw new CloudError('Sign in again to keep syncing.', 401, 'signed_out');
    try {
      keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh } }));
    } catch (e) {
      if (e.status < 400 || e.status >= 500 || e.status === 429) throw e; // a hiccup, not a refusal
      localStorage.setItem(KEY, JSON.stringify({ user: s.user })); // remember who, ask for the password again
      throw new CloudError('Sign in again to keep syncing.', 401, 'signed_out');
    }
    return session().token;
  };
  return navigator.locks ? navigator.locks.request('two-sugars-session', renew) : renew();
}

export const signedIn = () => Boolean(session()?.refresh);
const back = () => encodeURIComponent(location.origin + location.pathname);

/** Returns true if you're signed in straight away, false if there's an email to open first. */
export async function signUp(email, password) {
  const r = await call(`/auth/v1/signup?redirect_to=${back()}`, { method: 'POST', body: { email, password } });
  if (r.access_token) {
    keep(r);
    return true;
  }
  // For an email that already has an account, the server answers with an empty profile.
  if (Array.isArray(r.identities) && !r.identities.length) throw new CloudError('', 422, 'user_already_exists');
  return false;
}
export async function signIn(email, password) {
  keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
}
export const forgotPassword = (email) => call(`/auth/v1/recover?redirect_to=${back()}`, { method: 'POST', body: { email } });
export const setPassword = async (password) => call('/auth/v1/user', { method: 'PUT', body: { password }, token: await token() });

export async function signOut() {
  const t = session()?.token;
  forget();
  if (t) await call('/auth/v1/logout?scope=local', { method: 'POST', token: t, ms: 5000 }).catch(() => {});
}

/** Handles the link in a "confirm your email" or "reset your password" message. */
export async function openEmailLink(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  if (q.has('error') || q.has('error_code')) throw new CloudError(q.get('error_description') || '', 400, q.get('error_code') || 'bad_link');
  const access_token = q.get('access_token');
  const user = await call('/auth/v1/user', { token: access_token });
  keep({ access_token, refresh_token: q.get('refresh_token'), expires_in: Number(q.get('expires_in')), user });
  return q.get('type');
}

const PLAIN = {
  offline: 'Can’t reach your account right now. Check your connection and try again.',
  invalid_credentials: 'That email and password don’t match.',
  email_not_confirmed: 'Open the confirmation email we sent you first, then sign in.',
  user_already_exists: 'That email already has an account. Sign in instead.',
  weak_password: 'Choose a longer password, with at least 8 characters.',
  same_password: 'That’s already your password. Choose a different one.',
  email_address_invalid: 'That email address doesn’t look right.',
  email_address_not_authorized: 'New accounts can only be made with the app owner’s email. If you’re sharing a shelf, sign in with that account.',
  signup_disabled: 'New accounts are turned off. Sign in with the account you already share.',
  over_email_send_rate_limit: 'Too many emails were just sent. Wait an hour, then try again.',
  over_request_rate_limit: 'Too many tries in a row. Wait a few minutes, then try again.',
  otp_expired: 'That email link is old or was already used. Ask for a new one.',
};
export const plain = (e) => PLAIN[e.code] || (e instanceof CloudError ? 'Something went wrong with your account. Try again in a moment.' : e.message);

// ---- Rows ----

const rest = async (path, opts = {}) => call(`/rest/v1/${path}`, { ...opts, token: await token() });
const RETURN = { Prefer: 'return=representation' };

export const listItems = () => rest('items?select=id,rev&limit=1000');
export const getItems = (ids) => rest(`items?select=id,rev,data&id=in.(${ids.join(',')})`);

/** Both return the new version number, or null if another device got there first. */
export async function insertItem(id, data) {
  try {
    return (await rest('items?select=rev', { method: 'POST', body: { id, data }, headers: RETURN }))[0].rev;
  } catch (e) {
    if (e.status === 409) return null;
    throw e;
  }
}
export async function updateItem(id, rev, data) {
  const rows = await rest(`items?select=rev&id=eq.${id}&rev=eq.${rev}`, { method: 'PATCH', body: { data }, headers: RETURN });
  return rows[0]?.rev ?? null;
}

export const knownPhotos = async (ids) => (await rest(`photos?select=id&id=in.(${ids.join(',')})`)).map((r) => r.id);

export async function sendPhoto(id, jpeg) {
  try {
    await rest('photos', { method: 'POST', body: { id, jpeg }, headers: { Prefer: 'return=minimal' }, ms: 90000 });
  } catch (e) {
    if (e.status !== 409) throw e; // already there
  }
}
export const fetchPhoto = async (id) => (await rest(`photos?select=jpeg&id=eq.${id}`, { ms: 90000 }))[0]?.jpeg || null;
