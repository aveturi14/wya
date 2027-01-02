// Edge Function send-emails (#100). As in unit_edgeFunctions.mjs: Deno.env is stubbed and fetch is a fake
// database. The mail transport is a fake too, so nothing leaves this process and no email is sent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { beforeEach, mock, test } from 'node:test';

registerHooks({
  resolve: (specifier, context, next) => {
    // what src/lib/notifications.ts pulls in
    if (specifier === '@/constants/theme') return { url: 'data:text/javascript,export const Theme = undefined', shortCircuit: true };
    if (specifier === '@/lib/pledges') return next(new URL('../../src/lib/pledges.ts', import.meta.url).href, context);
    return next(specifier.replace(/^npm:(@supabase\/supabase-js)@2$/, '$1'), context);
  },
});

const env = {};
globalThis.Deno = { env: { get: (k) => env[k] } };

let queue, calls, markFails, mails, options, refuse;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input);
  assert.equal(url.host, 'supabase.test', `unexpected call to ${url}`);
  const name = url.pathname.split('/').pop();
  calls.push({ name, auth: new Headers(init.headers).get('authorization'), body: JSON.parse(init.body) });
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (name === 'claim_emails') return Array.isArray(queue) ? reply(200, queue) : reply(500, queue);
  assert.equal(name, 'mark_email');
  return markFails-- > 0 ? reply(500, { code: 'XX000', message: 'private detail' }) : reply(200, null);
};
const logged = [];
for (const level of ['log', 'info', 'warn', 'error']) mock.method(console, level, (...args) => logged.push(args.join(' ')));

// Not a literal path: tsc would follow it into the Deno sources it excludes
const path = '../functions/send-emails/handler.ts';
const { handler, linkPath } = await import(path);
const { notificationHref } = await import('../../src/lib/notifications.ts');

const fake = (o) => {
  options = o;
  return { sendMail: async (mail) => { if (refuse[mail.to.address]) throw refuse[mail.to.address]; mails.push(mail); } };
};
const run = async (headers = { 'x-wya-webhook-secret': 'cron-secret' }, method = 'POST') => {
  const res = await handler(new Request('https://fn.test/send-emails', { method, headers }), fake);
  return { status: res.status, body: await res.json() };
};
const row = (n, extra = {}) => ({ outbox_id: `id-${n}`, to_email: `person${n}@wya.test`, type: 'split_owed', event_title: 'Picnic', actor_name: 'Sam', ...extra });
const marks = () => calls.filter((c) => c.name === 'mark_email').map((c) => c.body);

beforeEach(() => {
  for (const k of Object.keys(env)) delete env[k];
  Object.assign(env, {
    SUPABASE_URL: 'https://supabase.test', SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    EMAIL_CRON_SECRET: 'cron-secret', EMAIL_SENDING: 'on', SMTP_USER: 'sender@wya.test', SMTP_PASSWORD: 'fake-password', APP_URL: 'https://app.test',
  });
  queue = []; calls = []; mails = []; refuse = {}; markFails = 0; options = undefined; logged.length = 0;
});

test('send-emails: off unless the switch and every setting are there; nothing is claimed', async () => {
  queue = [row(1)];
  for (const [name, value] of [['EMAIL_SENDING'], ['EMAIL_SENDING', 'true'], ['SMTP_USER'], ['SMTP_PASSWORD'], ['APP_URL']]) {
    const was = env[name];
    env[name] = value;
    assert.deepEqual(await run(), { status: 503, body: { error: 'sending_off', message: 'Email sending is off.' } }, name);
    env[name] = was;
  }
  assert.equal(calls.length, 0);
  assert.equal(options, undefined);
});

test('send-emails: only the timer secret; anything else learns nothing, even whether sending is on', async () => {
  queue = [row(1)];
  const refused = { status: 401, body: { error: 'unauthorized', message: 'Server only.' } };
  const wrong = [{}, { 'x-wya-webhook-secret': 'wrong' }, { 'x-wya-webhook-secret': 'cron-secreT' },
    { Authorization: 'Bearer service-key' }, { Authorization: 'Bearer cron-secret' }];
  for (const on of ['on', undefined]) {
    env.EMAIL_SENDING = on;
    for (const headers of wrong) assert.deepEqual(await run(headers), refused, JSON.stringify(headers));
  }
  // not configured, or empty: refuses everyone
  for (const secret of [undefined, '']) {
    env.EMAIL_CRON_SECRET = secret;
    for (const headers of [{}, { 'x-wya-webhook-secret': '' }, { 'x-wya-webhook-secret': 'undefined' }]) {
      assert.deepEqual(await run(headers), refused);
    }
  }
  env.EMAIL_CRON_SECRET = 'cron-secret';
  assert.equal((await run(undefined, 'GET')).status, 405);
  assert.equal(calls.length, 0);
  assert.equal(mails.length, 0);
});

