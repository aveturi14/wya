// Edge Functions send-code and delete-account, and _shared (#198). Deno isn't needed: Deno.env and
// Deno.serve are stubbed, `npm:` resolves to the installed supabase-js, and fetch is a fake, so
// nothing leaves this process and no email is sent. The limits themselves are SQL: code_limits.sql.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, mock, test } from 'node:test';

registerHooks({
  resolve: (specifier, context, next) => next(specifier.replace(/^npm:(@supabase\/supabase-js)@2$/, '$1'), context),
});

const env = {};
let served;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (handler) => { served = handler; } };

const calls = [];
let routes = {};
// A route is [status, body], keyed "METHOD /path". Anything else fails the test.
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input);
  assert.equal(url.host, 'supabase.test', `unexpected call to ${url}`);
  const call = {
    key: `${init.method ?? 'GET'} ${url.pathname}`,
    auth: new Headers(init.headers).get('authorization'),
    query: url.search,
    body: init.body ? JSON.parse(init.body) : undefined,
  };
  calls.push(call);
  assert.ok(routes[call.key], `unexpected call: ${call.key}`);
  const [status, body] = routes[call.key];
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
};
mock.method(console, 'error', () => {});

const load = async (path) => { await import(path); return served; };
const sendCode = await load('../functions/send-code/index.ts');
const deleteAccount = await load('../functions/delete-account/index.ts');
// Not literal paths: tsc would follow them from this file into the Deno sources it excludes
const shared = (name) => import(`../functions/_shared/${name}.ts`);
const { corsHeaders, error, hasWebhookSecret, preflight } = await shared('http');
const { callerClient } = await shared('supabase');

beforeEach(() => {
  Object.assign(env, { SUPABASE_URL: 'http://supabase.test', SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: 'service-key' });
  calls.length = 0;
  routes = {};
});

