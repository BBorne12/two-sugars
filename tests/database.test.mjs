// Attacks the real database rules. Needs the local Supabase:
//   supabase start
//   CLOUD_URL=http://127.0.0.1:45321 CLOUD_KEY=... CLOUD_MAIL=http://127.0.0.1:45324 npm test
import test from 'node:test';
import assert from 'node:assert/strict';

const { CLOUD_URL: url, CLOUD_KEY: key, CLOUD_MAIL: mail } = process.env;
const local = /^http:\/\/(127\.0\.0\.1|localhost):/.test(url || ''); // never against the real one
const opts = { skip: local && mail ? false : 'needs the local Supabase' };

const call = async (path, { method = 'GET', body, token, prefer } = {}) => {
  const r = await fetch(url + path, { method, redirect: 'manual', body: body && JSON.stringify(body), headers: { apikey: key, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...(prefer && { Prefer: prefer }) } });
  const text = await r.text();
  return { status: r.status, data: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : text };
};
async function person() {
  const email = `test-${crypto.randomUUID()}@example.com`;
  const password = crypto.randomUUID();
  const up = await call('/auth/v1/signup', { method: 'POST', body: { email, password } });
  assert.equal(up.status, 200, JSON.stringify(up.data));
  assert.ok(!up.data.access_token, 'an account must be confirmed by email first');
  const early = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
  assert.equal(early.data.error_code, 'email_not_confirmed');
  let msg;
  for (let i = 0; i < 30 && !msg; i++) {
    const found = await (await fetch(`${mail}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    msg = found.messages?.[0];
    if (!msg) await new Promise((r) => setTimeout(r, 200));
  }
  const { HTML } = await (await fetch(`${mail}/api/v1/message/${msg.ID}`)).json();
  await fetch(HTML.match(/href="([^"]+verify[^"]+)"/)[1].replaceAll('&amp;', '&'), { redirect: 'manual' });
  const signed = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
  return { token: signed.data.access_token, id: signed.data.user.id };
}

test('the database keeps each account’s rows private and permanent', opts, async (t) => {
  const [a, b] = await Promise.all([person(), person()]);
  const add = (who, id, data) => call('/rest/v1/items?select=rev', { method: 'POST', body: { id, data }, token: who.token, prefer: 'return=representation' });
  assert.equal((await add(a, 'book1', { note: 'secret' })).data[0].rev, 1);
  assert.equal((await call('/rest/v1/photos', { method: 'POST', body: { id: 'p1', jpeg: 'abc' }, token: a.token, prefer: 'return=minimal' })).status, 201);

  await t.test('a stranger with only the public key sees and writes nothing', async () => {
    for (const table of ['items', 'photos', 'item_history']) assert.ok([401, 403, 404].includes((await call(`/rest/v1/${table}?select=*`)).status), table);
    assert.ok([401, 403].includes((await call('/rest/v1/items', { method: 'POST', body: { id: 'x', data: {} } })).status));
  });
  await t.test('another account sees and changes nothing of yours', async () => {
    assert.deepEqual((await call('/rest/v1/items?select=*', { token: b.token })).data, []);
    assert.deepEqual((await call('/rest/v1/photos?select=*', { token: b.token })).data, []);
    const hit = await call('/rest/v1/items?id=eq.book1&select=rev', { method: 'PATCH', body: { data: {} }, token: b.token, prefer: 'return=representation' });
    assert.deepEqual(hit.data, []);
    for (const table of ['items', 'photos']) {
      const forged = await call(`/rest/v1/${table}`, { method: 'POST', body: { id: 'z', owner: a.id, ...(table === 'items' ? { data: {} } : { jpeg: 'x' }) }, token: b.token });
      assert.equal(forged.status, 403, table);
    }
    assert.equal((await add(b, 'book1', { mine: true })).data[0].rev, 1); // same id, separate shelf
  });
  await t.test('nobody can delete, not even you', async () => {
    for (const table of ['items', 'photos']) assert.equal((await call(`/rest/v1/${table}?id=neq.none`, { method: 'DELETE', token: a.token })).status, 403, table);
    assert.equal((await call('/rest/v1/photos?id=eq.p1', { method: 'PATCH', body: { jpeg: 'zzz' }, token: a.token })).status, 403);
    assert.equal((await call('/rest/v1/item_history?select=*', { token: a.token })).status, 403);
  });
  await t.test('a save based on an old version is refused', async () => {
    const put = (rev, n) => call(`/rest/v1/items?id=eq.book1&rev=eq.${rev}&select=rev`, { method: 'PATCH', body: { data: { n } }, token: a.token, prefer: 'return=representation' });
    const both = await Promise.all([put(1, 'x'), put(1, 'y')]);
    assert.deepEqual(both.map((r) => r.data.length).sort(), [0, 1]);
    assert.equal((await call('/rest/v1/items?select=rev&id=eq.book1', { token: a.token })).data[0].rev, 2);
    assert.equal((await call('/rest/v1/items?id=eq.book1', { method: 'PATCH', body: { rev: 99 }, token: a.token })).status, 403);
  });
  await t.test('adding the same photo twice is harmless', async () => {
    assert.equal((await call('/rest/v1/photos', { method: 'POST', body: { id: 'p1', jpeg: 'other' }, token: a.token })).status, 409);
    assert.equal((await call('/rest/v1/photos?select=jpeg&id=eq.p1', { token: a.token })).data[0].jpeg, 'abc');
  });
  await t.test('the daily check-in works without an account', async () => {
    assert.equal((await call('/rest/v1/rpc/awake', { method: 'POST', body: {} })).status, 200);
  });
});