test('send-emails: a sent email is marked sent, over TLS on port 465, reading the queue with the service key', async () => {
  queue = [row(1)];
  assert.deepEqual(await run(), { status: 200, body: { sent: 1, failed: 0 } });
  assert.deepEqual([options.host, options.port, options.secure], ['smtp.gmail.com', 465, true]);
  assert.deepEqual(mails, [{
    from: { name: 'wya', address: 'sender@wya.test' },
    to: { name: '', address: 'person1@wya.test' },
    subject: 'Your share for Picnic',
    text: 'Sam is asking you to pay your share for Picnic.\n\nOpen wya: https://app.test\n\nYou can turn these emails off under You in wya.\n',
  }]);
  assert.deepEqual(marks(), [{ p_id: 'id-1' }]);
  assert.ok(calls.every((c) => c.auth === 'Bearer service-key'));
});

test('send-emails: every queued type has its own words, and missing names still read well', async () => {
  const types = ['rsvp_reminder', 'event_updated', 'event_cancelled', 'split_owed', 'payment_disputed', 'payment_claimed', 'collect_paid', 'collect_reminder', 'collect_refund_refused'];
  queue = types.map((type, n) => row(n, { type, event_title: null, actor_name: null }));
  await run();
  assert.equal(mails.length, types.length);
  for (const m of mails) assert.doesNotMatch(m.subject + m.text, /News about|null|undefined/);
});

test('send-emails: a new date gives the new and old one, and says what the person answered (#581)', async () => {
  const moved = (n, extra) => row(n, { type: 'event_updated', event_id: ID.event, event_title: 'Rooftop dinner', actor_name: 'Hana Host',
    moved_to: 'Sat 20 Feb, 7:00 PM', moved_from: 'Fri 12 Feb, 7:00 PM', place_changed: false, answer: 'yes', ...extra });
  queue = [moved(1), moved(2, { answer: 'maybe', place_changed: true }), moved(3, { answer: 'invited' }),
    moved(4, { moved_to: 'Fri 12 Feb, 9:00 PM' }), moved(5, { moved_to: null, moved_from: null })];
  await run();
  assert.equal(mails[0].subject, 'Rooftop dinner moved to Sat 20 Feb');
  assert.equal(mails[0].text, `Hana Host changed the date of Rooftop dinner.\n\nNow: Sat 20 Feb, 7:00 PM\nWas: Fri 12 Feb, 7:00 PM\n\n`
    + `You said you're in. If you can't make the new date, tell Hana Host in wya.\n\nOpen wya: https://app.test/event/${ID.event}\n\nYou can turn these emails off under You in wya.\n`);
  assert.match(mails[1].text, /Was: Fri 12 Feb, 7:00 PM\nThe place changed too\.\n\nYou said maybe\. Can you come on the new date\? Tell Hana Host in wya\./);
  assert.match(mails[2].text, /You haven't answered yet\. Can you come on the new date\?/);
  assert.equal(mails[3].subject, 'Rooftop dinner moved to Fri 12 Feb, 9:00 PM', 'the same day, so the time is the news');
  assert.equal(mails[4].subject, 'Rooftop dinner has changed');
});

test('send-emails: a failure is marked failed with a code only, and the next email still goes', async () => {
  queue = [row(1), row(2)];
  refuse['person1@wya.test'] = Object.assign(new Error('550 person1@wya.test refused'), { code: 'EENVELOPE', responseCode: 550 });
  assert.deepEqual(await run(), { status: 200, body: { sent: 1, failed: 1 } });
  assert.deepEqual(marks(), [{ p_id: 'id-1', p_error: 'send_failed EENVELOPE 550' }, { p_id: 'id-2' }]);
  assert.equal(mails[0].to.address, 'person2@wya.test');
});

test('send-emails: a title or name with a line break cannot add a header', async () => {
  const evil = 'Picnic\r\nBcc: someone@evil.test\u2028x\u0000';
  queue = [row(1, { event_title: evil, actor_name: evil }), row(2, { event_title: 'a'.repeat(300) })];
  await run();
  assert.doesNotMatch(mails[0].subject, /[\r\n\u2028\u0000]/);
  assert.match(mails[0].subject, /Picnic Bcc: someone@evil\.test x/);
  assert.equal(mails[0].text.split('\n').length, 6);
  assert.ok(mails[1].subject.length < 120);
});

test('send-emails: a failed mark is tried once more and never stops the batch', async () => {
  queue = [row(1), row(2)];
  markFails = 1;
  await run();
  assert.deepEqual(marks().map((m) => m.p_id), ['id-1', 'id-1', 'id-2']);
  calls = []; markFails = 2;
  assert.deepEqual(await run(), { status: 200, body: { sent: 2, failed: 0 } });
  assert.deepEqual(marks().map((m) => m.p_id), ['id-1', 'id-1', 'id-2']);
});

test('send-emails: a queue that cannot be read sends nothing', async () => {
  queue = { code: 'XX000', message: 'private detail' };
  assert.equal((await run()).status, 500);
  assert.equal(mails.length, 0);
});

test('send-emails: no address, name, title or raw error is logged', async () => {
  queue = [row(1), row(2)];
  refuse['person1@wya.test'] = Object.assign(new Error('private detail person1@wya.test Picnic Sam'), { code: 'person1@wya.test' });
  markFails = 2;
  await run();
  queue = { code: 'XX000', message: 'private detail' };
  await run();
  assert.equal(logged.length, 3);
  assert.doesNotMatch(logged.join('\n') + JSON.stringify(marks()), /@|Picnic|Sam|private detail|fake-password/);
});

const ID = { event: 'aaaaaaaa-1111-2222-3333-444444444444', debt: 'bbbbbbbb-1111-2222-3333-444444444444', pot: 'CCCCCCCC-1111-2222-3333-444444444444' };

test('send-emails: every emailed type links where Activity goes', () => {
  const sql = readFileSync(new URL('../migrations/20261209000400_email_queue.sql', import.meta.url), 'utf8');
  const emailed = sql.match(/select p_type in \(([^)]*)\)/)[1].match(/[a-z_]+/g);
  assert.equal(emailed.length, 8);
  const shapes = [
    {},
    { obligation_id: ID.debt, obligation_kind: 'split' },
    { collection_id: ID.pot },
    { collection_id: ID.pot, obligation_id: ID.debt, obligation_kind: 'collect' },
  ];
  for (const type of emailed) {
    for (const shape of shapes) {
      const row = { type, event_id: ID.event, obligation_id: null, collection_id: null, obligation_kind: null, ...shape };
      const { obligation_id, collection_id, obligation_kind: kind } = row;
      const href = notificationHref({ type, event_id: ID.event, data: { obligation_id, collection_id, kind } });
      // a cancelled event is the one exception: there is nothing left to open
      assert.equal(linkPath(row), type === 'event_cancelled' ? '' : href.replace('/(tabs)', ''), `${type} ${JSON.stringify(shape)}`);
    }
  }
});

