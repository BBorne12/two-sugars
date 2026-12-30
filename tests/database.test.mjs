// Attacks the real database rules. Needs a local Supabase with database/two_sugars.sql freshly run in it:
//   CLOUD_URL=http://127.0.0.1:... CLOUD_KEY=... npm test
import test from 'node:test';
import assert from 'node:assert/strict';

const { CLOUD_URL: url, CLOUD_KEY: key } = process.env;
const local = /^http:\/\/(127\.0\.0\.1|localhost):/.test(url || ''); // never against the real one

const call = async (path, { method = 'GET', body, device, prefer } = {}) => {
  const r = await fetch(`${url}/rest/v1/${path}`, { method, body: body && JSON.stringify(body), headers: { apikey: key, 'Content-Type': 'application/json', ...(device && { 'x-two-sugars': device }), ...(prefer && { Prefer: prefer }) } });
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
};
const rpc = (name, body = {}, device) => call(`rpc/two_sugars_${name}`, { method: 'POST', body, device });
const enter = async (code, choosing) => (await rpc('enter', { code, choosing })).data;

test('the shelf only opens with the PIN', { skip: local ? false : 'needs a local Supabase' }, async (t) => {
  const add = (device, id, data) => call('two_sugars_books?select=rev', { method: 'POST', body: { id, data }, device, prefer: 'return=representation' });
  const books = (device) => call('two_sugars_books?select=id,rev', { device });
  assert.equal((await rpc('started')).data, false, 'start with fresh tables');
  assert.equal((await enter('123456')).problem, 'not_chosen');
  for (const bad of ['12345', '1234567', 'abcdef', '', null]) assert.equal((await enter(bad, true)).problem, 'six_digits');

  const race = await Promise.all([enter('482913', true), enter('482913', true)]);
  assert.deepEqual(race.map((r) => r.problem || 'in').sort(), ['already_chosen', 'in']);
  const a = race.find((r) => r.key).key;
  const b = (await enter('482913')).key;
  assert.equal((await rpc('started')).data, true);
  assert.equal((await add(a, 'book1', { note: 'secret' })).data[0].rev, 1);
  assert.equal((await call('two_sugars_photos', { method: 'POST', body: { id: 'p1', jpeg: 'abc' }, device: a, prefer: 'return=minimal' })).status, 201);

  await t.test('both devices see the same shelf', async () => {
    assert.deepEqual((await books(b)).data, [{ id: 'book1', rev: 1 }]);
    assert.equal((await call('two_sugars_photos?select=jpeg&id=eq.p1', { device: b })).data[0].jpeg, 'abc');
  });
  await t.test('a stranger with only the public key gets nothing, and is told so', async () => {
    for (const device of [undefined, 'guess', "' or true --"]) {
      for (const table of ['books', 'photos']) {
        const r = await call(`two_sugars_${table}?select=*`, { device });
        assert.equal(r.status, 401);
        assert.equal(r.data.message, 'two_sugars_locked');
      }
      assert.equal((await add(device, 'x', {})).status, 401);
      assert.equal((await call('two_sugars_books?id=eq.book1', { method: 'PATCH', body: { data: {} }, device })).status, 401);
      assert.equal((await rpc('change_pin', { code: '111111' }, device)).status, 401);
      assert.equal((await rpc('leave', {}, device)).status, 204);
    }
    assert.equal((await books(a)).status, 200);
  });
  await t.test('nobody can delete, or see the PIN, the devices or the history', async () => {
    for (const table of ['books', 'photos']) assert.equal((await call(`two_sugars_${table}?id=neq.none`, { method: 'DELETE', device: a })).status, 401, table);
    for (const table of ['pin', 'devices', 'history']) assert.equal((await call(`two_sugars_${table}?select=*`, { device: a })).status, 401, table);
    assert.equal((await call('two_sugars_photos?id=eq.p1', { method: 'PATCH', body: { jpeg: 'zzz' }, device: a })).status, 401);
    assert.notEqual((await rpc('fingerprint', {}, a)).status, 200);
    assert.equal((await books(a)).data.length, 1);
    assert.equal((await call('two_sugars_photos?select=jpeg', { device: a })).data[0].jpeg, 'abc');
  });
  await t.test('a save based on an old version is refused', async () => {
    const put = (device, n) => call('two_sugars_books?id=eq.book1&rev=eq.1&select=rev', { method: 'PATCH', body: { data: { n } }, device, prefer: 'return=representation' });
    const both = await Promise.all([put(a, 'x'), put(b, 'y')]);
    assert.deepEqual(both.map((r) => r.data.length).sort(), [0, 1]);
    assert.equal((await books(a)).data[0].rev, 2);
    assert.equal((await call('two_sugars_books?id=eq.book1', { method: 'PATCH', body: { rev: 99 }, device: a })).status, 401);
  });
  await t.test('adding the same thing twice is harmless', async () => {
    assert.equal((await call('two_sugars_photos', { method: 'POST', body: { id: 'p1', jpeg: 'other' }, device: b })).status, 409);
    assert.equal((await add(b, 'book1', {})).status, 409);
    assert.equal((await call('two_sugars_photos?select=jpeg&id=eq.p1', { device: a })).data[0].jpeg, 'abc');
  });
  await t.test('a new PIN shuts out the other devices, and the old PIN stops working', async () => {
    assert.equal((await rpc('change_pin', { code: '12' }, a)).data.problem, 'six_digits');
    assert.deepEqual((await rpc('change_pin', { code: '777001' }, a)).data, {});
    assert.equal((await books(a)).status, 200);
    assert.equal((await books(b)).status, 401);
    assert.equal((await enter('482913')).problem, 'wrong_pin');
    const again = (await enter('777001')).key;
    assert.equal((await books(again)).status, 200);
    await rpc('leave', {}, again);
    assert.equal((await books(again)).status, 401);
  });
  await t.test('guessing is cut off after ten, even all at once, and devices already in carry on', async () => {
    const guesses = await Promise.all(Array.from({ length: 25 }, (_, i) => enter(String(100000 + i))));
    assert.equal(guesses.filter((g) => g.problem === 'wrong_pin').length, 10);
    assert.equal(guesses.filter((g) => g.problem === 'too_many').length, 15);
    assert.equal((await enter('777001')).problem, 'too_many');
    assert.equal((await books(a)).status, 200);
  });
});
