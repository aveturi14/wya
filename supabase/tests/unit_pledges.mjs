import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMoney, isAwaiting, canCheckIn, canMarkAttendance } from '../../lib/pledges.ts';

for (const [cents, expected] of [[0, '$0'], [1, '$0.01'], [29, '$0.29'], [100, '$1'], [101, '$1.01'], [19999, '$199.99'], [20000, '$200'], [1000000, '$10000'], [-1, '$-0.01'], [-100, '$-1']]) {
  test(`money formatting (no flow ID: shared helper) ${cents} cents`, () => assert.equal(formatMoney(cents), expected));
}

test('PAY-H3 only unconfirmed PayID reports are awaiting receipt', () => {
  for (const status of ['owed', 'excuse_pending', 'disputed', 'paid', 'waived']) {
    assert.equal(isAwaiting({ status, confirmed_at: null, paid_via: 'payid' }), status === 'paid');
    assert.equal(isAwaiting({ status, confirmed_at: '2026-12-11T00:00:00Z', paid_via: 'payid' }), false);
    assert.equal(isAwaiting({ status, confirmed_at: null, paid_via: 'wallet' }), false);
  }
  assert.equal(isAwaiting({ status: 'paid', paid_via: null }), true);
});

test('EVT-H3 / EVT-E8 check-in opens exactly two hours before and closes at the given end', () => {
  const event = { date: '2026-12-11T12:00:00Z', end_date: '2026-12-11T15:00:00Z' };
  for (const [iso, expected] of [['2026-12-11T09:59:59.999Z', false], ['2026-12-11T10:00:00Z', true], ['2026-12-11T15:00:00Z', true], ['2026-12-11T15:00:00.001Z', false]]) assert.equal(canCheckIn(event, new Date(iso)), expected);
  assert.equal(canCheckIn({ ...event, end_date: null }, new Date('2026-12-11T18:00:00Z')), true);
  assert.equal(canCheckIn({ ...event, end_date: null }, new Date('2026-12-11T18:00:00.001Z')), false);
  assert.equal(canCheckIn({ date: 'invalid', end_date: null }), false);
});

test('EVT-H13 / EVT-E30 attendance is available from the start through seven days inclusive', (t) => {
  const start = Date.parse('2026-12-11T12:00:00Z'); const week = 7 * 86400000;
  for (const [offset, expected] of [[-1, false], [0, true], [week, true], [week + 1, false]]) {
    t.mock.method(Date, 'now', () => start + offset);
    assert.equal(canMarkAttendance({ date: new Date(start).toISOString() }), expected);
  }
  assert.equal(canMarkAttendance({ date: 'invalid' }), false);
});
