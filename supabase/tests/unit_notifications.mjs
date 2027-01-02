import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const hooks = registerHooks({ resolve(specifier, context, next) {
  if (specifier === '@/constants/theme') return { url: 'data:text/javascript,export const Theme = undefined', shortCircuit: true };
  if (specifier === '@/lib/pledges') return next(new URL('../../src/lib/pledges.ts', import.meta.url).href, context);
  return next(specifier, context);
} });
const { notificationHref, describe } = await import('../../src/lib/notifications.ts');
hooks.deregister();
const theme = { colors: { success: 'green', danger: 'red', warning: 'amber', highlight: 'pink', secondary: 'purple' } };
const note = (type, data = {}) => ({ type, event_id: 'event-test', data });

test('PAY-H10 notification destinations prefer collection, confirmation, pay, receipt, then event', () => {
  for (const [type, data, href] of [
    ['collect_paid', { collection_id: 'c' }, '/collect/c'],
    ['collect_refund_refused', { collection_id: 'c', obligation_id: 'o' }, '/collect/c'],
    ['payment_claimed', { kind: 'collect', collection_id: 'c' }, '/collect/c'],
    ['payment_claimed', { obligation_id: 'o' }, '/(tabs)/money'],
    ['split_owed', { obligation_id: 'o' }, '/pay/o'],
    ['payment_disputed', { obligation_id: 'o' }, '/pay/o'],
    ['payment_disputed', { obligation_id: 'o', kind: 'collect', collection_id: 'c' }, '/collect/c'],
    ['receipt_to_claim', { receipt_id: 'r' }, '/receipt/r'],
    ['receipt_ready', { receipt_id: 'r' }, '/receipt/r'],
    ['receipt_reopened', { receipt_id: 'r' }, '/receipt/r'],
    ['photos_added', {}, '/event/event-test?tab=photos'],
    ['joined', { collection_id: 'unrelated', receipt_id: 'unrelated' }, '/event/event-test'],
  ]) assert.equal(notificationHref(note(type, data)), href);
});

test('SYS-H9 photo messages handle one photo and multiple uploaders without leaking surnames', () => {
  assert.equal(describe(note('photos_added', { actor_name: 'Ava Guest', title: 'Dinner' }), theme).text, 'Ava added a photo to Dinner');
  assert.equal(describe(note('photos_added', { actor_name: 'Ava Guest', title: 'Dinner', count: 3, uploaders: ['a', 'b'] }), theme).text, 'Ava and 1 other added 3 photos to Dinner');
  assert.equal(describe(note('photos_added', { count: 2, uploaders: ['a', 'b', 'c'] }), theme).text, 'Someone and 2 others added 2 photos to an event');
});

test('SYS-H4 a new date gives the new and old one; older notes and other changes read as before', () => {
  const move = { actor_name: 'Hana Host', title: 'Rooftop dinner', changes: ['time'], date: '2027-02-20T19:00:00', old_date: '2027-02-12T19:00:00' };
  const moved = describe(note('event_updated', move), theme);
  assert.equal(moved.text, 'Hana moved Rooftop dinner to Sat 20 Feb, 7:00 PM');
  assert.equal(moved.was, 'It was Fri 12 Feb, 7:00 PM');
  assert.equal(describe(note('event_updated', { ...move, changes: ['time', 'place', 'name'] }), theme).text,
    'Hana moved Rooftop dinner to Sat 20 Feb, 7:00 PM and changed the place and name');
  const old = describe(note('event_updated', { actor_name: 'Hana Host', title: 'Rooftop dinner', changes: ['time'] }), theme);
  assert.equal(old.text, 'Hana changed the time of Rooftop dinner');
  assert.equal(old.was, undefined);
  for (const bad of [{ date: 'infinity' }, { old_date: 'infinity' }]) {
    assert.equal(describe(note('event_updated', { ...move, ...bad }), theme).text, 'Hana changed the time of Rooftop dinner', 'a date that cannot be read');
  }
});

test('SYS-H13 someone removed from chat or photos is told who and which', () => {
  assert.equal(describe(note('event_blocked', { actor_name: 'Hana Host', title: 'Rooftop dinner', place: 'chat' }), theme).text,
    'Hana turned off chat for you on Rooftop dinner');
  assert.match(describe(note('event_blocked', { place: 'photos' }), theme).text, /turned off photos for you/);
  assert.equal(notificationHref(note('event_blocked', { place: 'chat' })), '/event/event-test');
});

test('SYS-H10 / SYS-H12 receipt and money descriptions show exact amounts and fallback names', () => {
  assert.equal(describe(note('receipt_to_claim', { total_cents: 1001 }), theme).text, 'Someone shared the bill for an event ($10.01). Pick what you had');
  assert.equal(describe(note('split_owed', { actor_name: 'Ava Guest', amount_cents: 0, description: 'Dinner', title: 'Picnic' }), theme).text, 'You owe Ava $0 for Dinner at Picnic');
  assert.match(describe(note('receipt_ready'), theme).text, /Lock it so they can pay you/);
});

test('COL-H13 collection messages distinguish funding, refunds, expiry and waiting confirmations', () => {
  assert.match(describe(note('collect_funded', { short: true }), theme).text, /fewer people/);
  assert.match(describe(note('collect_funded'), theme).text, /Time to book/);
  assert.doesNotMatch(describe(note('collect_expired'), theme).text, /sorts it out/);
  assert.match(describe(note('collect_expired', { refunds_due: 1 }), theme).text, /sorts it out with the organiser$/);
  assert.match(describe(note('collect_cancelled'), theme).text, /Anyone who paid sorts it out with them$/);
  assert.equal(describe(note('collect_refund_requested', { actor_name: 'Gus Guest', amount_cents: 6000, collection_title: 'Lift passes' }), theme).text,
    'Gus asked for their $60 back for Lift passes');
  assert.equal(describe(note('collect_refund_refused', { actor_name: 'Hana Host', amount_cents: 6000, collection_title: 'Lift passes' }), theme).text,
    'Hana said no to refunding your $60 for Lift passes');
  assert.match(describe(note('collect_reminder', { slot: 'confirm', waiting: 1 }), theme).text, /1 payment is waiting/);
  assert.match(describe(note('collect_reminder', { slot: 'confirm', waiting: 2 }), theme).text, /2 payments are waiting/);
});
