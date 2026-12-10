// npm test — the app's parsers and money helpers (#30)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBillText } from '../../lib/billText.ts';
import { parseCommand } from '../../lib/commands.ts';
import { cutoffFor, formatMoney, isAwaiting } from '../../lib/pledges.ts';

test('bill text: items, quantities and a percentage surcharge', () => {
  const bill = parseBillText("Dinner: pizza 24, 2 beers 26, service 10%");
  assert.equal(bill.description, 'Dinner');
  assert.deepEqual(bill.lines.map((l) => [l.quantity, l.amount_cents, l.kind]), [[1, 2400, 'item'], [2, 2600, 'item'], [1, 500, 'adjustment']]);
  assert.deepEqual(bill.skipped, []);
});

test('bill text: empty, and a part with no amount', () => {
  assert.deepEqual(parseBillText('').lines, []);
  assert.deepEqual(parseBillText('pizza').skipped, ['pizza']);
});

test('commands: split, poll, and not a command', () => {
  assert.deepEqual(parseCommand('/split $45.50 taxi', false), { name: 'split', totalCents: 4550, description: 'taxi' });
  assert.deepEqual(parseCommand('/poll Where? Thai / Pizza', false), { name: 'poll', question: 'Where?', options: ['Thai', 'Pizza'] });
  assert.equal(parseCommand('hello', false), null);
});

test('commands: empty and bad input', () => {
  assert.equal(parseCommand('', false), null);
  assert.equal(parseCommand('/split lots', false).name, 'error');
  assert.equal(parseCommand('/poll Thai', false).name, 'error');
  assert.equal(parseCommand('/remind', false).name, 'unknown'); // host only
});

test('money and cutoff', () => {
  assert.equal(formatMoney(500), '$5');
  assert.equal(formatMoney(550), '$5.50');
  assert.equal(formatMoney(0), '$0');
  assert.equal(cutoffFor({ date: '2026-12-08T12:00:00Z', cutoff_hours: 24 }).toISOString(), '2026-12-07T12:00:00.000Z');
  assert.ok(Number.isNaN(cutoffFor({ date: 'nonsense', cutoff_hours: 24 }).getTime()));
  assert.equal(isAwaiting({ status: 'paid', confirmed_at: null, paid_via: 'payid' }), true);
  assert.equal(isAwaiting({ status: 'owed', confirmed_at: null, paid_via: null }), false);
});

// INV-E15: the row follows the same invited/Going/Maybe rule as can_invite.
test('invite sharing includes unanswered guests only when the host permits it', async () => {
  const { canInvitePeople } = await import('../../lib/inviteAccess.ts');
  for (const status of ['invited', 'yes', 'maybe']) {
    assert.equal(canInvitePeople({ isHost: false, allowGuestInvites: true, status }), true);
    assert.equal(canInvitePeople({ isHost: false, allowGuestInvites: false, status }), false);
  }
  for (const status of ['no', 'requested', null, undefined]) {
    assert.equal(canInvitePeople({ isHost: false, allowGuestInvites: true, status }), false);
  }
  assert.equal(canInvitePeople({ isHost: true, allowGuestInvites: false, status: null }), true);
});
