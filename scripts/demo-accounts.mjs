#!/usr/bin/env node
// Demo accounts and sample data for App Review (#150). Safe to re-run: it adds what's missing,
// moves the sample events back into the future and resets the reviewer's password.
//
//   WYA_SUPABASE_URL=... WYA_SUPABASE_ANON_KEY=... WYA_SUPABASE_SERVICE_KEY=... \
//   WYA_DEMO_PASSWORD=... node scripts/demo-accounts.mjs [--production]
//
// Anything but wya-dev or a local stack counts as production and needs --production.
// It doesn't read .env, so the target is always the one you typed. Keys and passwords are never printed.
// shortcut: it doesn't undo what a reviewer did (a paid or confirmed share stays); add a reset if a second review needs it.
import { randomUUID } from 'node:crypto';

const need = (name) => process.env[name] || fail(`Set ${name}.`);
function fail(message) {
  console.error(message);
  process.exit(1);
}

const url = need('WYA_SUPABASE_URL').replace(/\/$/, '');
const host = new URL(url).hostname;
const practice = ['localhost', '127.0.0.1', 'gvfcjxldokhodgnmmqar.supabase.co'].includes(host);
if (!practice && !process.argv.includes('--production')) {
  fail(`Refusing: ${host} isn't wya-dev or a local stack. Add --production if you mean it.`);
}
const anonKey = need('WYA_SUPABASE_ANON_KEY');
const serviceKey = need('WYA_SUPABASE_SERVICE_KEY');
const password = need('WYA_DEMO_PASSWORD');
if (password.length < 12) fail('WYA_DEMO_PASSWORD needs at least 12 characters.');

