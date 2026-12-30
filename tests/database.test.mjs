// Attacks the real database rules. Needs a local Supabase with database/two_sugars.sql freshly run in it, plus:
//   insert into public.two_sugars_invites (fingerprint, host) values (public.two_sugars_hash('long-secret'), true);
//   CLOUD_URL=http://127.0.0.1:... CLOUD_KEY=... CLOUD_SECRET=... npm test   (the secret is the local service key)
import test from 'node:test';
import assert from 'node:assert/strict';

const { CLOUD_URL: url, CLOUD_KEY: key, CLOUD_SECRET: secret } = process.env;
const local = /^http:\/\/(127\.0\.0\.1|localhost):/.test(url || ''); // never against the real one

const call = async (path, { method = 'GET', body, device, prefer } = {}) => {
  const r = await fetch(`${url}/rest/v1/${path}`, { method, body: body && JSON.stringify(body), headers: { apikey: key, 'Content-Type': 'application/json', ...(device && { 'x-two-sugars': device }), ...(prefer && { Prefer: prefer }) } });
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
};
const rpc = (name, body = {}, device) => call(`rpc/two_sugars_${name}`, { method: 'POST', body, device });
/** What the email function does when someone fills in the form. */
const askFor = async (who, email, note = '') => (await (await fetch(`${url}/rest/v1/rpc/two_sugars_ask`, { method: 'POST', headers: { apikey: secret, Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ who, email, note }) })).json());
const enter = async (shelf_name, code) => (await rpc('enter', { shelf_name, code })).data;
const join = async (invite, shelf_name, code) => (await rpc('join', { invite, shelf_name, code })).data;
const back = { prefer: 'return=representation' };
const add = (device, id, data) => call('two_sugars_books?select=rev', { method: 'POST', body: { id, data }, device, ...back });
const change = (device, id, body) => call(`two_sugars_books?id=eq.${id}&select=rev`, { method: 'PATCH', body, device, ...back });
const addPhoto = (device, body) => call('two_sugars_photos', { method: 'POST', body, device, prefer: 'return=minimal' });
const books = async (device) => (await call('two_sugars_books?select=id,data&order=id', { device })).data;

