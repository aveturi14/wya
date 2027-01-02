// Edge Function auth-email (#541), Supabase Auth's Send Email hook. As in unit_sendEmails.mjs: the database
// and the mail transport are fakes, so nothing leaves this process and no email is sent.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, mock, test } from 'node:test';

registerHooks({ resolve: (specifier, context, next) => next(specifier.replace(/^npm:(@supabase\/supabase-js)@2$/, '$1'), context) });
const env = {};
globalThis.Deno = { env: { get: (k) => env[k] } };

let calls, dbError, mails, fail, hang, background;
globalThis.fetch = async (input, init) => {
  const url = new URL(input);
  assert.equal(url.pathname, '/rest/v1/rpc/allow_auth_email');
  calls.push(JSON.parse(init.body));
  return new Response(JSON.stringify(dbError ?? null), { status: dbError ? 400 : 200, headers: { 'Content-Type': 'application/json' } });
};
const logged = [];
for (const level of ['log', 'info', 'warn', 'error']) mock.method(console, level, (...args) => logged.push(args.join(' ')));

// Not a literal path: tsc would follow it into the Deno sources it excludes
const path = '../functions/auth-email/handler.ts';
const { handler } = await import(path);

const key = Buffer.from('a-test-hook-secret-of-32-bytes!!');
const hmac = async (secret, data) => {
  const k = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Buffer.from(await crypto.subtle.sign('HMAC', k, Buffer.from(data))).toString('base64');
};
const fake = () => ({
  sendMail: async (mail) => {
    if (fail) throw Object.assign(new Error(`rejected ${mail.to.address}`), { code: 'EAUTH', responseCode: 535 });
    if (hang) await new Promise((r) => setTimeout(r, 30));
    mails.push(mail);
  },
});
// .wya isn't a real domain, and isn't one reserved for tests, which the hook skips (#570)
const payload = (type, data = {}, user = {}) => ({
  user: { id: 'account-1', email: 'jo@mail.wya', ...user },
  email_data: { token: '11112222', token_new: '', token_hash: 'private-hash', redirect_to: 'https://app.test/reset-password', email_action_type: type, ...data },
});
async function run(body, { age = 0, secret = key, headers, answerBy = 1000 } = {}) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const at = String(Math.floor(Date.now() / 1000) - age);
  const signature = await hmac(secret, `msg_1.${at}.${raw}`);
  const req = new Request('https://fn.test/auth-email', {
    method: 'POST', body: raw,
    headers: headers ?? { 'webhook-id': 'msg_1', 'webhook-timestamp': at, 'webhook-signature': `v1,${signature}` },
  });
  const res = await handler(req, fake, (work) => background.push(work), answerBy);
  return { status: res.status, body: await res.json() };
}
const ok = { status: 200, body: {} };
const refusal = (http_code, message) => ({ status: 200, body: { error: { http_code, message } } });
const to = () => mails.map((m) => m.to.address);

beforeEach(() => {
  for (const k of Object.keys(env)) delete env[k];
  Object.assign(env, {
    SUPABASE_URL: 'https://supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    SEND_EMAIL_HOOK_SECRET: `v1,whsec_${key.toString('base64')}`, SMTP_USER: 'sender@wya.test', SMTP_PASSWORD: 'fake-password',
  });
  calls = []; mails = []; background = []; logged.length = 0; dbError = undefined; fail = hang = false;
});

test('auth-email: only a fresh, correctly signed call; a missing secret refuses everyone', async () => {
  const body = payload('magiclink');
  assert.equal((await run(body, { headers: {} })).status, 401, 'unsigned');
  assert.equal((await run(body, { secret: Buffer.from('another secret') })).status, 401, 'wrong secret');
  assert.equal((await run(body, { age: 301 })).status, 401, 'old');
  assert.equal((await run(body, { age: -301 })).status, 401, 'from the future');
  delete env.SEND_EMAIL_HOOK_SECRET;
  assert.equal((await run(body)).status, 401, 'no secret');
  assert.equal(calls.length + mails.length, 0);
});

test('auth-email: each type is checked against the limits and sent to the right address', async () => {
  for (const [type, kind] of [['signup', 'signin'], ['magiclink', 'signin'], ['reauthentication', 'password'], ['recovery', 'reset']]) {
    calls = []; mails = [];
    assert.deepEqual(await run(payload(type)), ok, type);
    assert.deepEqual(calls, [{ p_emails: ['jo@mail.wya'], p_kinds: [kind], p_account: 'account-1' }], type);
    assert.deepEqual(to(), ['jo@mail.wya'], type);
    assert.ok(!mails[0].subject.includes('11112222'), type);
    assert.equal(mails[0].text.includes('11112222'), type !== 'recovery', type);
  }
  mails = [];
  await run(payload('recovery'));
  assert.match(mails[0].text, /\nhttps:\/\/supabase\.test\/auth\/v1\/verify\?token=private-hash&type=recovery&redirect_to=https%3A%2F%2Fapp\.test%2Freset-password\n/);
});

test('auth-email: a notice has its own count; over it the email is skipped and the change still succeeds', async () => {
  const both = async () => {
    assert.deepEqual(await run(payload('password_changed_notification')), ok);
    assert.deepEqual(await run(payload('email_changed_notification', { old_email: 'old@mail.wya' })), ok);
  };
  await both();
  assert.deepEqual(calls.map((c) => [c.p_emails, c.p_kinds]), [[['jo@mail.wya'], ['notice']], [['old@mail.wya'], ['notice']]]);
  assert.deepEqual(to(), ['jo@mail.wya', 'old@mail.wya']);
  mails = [];
  dbError = { code: 'P0001', hint: 'rate_limited' };
  await both();
  assert.equal(mails.length, 0);
});

