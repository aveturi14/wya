import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMoney, isAwaiting } from '../../src/lib/pledges.ts';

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