async function call(path, { method = 'GET', body, token, key = anonKey, prefer } = {}) {
  const res = await fetch(url + path, {
    method,
    headers: { apikey: key, authorization: `Bearer ${token ?? key}`, 'content-type': 'application/json', ...(prefer && { prefer }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) fail(`${method} ${path.split('?')[0]} failed (${res.status}): ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const admin = (path, options) => call(path, { ...options, key: serviceKey });
const rows = (query) => admin(`/rest/v1/${query}`);

// example.com is reserved (RFC 2606): no mail is delivered there and no PayID can be registered to it
const PEOPLE = {
  reviewer: { email: 'wya-review@example.com', name: 'Riley Demo', payid: 'riley-demo-payid@example.com' },
  host: { email: 'wya-review-host@example.com', name: 'Alex Sample', payid: 'alex-sample-payid@example.com' },
  guest: { email: 'wya-review-guest@example.com', name: 'Sam Sample' },
  // Nothing is attached to this one, so account deletion can be tried on it
  spare: { email: 'wya-review-spare@example.com', name: 'Casey Sample' },
};

async function allUsers() {
  const users = [];
  for (let page = 1; ; page++) {
    const batch = (await admin(`/auth/v1/admin/users?page=${page}&per_page=200`)).users;
    users.push(...batch);
    if (batch.length < 200) return users;
  }
}

async function account(existing, person, secret) {
  const found = existing.find((u) => u.email === person.email);
  // Only this script sets wya_demo, so someone else's account is never taken over
  if (found && !found.app_metadata?.wya_demo) fail(`${person.email} already exists and wasn't made by this script.`);
  const body = { password: secret, email_confirm: true, app_metadata: { wya_demo: true }, user_metadata: { full_name: person.name } };
  const user = found
    ? await admin(`/auth/v1/admin/users/${found.id}`, { method: 'PUT', body })
    : await admin('/auth/v1/admin/users', { method: 'POST', body: { ...body, email: person.email } });
  // Flagged before it touches any data
  await admin(`/rest/v1/profiles?id=eq.${user.id}`, { method: 'PATCH', body: { is_demo: true } });
  const session = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: person.email, password: secret } });
  const token = session.access_token;
  return {
    ...person,
    id: user.id,
    token,
    rpc: (fn, args) => call(`/rest/v1/rpc/${fn}`, { method: 'POST', body: args, token }),
  };
}

const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString();

async function event(owner, title, venue) {
  const [found] = await rows(`events?host_id=eq.${owner.id}&title=eq.${encodeURIComponent(title)}&select=id,date`);
  if (!found) {
    const id = randomUUID();
    await owner.rpc('create_event', { p_event: { id, title, date: inDays(30), venue_name: venue, address: '1 Example Street, Sampleton' } });
    return id;
  }
  if (found.date < inDays(14)) {
    await call(`/rest/v1/events?id=eq.${found.id}&select=id`, { method: 'PATCH', body: { date: inDays(30) }, token: owner.token });
  }
  return found.id;
}

// Joins the way a person does: the host's link, then "I'm in". An answer already given is left alone.
async function going(person, owner, eventId) {
  const [rsvp] = await rows(`rsvps?event_id=eq.${eventId}&user_id=eq.${person.id}&select=status`);
  if (rsvp) return;
  const code = await owner.rpc('get_invite_code', { p_event_id: eventId });
  await person.rpc('accept_invite', { p_code: code });
  await call(`/rest/v1/rsvps?event_id=eq.${eventId}&user_id=eq.${person.id}`, { method: 'PATCH', body: { status: 'yes' }, token: person.token });
}

async function collection(owner, eventId, title, cents) {
  const [live] = await rows(`collections?event_id=eq.${eventId}&status=in.(open,funded)&select=id,deadline`);
  if (live && live.deadline > inDays(7)) return live.id;
  if (live) await owner.rpc('cancel_collection', { p_id: live.id });
  return owner.rpc('create_collection', { p_event_id: eventId, p_title: title, p_per_person_cents: cents, p_min_people: 2, p_deadline: inDays(28) });
}

async function main() {
  const existing = await allUsers();
  const who = {};
  for (const [role, person] of Object.entries(PEOPLE)) {
    // The others get a throwaway password each run; the spare shares the reviewer's, to be signed in to
    who[role] = await account(existing, person, role === 'reviewer' || role === 'spare' ? password : `${randomUUID()}Aa1!`);
  }
  const { reviewer, host: alex, guest: sam } = who;
  for (const person of [reviewer, alex]) await person.rpc('set_payid', { p_value: person.payid });

  // Alex hosts: the reviewer is a guest, with a bill to claim from and a collection to pay into
  const dinner = await event(alex, 'Sample: rooftop dinner', 'The Sample Rooftop');
  await going(reviewer, alex, dinner);
  await going(sam, alex, dinner);
  if (!(await rows(`chat_messages?event_id=eq.${dinner}&user_id=eq.${alex.id}&kind=eq.text&select=id`)).length) {
    await call('/rest/v1/chat_messages', { method: 'POST', token: alex.token, body: { event_id: dinner, user_id: alex.id, content: 'Welcome! The bill is in the Bills tab.' } });
  }
  const [bill] = await rows(`receipts?event_id=eq.${dinner}&payer_id=eq.${alex.id}&select=id,status`);
  if (!bill || bill.status === 'draft') {
    const id = await alex.rpc('create_bill', {
      p_event_id: dinner,
      p_items: [{ name: 'Sample pizza', amount_cents: 4800 }, { name: 'Sample lemonade', quantity: 3, amount_cents: 1800 }],
      p_total_cents: 6600,
      p_description: 'Sample dinner bill',
    });
    await alex.rpc('send_receipt', { p_receipt_id: id });
  }
  await collection(alex, dinner, 'Sample: birthday cake', 1000);

  // The reviewer hosts: Sam says they've paid, so there is a payment to confirm
  const picnic = await event(reviewer, 'Sample: park picnic', 'Sample Park');
  await going(sam, reviewer, picnic);
  const food = await collection(reviewer, picnic, 'Sample: picnic food', 1500);
  const [share] = await rows(`obligations?collection_id=eq.${food}&guest_id=eq.${sam.id}&select=id,status`);
  const shareId = share?.id ?? (await sam.rpc('join_collection', { p_id: food }));
  if (!share || share.status === 'owed') await sam.rpc('claim_paid', { p_obligation_id: shareId });

  console.log(`Demo accounts and sample data are ready on ${host}. Reviewer: ${reviewer.email}. For deletion: ${who.spare.email}.`);
}

main().catch((error) => fail(error.message));