const request = (body, { method = 'POST', headers } = {}) =>
  new Request('http://fn.test/', { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
const answer = async (res) => ({ status: res.status, body: await res.json() });

// --- _shared ---

test('shared: preflight answers OPTIONS with the CORS headers, and only OPTIONS', async () => {
  for (const fn of [sendCode, deleteAccount]) {
    const res = await fn(request(undefined, { method: 'OPTIONS' }));
    assert.equal(res.status, 200);
    for (const [k, v] of Object.entries(corsHeaders)) assert.equal(res.headers.get(k), v, k);
  }
  assert.equal(calls.length, 0);
  assert.equal(preflight(request({})), null);
  assert.equal(corsHeaders['Access-Control-Allow-Origin'], '*');
  assert.match(corsHeaders['Access-Control-Allow-Headers'], /authorization.*apikey.*content-type/);
});

test('shared: error() is { error, message } as JSON, with CORS headers', async () => {
  const res = error(418, 'teapot', 'No coffee.');
  assert.equal(res.headers.get('Content-Type'), 'application/json');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.deepEqual(await answer(res), { status: 418, body: { error: 'teapot', message: 'No coffee.' } });
});

test('shared: the webhook secret must be set and match exactly', () => {
  const req = (secret) => request({}, { headers: secret === undefined ? {} : { 'x-wya-webhook-secret': secret } });
  assert.equal(hasWebhookSecret(req('abc'), 'S'), false);
  env.S = 'abc';
  assert.equal(hasWebhookSecret(req('abc'), 'S'), true);
  for (const wrong of [undefined, '', 'abd', 'abcd']) assert.equal(hasWebhookSecret(req(wrong), 'S'), false, `${wrong}`);
});

test('shared: no caller client without a Bearer header', () => {
  assert.equal(callerClient(request({})), null);
  assert.equal(callerClient(request({}, { headers: { Authorization: 'Basic abc' } })), null);
});

// --- send-code ---

const SLOT = 'POST /rest/v1/rpc/take_code_slot';
const OTP = 'POST /auth/v1/otp';
const send = async (body, options) => answer(await sendCode(request(body, options)));
const allow = () => { routes = { [SLOT]: [200, null], [OTP]: [200, {}] }; };

test('send-code: POST only', async () => {
  const res = await send(undefined, { method: 'GET' });
  assert.equal(res.status, 405);
  assert.equal(res.body.error, 'method_not_allowed');
  assert.equal(calls.length, 0);
});

test('AUTH-E18 send-code: a missing or oversized address is refused before anything is called', async () => {
  for (const body of ['not json', {}, { email: 5 }, { email: '   ' }, { email: `${'a'.repeat(250)}@x.io` }]) {
    const res = await send(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error, 'bad_email');
  }
  assert.equal(calls.length, 0);
});

test("AUTH-E18 send-code: the database's bad_email is passed on, and nothing is sent", async () => {
  routes = { [SLOT]: [400, { code: 'P0001', hint: 'bad_email', message: 'That email address doesn’t look right.' }] };
  assert.deepEqual(await send({ email: 'nope' }), { status: 400, body: { error: 'bad_email', message: 'That email address doesn’t look right.' } });
  assert.deepEqual(calls.map((c) => c.key), [SLOT]);
});

test('AUTH-H4 send-code: takes a slot with the service key, then asks Auth with the anon key', async () => {
  allow();
  assert.deepEqual(await send({ email: '  Jo@WYA.test ', name: ` ${'n'.repeat(120)} ` }), { status: 200, body: { sent: true } });
  assert.deepEqual(calls.map((c) => [c.key, c.auth]), [[SLOT, 'Bearer service-key'], [OTP, 'Bearer anon-key']]);
  assert.deepEqual(calls[0].body, { p_email: 'jo@wya.test' });
  assert.equal(calls[1].body.email, 'jo@wya.test');
  assert.equal(calls[1].body.create_user, true);
  assert.deepEqual(calls[1].body.data, { full_name: 'n'.repeat(100) });
});

test('send-code: the answer is only { sent: true }, so no code and no word on whether the account exists', async () => {
  // Even if Auth said more, none of it reaches the caller
  routes = { [SLOT]: [200, null], [OTP]: [200, { user: { id: 'existing-user' }, email_otp: '12345678' }] };
  assert.deepEqual(await send({ email: 'jo@wya.test' }), { status: 200, body: { sent: true } });
  // and it never looks the address up: the same two calls for every address
  assert.deepEqual(calls.map((c) => c.key), [SLOT, OTP]);
});

test('AUTH-E19 send-code: over the limit is 429 and Auth is never asked', async () => {
  routes = { [SLOT]: [400, { code: 'P0001', hint: 'rate_limited', message: "You're doing that a lot." }] };
  const res = await send({ email: 'jo@wya.test' });
  assert.equal(res.status, 429);
  assert.equal(res.body.error, 'rate_limited');
  assert.deepEqual(calls.map((c) => c.key), [SLOT]);
});

test('AUTH-E20 send-code: another database failure is 500, without its words, and nothing is sent', async () => {
  routes = { [SLOT]: [500, { code: 'XX000', message: 'internal detail' }] };
  const res = await send({ email: 'jo@wya.test' });
  assert.equal(res.status, 500);
  assert.equal(res.body.error, 'failed');
  assert.doesNotMatch(res.body.message, /internal detail/);
  assert.deepEqual(calls.map((c) => c.key), [SLOT]);
});

test("AUTH-E21 AUTH-E22 send-code: Auth's once-a-minute rule and other Auth errors", async () => {
  routes = { [SLOT]: [200, null], [OTP]: [429, { msg: 'internal detail' }] };
  let res = await send({ email: 'jo@wya.test' });
  assert.equal(res.status, 429);
  assert.equal(res.body.error, 'wait_a_minute');
  assert.match(res.body.message, /Wait a minute.*in an hour/);
  routes[OTP] = [500, { msg: 'internal detail' }];
  res = await send({ email: 'jo@wya.test' });
  assert.equal(res.status, 502);
  assert.equal(res.body.error, 'failed');
  assert.doesNotMatch(res.body.message, /internal detail/);
  // and once Auth is happy again, so is the function
  allow();
  assert.equal((await send({ email: 'jo@wya.test' })).status, 200);
});

// #102: an error's words can quote the address, so only fixed text and codes are logged
const logged = () => JSON.stringify(console.error.mock.calls.map((c) => c.arguments));

test('send-code: a failure is logged by its codes, never by its words', async () => {
  const words = 'no user for guest@wya.test';
  for (const [key, status, body] of [
    [SLOT, 500, { code: 'XX000', message: words, details: words }],
    [OTP, 422, { error_code: 'email_address_invalid', msg: words }],
  ]) {
    routes = { [SLOT]: [200, null], [OTP]: [200, {}], [key]: [status, body] };
    console.error.mock.resetCalls();
    await send({ email: 'guest@wya.test' });
    assert.equal(console.error.mock.callCount(), 1, key);
    assert.doesNotMatch(logged(), /guest|no user/, key);
    assert.match(logged(), /500,"XX000"|422,"email_address_invalid"/, key);
  }
});

// There is no not_configured answer: the handler throws, which the runtime turns into a bare 500.
test('send-code: with a missing secret it fails before calling anything', async () => {
  for (const name of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) {
    const value = env[name];
    delete env[name];
    await assert.rejects(sendCode(request({ email: 'jo@wya.test' })), /is required/, name);
    env[name] = value;
  }
  assert.equal(calls.length, 0);
});

// --- delete-account ---

const UID = 'me-uid';
const RPC = 'POST /rest/v1/rpc/delete_my_account';
const signedIn = { headers: { Authorization: 'Bearer my-token' } };
const remove = async (options = signedIn) => answer(await deleteAccount(request({}, options)));
const account = () => ({
  'GET /auth/v1/user': [200, { id: UID }],
  'GET /rest/v1/photos': [200, [{ path: `ev/${UID}/a.jpg`, thumb_path: `ev/${UID}/a_t.jpg` }, { path: 'ev/other/b.jpg', thumb_path: null }]],
  'GET /rest/v1/chat_messages': [200, [{ image_path: `chat/${UID}/c.jpg` }, { image_path: `covers/other/${UID}.jpg` }]],
  'GET /rest/v1/receipts': [200, [{ image_path: 'other/r.jpg' }]],
  'POST /storage/v1/object/list/avatars': [200, [{ name: 'me.jpg' }]],
  [RPC]: [200, null],
  'DELETE /storage/v1/object/album': [200, []],
  'DELETE /storage/v1/object/event-images': [200, []],
  'DELETE /storage/v1/object/avatars': [200, []],
});
const removed = () => calls.filter((c) => c.key.startsWith('DELETE '));

test('ACC-E11 delete-account: no sign-in, or only the anon key, is 401 and nothing is read', async () => {
  let res = await remove({});
  assert.deepEqual([res.status, res.body.error], [401, 'unauthorized']);
  assert.equal(calls.length, 0);
  routes = { 'GET /auth/v1/user': [401, { msg: 'invalid claim: missing sub' }] };
  res = await remove({ headers: { Authorization: 'Bearer anon-key' } });
  assert.equal(res.status, 401);
  assert.deepEqual(calls.map((c) => c.key), ['GET /auth/v1/user']);
});

test('ACC-E12 delete-account: if any path read fails, nothing is deleted', async () => {
  for (const key of ['GET /rest/v1/photos', 'GET /rest/v1/chat_messages', 'GET /rest/v1/receipts', 'POST /storage/v1/object/list/avatars']) {
    routes = { ...account(), [key]: [500, { message: 'boom' }] };
    calls.length = 0;
    const res = await remove();
    assert.deepEqual([res.status, res.body.error], [500, 'read_failed'], key);
    assert.ok(!calls.some((c) => c.key === RPC), key);
    assert.equal(removed().length, 0, key);
  }
});

test("ACC-E13 ACC-E14 ACC-E15 ACC-E16 delete-account: the database's refusal is passed on and every file stays", async () => {
  for (const hint of ['has_upcoming_events', 'has_open_collections', 'refunds_due', 'has_debts', null]) {
    routes = { ...account(), [RPC]: [400, { code: 'P0001', hint, message: 'Do this first' }] };
    calls.length = 0;
    assert.deepEqual(await remove(), { status: 400, body: { error: hint ?? 'refused', message: 'Do this first' } });
    assert.equal(removed().length, 0);
  }
});

test("ACC-H4 delete-account: reads as the caller (photos and chat with the service key), and removes only paths in the caller's folder", async () => {
  routes = account();
  assert.deepEqual(await remove(), { status: 200, body: { deleted: true } });
  // The service key only removes files and reads the caller's own photo and chat rows, which someone
  // removed from them can't see (#562)
  const byService = (key) => key.startsWith('DELETE ') || key === 'GET /rest/v1/photos' || key === 'GET /rest/v1/chat_messages';
  for (const c of calls) assert.equal(c.auth, byService(c.key) ? 'Bearer service-key' : 'Bearer my-token', c.key);
  for (const [table, column] of [['photos', 'user_id'], ['chat_messages', 'user_id'], ['receipts', 'payer_id']]) {
    assert.match(calls.find((c) => c.key === `GET /rest/v1/${table}`).query, new RegExp(`${column}=eq\\.${UID}`), table);
  }
  // nothing for receipts: its one path is someone else's
  assert.deepEqual(removed().map((c) => [c.key.split('/').pop(), c.body.prefixes]), [
    ['album', [`ev/${UID}/a.jpg`, `ev/${UID}/a_t.jpg`]],
    ['event-images', [`chat/${UID}/c.jpg`]],
    ['avatars', [`${UID}/me.jpg`]],
  ]);
});

test('ACC-E17 delete-account: a file that will not go is logged, the others still go', async () => {
  routes = { ...account(), 'DELETE /storage/v1/object/album': [500, { message: 'boom for guest@wya.test' }] };
  console.error.mock.resetCalls();
  assert.deepEqual(await remove(), { status: 200, body: { deleted: true } });
  assert.equal(removed().length, 3);
  assert.ok(console.error.mock.calls.some((c) => c.arguments[0] === 'files left behind' && c.arguments[1] === 'album'));
  // enough to find them by hand (bucket and whose folder), not the file names or the error's words
  assert.doesNotMatch(logged(), /guest|boom|\.jpg/);
  assert.match(logged(), new RegExp(`${UID}.*500`));
});