test('send-emails: the link is APP_URL plus the page, and home when an id is missing or not a UUID', async () => {
  env.APP_URL = 'https://app.test//';
  const bad = `${ID.debt}/../x?token=1`;
  queue = [
    row(1, { event_id: ID.event, obligation_id: ID.debt }),
    row(2, { event_id: ID.event, obligation_id: bad }),
    row(3, { type: 'rsvp_reminder', event_id: null }),
    row(4, { type: 'collect_paid', event_id: ID.event, collection_id: 'nope' }),
    row(5, { type: 'payment_disputed', event_id: 'nope' }),
    row(6), // a database without the new columns
    row(7, { type: 'payment_claimed' }),
  ];
  await run();
  assert.deepEqual(mails.map((m) => m.text.match(/Open wya: (\S+)/)[1]),
    [`https://app.test/pay/${ID.debt}`, ...Array(6).fill('https://app.test')]);
});

test('send-emails: a report goes to the team\'s own inbox with ids and labels only, and serious ones are marked', async () => {
  const report = (n, extra) => row(n, {
    type: 'report', to_email: null, event_title: 'Picnic', actor_name: 'Sam', report_id: ID.debt, report_kind: 'message',
    // what the queue never hands out; the email must not carry it even if it did
    content: 'the reported words', note: 'the reporter note', image_path: 'chat/picture.jpg', ...extra,
  });
  queue = [report(1, { report_type: 'hate', serious: true, about_host: true }), report(2, { report_kind: 'person', report_type: 'spam', serious: false, about_host: false })];
  assert.deepEqual(await run(), { status: 200, body: { sent: 2, failed: 0 } });
  assert.deepEqual(mails.map((m) => [m.to.address, m.subject]),
    [['sender@wya.test', 'SERIOUS: wya report: Hate or threats'], ['sender@wya.test', 'wya report: Spam']]);
  assert.match(mails[0].text, /Kind: message\nType: Hate or threats\nSerious: yes\n/);
  assert.match(mails[0].text, /The host is the one reported: yes\. Don't pass this to the host\./);
  assert.match(mails[1].text, /Serious: no\nThe host is the one reported: no\n/);
  assert.ok(mails[0].text.includes(`Report id: ${ID.debt}\nFrom: https://app.test\n`));
  assert.ok(mails[0].text.includes(`select * from public.reports where id = '${ID.debt}';`));
  for (const m of mails) assert.doesNotMatch(m.subject + m.text, /reported words|reporter note|picture|Picnic|Sam|@/);
  assert.deepEqual(marks(), [{ p_id: 'id-1' }, { p_id: 'id-2' }]);
});
