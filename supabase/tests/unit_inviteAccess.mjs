import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canInvitePeople } from '../../src/lib/inviteAccess.ts';

for (const isHost of [false, true]) {
  for (const allowGuestInvites of [false, true]) {
    for (const status of ['invited', 'yes', 'maybe', 'no', 'requested', null, undefined]) {
      test(`INV-E15 sharing: host=${isHost}, enabled=${allowGuestInvites}, status=${status}`, () => {
        assert.equal(canInvitePeople({ isHost, allowGuestInvites, status }), isHost || (allowGuestInvites && ['invited', 'yes', 'maybe'].includes(status)));
      });
    }
  }
}
