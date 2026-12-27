import assert from 'node:assert/strict';
import test from 'node:test';
import { markInviteArrival, takeInviteArrival } from '../../src/lib/inviteArrival.ts';

test('INV-H2 an invite celebration belongs to the guest and is consumed once', () => {
  markInviteArrival('event', 'guest');
  assert.equal(takeInviteArrival('event', 'guest'), true);
  assert.equal(takeInviteArrival('event', 'guest'), false);
  markInviteArrival('event', 'guest');
  assert.equal(takeInviteArrival('event', 'other guest'), false);
  assert.equal(takeInviteArrival('event', 'guest'), false);
});