test('each couple has a shelf only they can open', { skip: local ? false : 'needs a local Supabase' }, async (t) => {
  assert.equal((await join('guess', 'the-hosts', '111111')).problem, 'no_invite');
  assert.equal((await join('long-secret', 'the-hosts', '11111')).problem, 'six_digits');
  const host = await join('long-secret', 'The Hosts!', '111111');
  assert.deepEqual([host.name, host.host, host.photos], ['the-hosts', true, 500], 'start with fresh tables and the invite above');
  const invite = async (for_name) => (await rpc('invite', for_name ? { for_name } : {}, host.key)).data.invite;

  // Two couples who picked the same PIN and, thanks to a shared link, have a book with the same id.
  const first = await invite();
  assert.deepEqual((await rpc('open_invite', { invite: first })).data, { starts: true, name: null });
  for (const bad of ['', 'ab', '!!!', null, 'x'.repeat(41)]) assert.equal((await join(first, bad, '482913')).problem, 'bad_name');
  assert.equal((await join(first, 'the hosts', '482913')).problem, 'name_taken');
  const race = await Promise.all([join(first, 'Sam & Alex', '482913'), join(first, 'Sam & Alex 2', '482913'), join(first, 'Sam & Alex 3', '482913')]);
  assert.deepEqual(race.map((r) => r.problem || 'in').sort(), ['in', 'no_invite', 'no_invite'], 'an invite works once');
  const sam = race.find((r) => r.key);
  await rpc('rename', { shelf_name: 'sam-and-alex' }, sam.key);
  const cy = await join(await invite(), 'Cy and Zoë', '482913');
  assert.deepEqual([cy.name, cy.host, cy.photos], ['cy-and-zoë', false, 100]);
  assert.equal((await add(sam.key, 'same', { of: 'sam' })).data[0].rev, 1);
  assert.equal((await add(cy.key, 'same', { of: 'cy' })).data[0].rev, 1);
  await add(cy.key, 'only-cy', { of: 'cy' });
  assert.equal((await addPhoto(sam.key, { id: 'p1', jpeg: 'sam' })).status, 201);
  assert.equal((await addPhoto(cy.key, { id: 'p1', jpeg: 'cy' })).status, 201);
  await addPhoto(cy.key, { id: 'p2', jpeg: 'cy' });
  const cyShelf = (await call('two_sugars_books?select=shelf&limit=1', { device: cy.key })).data[0].shelf;

  await t.test('the shelf name and PIN lead to the right shelf, however the name is typed', async () => {
    for (const name of ['sam-and-alex', ' Sam and Alex ', 'SAM & ALEX']) assert.equal((await books((await enter(name, '482913')).key))[0].data.of, 'sam');
    assert.equal((await books((await enter('Cy and Zoë', '482913')).key)).length, 2);
    for (const name of ['nobody', '', null, "' or true --", '%']) assert.deepEqual(await enter(name, '482913'), { problem: 'no_match' });
    assert.deepEqual(await enter('sam-and-alex', '111111'), { problem: 'no_match' }, 'a wrong PIN looks the same as a wrong name');
  });
  await t.test('nobody can see another couple’s books or photos, not even the host', async () => {
    for (const [device, of] of [[sam.key, 'sam'], [cy.key, 'cy']]) for (const b of await books(device)) assert.equal(b.data.of, of);
    assert.deepEqual(await books(host.key), []);
    for (const device of [sam.key, host.key]) {
      assert.deepEqual((await call('two_sugars_books?select=*&id=eq.only-cy', { device })).data, []);
      assert.deepEqual((await call(`two_sugars_books?select=*&shelf=eq.${cyShelf}`, { device })).data, []);
      assert.deepEqual((await call(`two_sugars_books?select=*&or=(shelf.eq.${cyShelf},rev.gt.0)&data->>of=eq.cy`, { device })).data, []);
      assert.deepEqual((await call(`two_sugars_photos?select=*&shelf=eq.${cyShelf}`, { device })).data, []);
      assert.deepEqual((await call('two_sugars_photos?select=id&id=in.(p2)', { device })).data, []);
    }
    assert.equal((await call('two_sugars_photos?select=jpeg&id=eq.p1', { device: sam.key })).data[0].jpeg, 'sam');
  });
  await t.test('nobody can change or add to another couple’s shelf', async () => {
    assert.deepEqual((await change(sam.key, 'only-cy', { data: { of: 'sam' } })).data, []);
    assert.equal((await change(sam.key, 'same', { data: { of: 'sam', n: 2 } })).data.length, 1);
    assert.deepEqual((await books(cy.key)).map((b) => b.data), [{ of: 'cy' }, { of: 'cy' }]);
    assert.equal((await change(sam.key, 'same', { shelf: cyShelf })).status, 401);
    assert.equal((await call('two_sugars_books', { method: 'POST', body: { id: 'gift', data: {}, shelf: cyShelf }, device: sam.key })).status, 401);
    assert.equal((await addPhoto(sam.key, { id: 'gift', jpeg: 'x', shelf: cyShelf })).status, 401);
    assert.equal((await books(cy.key)).length, 2);
  });
  await t.test('a stranger with only the public key gets nothing, and is told so', async () => {
    for (const device of [undefined, 'guess', "' or true --"]) {
      for (const table of ['books', 'photos']) {
        const r = await call(`two_sugars_${table}?select=*`, { device });
        assert.equal(r.status, 401);
        assert.equal(r.data.message, 'two_sugars_locked');
      }
      assert.equal((await add(device, 'x', {})).status, 401);
      assert.equal((await change(device, 'same', { data: {} })).status, 401);
      for (const [name, body] of [['change_pin', { code: '111111' }], ['rename', { shelf_name: 'mine-now' }], ['about'], ['invite'], ['couples']]) assert.equal((await rpc(name, body, device)).status, 401, name);
      assert.equal((await rpc('leave', {}, device)).status, 204);
    }
  });
  await t.test('nobody can delete, or see PINs, invites, devices or history', async () => {
    for (const device of [sam.key, host.key]) {
      for (const table of ['books', 'photos']) assert.equal((await call(`two_sugars_${table}?id=neq.none`, { method: 'DELETE', device })).status, 401, table);
      for (const table of ['shelves', 'invites', 'devices', 'history', 'requests']) assert.equal((await call(`two_sugars_${table}?select=*`, { device })).status, 401, table);
      for (const [name, body] of [['let_in', { to_shelf: cyShelf }], ['hash', { secret: 'x' }], ['host_only', {}], ['tidy', { name: 'x' }]]) assert.ok((await rpc(name, body, device)).status >= 400, name);
      assert.equal((await call('two_sugars_photos?id=eq.p1', { method: 'PATCH', body: { jpeg: 'zzz' }, device })).status, 401);
    }
  });
  await t.test('only the host can invite, and sees names and counts but no books', async () => {
    for (const name of ['invite', 'couples']) assert.equal((await rpc(name, {}, sam.key)).status, 403, name);
    assert.equal((await rpc('invite', { for_name: 'cy-and-zoë' }, sam.key)).status, 403);
    const r = (await rpc('couples', {}, host.key)).data;
    assert.deepEqual(r.couples, [{ name: 'sam-and-alex', photos: 1 }, { name: 'cy-and-zoë', photos: 2 }]);
    assert.ok(r.used > 0 && r.space === 300 * 1024 * 1024);
  });
  await t.test('requests for an invite: only the host sees them, and nobody can find out who asked', async () => {
    assert.deepEqual(await askFor('  Kit\n Lee ', ' Kit@Example.com ', 'x'.repeat(600)), { new: true, name: 'Kit Lee', email: 'kit@example.com' });
    assert.deepEqual(await askFor('Someone else', 'KIT@example.com'), { new: false }, 'one open request per address');
    for (const [who, email, problem] of [['', 'a@b.co', 'bad_who'], [null, 'a@b.co', 'bad_who'], ['x'.repeat(61), 'a@b.co', 'bad_who'], ['A', 'nope', 'bad_email'], ['A', 'a@b', 'bad_email'], ['A', null, 'bad_email'], ['A', 'a@b.co, c@d.co', 'bad_email'], ['A', 'a@b.co\nBcc: c@d.co', 'bad_email'], ['A', '<a@b.co>', 'bad_email']])
      assert.deepEqual(await askFor(who, email), { problem }, String(email));
    for (const device of [undefined, sam.key, host.key]) assert.ok((await rpc('ask', { who: 'A', email: 'kit@example.com', note: '' }, device)).status >= 400, 'the public key can’t ask directly');
    const { requests } = (await rpc('couples', {}, host.key)).data;
    assert.deepEqual(requests.map((r) => [r.name, r.email, r.note.length]), [['Kit Lee', 'kit@example.com', 500]]);
    const { id } = requests[0];
    for (const name of ['approve', 'drop_request']) {
      assert.equal((await rpc(name, { request: id }, sam.key)).status, 403, name);
      assert.equal((await rpc(name, { request: id })).status, 401, name);
    }
    const yes = (await rpc('approve', { request: id }, host.key)).data;
    assert.deepEqual([yes.name, yes.email], ['Kit Lee', 'kit@example.com']);
    assert.equal((await rpc('open_invite', { invite: yes.invite })).data.starts, true);
    assert.equal((await rpc('couples', {}, host.key)).data.requests.length, 1, 'stays until the email has gone');
    await rpc('drop_request', { request: id }, host.key);
    assert.equal((await rpc('approve', { request: id }, host.key)).data.problem, 'no_request');
    const flood = await Promise.all(Array.from({ length: 30 }, (_, i) => askFor('Bot', `bot${i}@example.com`)));
    assert.equal(flood.filter((r) => r.new).length, 20, 'twenty a day in all, even all at once');
    assert.equal(flood.filter((r) => r.problem === 'busy_today').length, 10);
  });
  await t.test('a save based on an old version is refused, and adding twice is harmless', async () => {
    const put = (n) => call('two_sugars_books?id=eq.only-cy&rev=eq.1&select=rev', { method: 'PATCH', body: { data: { of: 'cy', n } }, device: cy.key, ...back });
    assert.deepEqual((await Promise.all([put('x'), put('y')])).map((r) => r.data.length).sort(), [0, 1]);
    assert.equal((await change(cy.key, 'only-cy', { rev: 99 })).status, 401);
    assert.equal((await add(cy.key, 'same', {})).status, 409);
    assert.equal((await addPhoto(cy.key, { id: 'p1', jpeg: 'other' })).status, 409);
  });
  await t.test('names can be changed, but not to one that’s taken', async () => {
    assert.equal((await rpc('rename', { shelf_name: 'Cy & Zoë' }, sam.key)).data.problem, 'name_taken');
    assert.equal((await rpc('rename', { shelf_name: '--' }, sam.key)).data.problem, 'bad_name');
    assert.equal((await rpc('rename', { shelf_name: 'Sam & Al' }, sam.key)).data.name, 'sam-and-al');
    assert.equal((await enter('sam-and-alex', '482913')).problem, 'no_match');
    assert.equal((await rpc('about', {}, sam.key)).data.name, 'sam-and-al');
  });
  await t.test('a new PIN shuts out that couple’s other devices and nobody else’s', async () => {
    const phone = (await enter('sam-and-al', '482913')).key;
    assert.equal((await rpc('change_pin', { code: '12' }, sam.key)).data.problem, 'six_digits');
    assert.deepEqual((await rpc('change_pin', { code: '777001' }, sam.key)).data, {});
    assert.equal((await call('two_sugars_books?select=id', { device: phone })).status, 401);
    for (const device of [sam.key, cy.key, host.key]) assert.equal((await call('two_sugars_books?select=id', { device })).status, 200);
    assert.equal((await enter('sam-and-al', '482913')).problem, 'no_match');
    assert.ok((await enter('cy-and-zoë', '482913')).key);
  });
  await t.test('guessing is cut off after ten, even all at once, for that shelf only', async () => {
    assert.ok((await enter('sam-and-al', '777001')).key); // the right PIN clears earlier misses
    const guesses = await Promise.all(Array.from({ length: 25 }, (_, i) => enter('sam-and-al', String(100000 + i))));
    assert.equal(guesses.filter((g) => g.problem === 'no_match').length, 10);
    assert.equal(guesses.filter((g) => g.problem === 'too_many').length, 15);
    assert.equal((await enter('sam-and-al', '777001')).problem, 'too_many');
    assert.equal((await call('two_sugars_books?select=id', { device: sam.key })).status, 200);
    assert.ok((await enter('cy-and-zoë', '482913')).key);
  });
  await t.test('a couple who forgot their PIN gets back in with a link from the host, once', async () => {
    assert.equal((await rpc('invite', { for_name: 'nobody' }, host.key)).data.problem, 'no_match');
    const link = await invite('sam-and-al');
    assert.deepEqual((await rpc('open_invite', { invite: link })).data, { starts: false, name: 'sam-and-al' });
    const again = await join(link, '', '909090');
    assert.equal(again.name, 'sam-and-al');
    assert.equal((await books(again.key))[0].data.of, 'sam');
    assert.equal((await call('two_sugars_books?select=id', { device: sam.key })).status, 401);
    assert.equal((await join(link, '', '909091')).problem, 'no_invite');
    assert.ok((await enter('sam-and-al', '909090')).key);
    await rpc('leave', {}, again.key);
    assert.equal((await call('two_sugars_books?select=id', { device: again.key })).status, 401);
  });
  await t.test('one couple filling their space leaves everyone else’s alone', async () => {
    const many = (n, from) => Array.from({ length: n }, (_, i) => ({ id: `m${from + i}`, jpeg: 'x' }));
    assert.equal((await addPhoto(cy.key, many(149, 0))).status, 413, 'all or nothing');
    assert.equal((await addPhoto(cy.key, many(148, 0))).status, 201);
    const full = await addPhoto(cy.key, { id: 'one-more', jpeg: 'x' });
    assert.deepEqual([full.status, full.data.message], [413, 'two_sugars_full']);
    assert.equal((await addPhoto(host.key, { id: 'one-more', jpeg: 'x' })).status, 201);
    assert.equal((await change(cy.key, 'same', { data: { of: 'cy' } })).data.length, 1, 'books still save');
    const shelf = Array.from({ length: 299 }, (_, i) => ({ id: `b${i}`, data: {} }));
    assert.equal((await call('two_sugars_books', { method: 'POST', body: shelf, device: cy.key })).status, 413);
  });
});
