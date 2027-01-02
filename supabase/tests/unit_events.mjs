import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const calls = [];
let response = { data: [] };
let contacts = { data: [] };
globalThis.wyaEventClient = { rpc: async (...args) => { calls.push(args); return args[0] === 'get_event_contacts' ? contacts : response; } };
const hooks = registerHooks({ resolve(specifier, context, next) {
  const source = specifier === '@/lib/supabase' ? 'export const supabase = globalThis.wyaEventClient' : specifier === '@/lib/types' ? 'export const Event = undefined, RsvpStatus = undefined' : null;
  return source ? { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true } : next(specifier, context);
} });
const { askedFrom, EVENT_COLUMNS, isAnswerFixed, isEventOver, isNewDate, movedTo, newDateAnswers, withAddresses } = await import('../../src/lib/events.ts');
hooks.deregister();

test('EVT-H1 public event projection never includes address or a wildcard', () => {
  const columns = EVENT_COLUMNS.split(',').map((c) => c.trim());
  assert.ok(columns.includes('id')); assert.ok(columns.includes('host_id'));
  assert.ok(!columns.includes('address')); assert.ok(!columns.includes('*'));
  assert.ok(!columns.includes('contact_numbers')); // ROLE-D11
  assert.ok(!columns.includes('latitude')); assert.ok(!columns.includes('longitude')); // ROLE-D10
  assert.equal(new Set(columns).size, columns.length);
});

test('EVT-H1 withAddresses joins by event id, preserves fields and leaves hidden addresses null', async () => {
  calls.length = 0;
  response = { data: [{ event_id: 'b', address: 'Synthetic hall' }] };
  contacts = { data: [{ event_id: 'b', contact_numbers: ['0400 000 000'] }] };
  const rows = [{ id: 'a', title: 'Picnic' }, { id: 'b', title: 'Dinner' }];
  assert.deepEqual(await withAddresses(rows), [{ ...rows[0], address: null, contact_numbers: null }, { ...rows[1], address: 'Synthetic hall', contact_numbers: ['0400 000 000'] }]);
  assert.deepEqual(calls, [['get_event_addresses', { p_event_ids: ['a', 'b'] }], ['get_event_contacts', { p_event_ids: ['a', 'b'] }]]);
  assert.deepEqual(rows, [{ id: 'a', title: 'Picnic' }, { id: 'b', title: 'Dinner' }]);
});

test('EVT-H1 empty lists make no address request and failed reads hide every address', async () => {
  calls.length = 0; assert.deepEqual(await withAddresses([]), []); assert.deepEqual(calls, []);
  response = contacts = { data: null, error: { message: 'Failed to fetch' } };
  assert.deepEqual(await withAddresses([{ id: 'a', address: 'stale' }]), [{ id: 'a', address: null, contact_numbers: null }]);
});

test('EVT-E24 an event is over at its end, or 6 hours after the start, and never while its time is open', () => {
  const at = (iso) => Date.parse(iso);
  const event = { kind: 'fixed', date: '2026-12-11T10:00:00Z', end_date: null };
  assert.equal(isEventOver(event, at('2026-12-11T16:00:00Z')), false);
  assert.equal(isEventOver(event, at('2026-12-11T16:00:01Z')), true);
  const ends = { ...event, end_date: '2026-12-11T12:00:00Z' };
  assert.equal(isEventOver(ends, at('2026-12-11T12:00:00Z')), false);
  assert.equal(isEventOver(ends, at('2026-12-11T12:00:01Z')), true);
  assert.equal(isEventOver({ ...event, end_date: '2026-12-12T10:00:00Z' }, at('2026-12-11T20:00:00Z')), false);
  assert.equal(isEventOver({ ...event, kind: 'open' }, at('2027-12-11T10:00:00Z')), false);
});

test('EVT-E24 Going is fixed from the start, and every answer once the event is over', () => {
  const event = { kind: 'fixed', date: '2026-12-11T10:00:00Z', end_date: null };
  const fixed = (iso, e = event) => ['yes', 'maybe', 'no', 'invited', 'requested', null].filter((s) => isAnswerFixed(e, s, Date.parse(iso)));
  assert.deepEqual(fixed('2026-12-11T09:59:59Z'), []);
  assert.deepEqual(fixed('2026-12-11T10:00:00Z'), ['yes']);
  assert.deepEqual(fixed('2026-12-11T16:00:01Z'), ['yes', 'maybe', 'no']);
  assert.deepEqual(fixed('2027-12-11T10:00:00Z', { ...event, kind: 'open' }), []);
});

test('EVT-H15 a new date is another day, or a start an hour or more away', () => {
  const from = new Date('2027-02-12T23:30:00');
  for (const [to, asks] of [['2027-02-12T23:30:00', false], ['2027-02-12T22:31:00', false], ['2027-02-12T22:30:00', true],
    ['2027-02-13T00:00:00', true], ['2028-02-12T23:30:00', true]]) assert.equal(isNewDate(from, new Date(to)), asks, to);
});

test('EVT-H16 a new date asks people who said in or maybe, until they answer or it starts', () => {
  const now = Date.parse('2027-02-10T12:00:00');
  const event = { kind: 'fixed', date: '2027-02-20T19:00:00' };
  const was = '2027-02-12T19:00:00';
  const asks = (r, e = {}, at = now) => !!askedFrom({ ...event, ...e }, r, at);
  assert.deepEqual(['yes', 'maybe', 'no', 'invited', 'requested', undefined].filter((status) => asks({ status, answered_for: was })), ['yes', 'maybe']);
  assert.equal(asks({ status: 'yes', answered_for: null }), false, 'answered');
  assert.equal(asks({ status: 'yes' }), false, 'a database without the column');
  assert.equal(asks(null), false);
  assert.equal(asks({ status: 'yes', answered_for: was }, { date: '2027-02-12T19:30:00' }), false, 'a small change');
  assert.equal(asks({ status: 'yes', answered_for: was }, { kind: 'open' }), false);
  assert.equal(asks({ status: 'yes', answered_for: was }, {}, Date.parse('2027-02-20T19:00:00')), false, 'started');
});

test('EVT-H15 a move names the day, or the time if the day is the same', () => {
  const from = new Date('2027-02-12T19:00:00');
  assert.equal(movedTo(from, new Date('2027-02-20T19:00:00')), 'Sat 20 Feb');
  assert.equal(movedTo(from, new Date('2027-02-12T21:30:00')), '9:30 PM');
});

test('EVT-H17 the host sees who still has to answer the date it is on now', () => {
  const now = Date.parse('2027-02-10T12:00:00');
  const event = { kind: 'fixed', date: '2027-02-20T19:00:00' };
  const [first, second] = ['2027-02-12T19:00:00', '2027-02-15T19:00:00'];
  const row = (user_id, status, answered_for = null, reanswered_for = null) => ({ user_id, status, answered_for, reanswered_for });
  const rows = [
    row('a', 'yes', first), row('b', 'maybe', second, second), // b answered the second date, not this one
    row('c', 'yes', null, event.date), row('d', 'no', null, event.date), // both answered
    row('e', 'no', null, second), // left before this move, so never asked about it
    row('f', 'yes'), row('g', 'invited'), // joined since, or never answered
  ];
  assert.deepEqual(newDateAnswers(event, rows, now), { waiting: ['a', 'b'], answered: 2 });
  assert.deepEqual(newDateAnswers({ ...event, date: '2027-02-20T19:15:00' }, rows, now), { waiting: ['a', 'b'], answered: 2 }, 'a small change after');
  assert.deepEqual(newDateAnswers(event, rows, Date.parse(event.date)).waiting, [], 'started');
});