test('auth-email: a notice still goes when the limit cannot be checked', async () => {
  for (const error of [{ code: 'XX000' }, { code: 'PGRST202' }, { code: 'P0001', hint: 'bad_email' }]) {
    dbError = error;
    mails = [];
    assert.deepEqual(await run(payload('password_changed_notification')), ok);
    assert.equal(mails.length, 1, error.code);
  }
});

test('auth-email: changing address sends each code to its own address, or one code to the new one', async () => {
  const user = { new_email: 'new@mail.wya' };
  assert.deepEqual(await run(payload('email_change', { token_new: '33334444' }, user)), ok);
  assert.deepEqual(calls, [{ p_emails: ['jo@mail.wya', 'new@mail.wya'], p_kinds: ['change-old', 'change-new'], p_account: 'account-1' }]);
  assert.deepEqual(to(), ['jo@mail.wya', 'new@mail.wya']);
  assert.ok(mails[0].text.includes('11112222') && mails[1].text.includes('33334444'));
  assert.ok(!mails[0].text.includes('new@mail.wya'), 'a typed address is left out');
  mails = [];
  await run(payload('email_change', {}, user));
  assert.deepEqual(to(), ['new@mail.wya']);
  assert.ok(mails[0].text.includes('11112222'));
});

test('auth-email: unused notices send nothing and succeed; invites and unknown types are refused', async () => {
  assert.deepEqual(await run(payload('identity_linked_notification')), ok);
  for (const type of ['invite', 'something_new', 'jo@mail.wya']) {
    assert.deepEqual(await run(payload(type)), refusal(400, "wya doesn't send that email."), type);
  }
  assert.deepEqual(await run('not json'), refusal(400, 'Something went wrong. Try again in a moment.'));
  assert.equal(calls.length + mails.length, 0);
  assert.ok(!logged.join().includes('@'));
});

test('auth-email: over the limit or with no counted code nothing is sent', async () => {
  for (const [hint, status, message] of [['rate_limited', 429, 'Too many codes asked for. Try again in an hour.'],
    ['no_slot', 429, 'Ask for a new code from the wya sign-in screen.'],
    [undefined, 500, 'Something went wrong. Try again in a moment.']]) {
    dbError = { code: 'P0001', hint, message: 'private jo@mail.wya' };
    assert.deepEqual(await run(payload('magiclink')), refusal(status, message), hint);
  }
  assert.equal(mails.length, 0);
});

test('auth-email: a database without the migration still sends', async () => {
  dbError = { code: 'PGRST202', message: 'no function' };
  assert.deepEqual(await run(payload('magiclink')), ok);
  assert.equal(mails.length, 1);
});

test('auth-email: missing mail settings use up nothing; a Gmail failure says so and logs codes only', async () => {
  const failed = refusal(500, "Couldn't send the email. Try again in a moment.");
  delete env.SMTP_PASSWORD;
  assert.deepEqual(await run(payload('magiclink')), failed);
  assert.deepEqual(await run(payload('password_changed_notification')), ok, 'a notice never blocks the change');
  assert.equal(calls.length, 0);
  env.SMTP_PASSWORD = 'fake-password';
  fail = true;
  logged.length = 0;
  assert.deepEqual(await run(payload('magiclink')), failed);
  assert.deepEqual(logged, ['auth email not sent magiclink send_failed EAUTH 535']);
});

test('auth-email: a slow Gmail is answered in time and finishes in the background', async () => {
  hang = true;
  assert.deepEqual(await run(payload('magiclink'), { answerBy: 1 }), ok);
  assert.equal(mails.length, 0);
  await Promise.all(background);
  assert.equal(mails.length, 1);
});

test('auth-email: a reserved test address gets no email, and the answer and the count are the same (#570)', async () => {
  for (const email of ['jo@wya.test', 'JO@WYA.TEST', 'jo@localhost', 'jo@a.invalid', 'jo@b.example', 'jo@example.com', 'jo@mail.example.org', 'jo@example.net']) {
    for (const type of ['signup', 'magiclink', 'reauthentication', 'recovery', 'email_change', 'password_changed_notification', 'email_changed_notification']) {
      calls = [];
      assert.deepEqual(await run(payload(type, { old_email: email }, { email, new_email: email })), ok, `${type} ${email}`);
      assert.deepEqual(calls.map((c) => c.p_emails), [[email]], `${type} ${email}`);
    }
  }
  assert.deepEqual(to(), []);
  dbError = { code: 'P0001', hint: 'rate_limited' };
  assert.deepEqual(await run(payload('magiclink', {}, { email: 'jo@wya.test' })), refusal(429, 'Too many codes asked for. Try again in an hour.'));
});

test('auth-email: moving from a test address to a real one still emails the real one; lookalikes get theirs (#570)', async () => {
  await run(payload('email_change', { token_new: '33334444' }, { email: 'jo@wya.test', new_email: 'new@mail.wya' }));
  assert.deepEqual(to(), ['new@mail.wya']);
  assert.ok(mails[0].text.includes('33334444'));
  mails = [];
  const real = ['jo@latest.com', 'jo@contest', 'jo@myexample.com', 'jo@test.com', 'test@mail.wya', 'jo@example.com.au'];
  for (const email of real) await run(payload('magiclink', {}, { email }));
  assert.deepEqual(to(), real);
});
