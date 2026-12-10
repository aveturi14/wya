import type { RsvpStatus } from './types';

export function canInvitePeople({ isHost, allowGuestInvites, status }: { isHost: boolean; allowGuestInvites: boolean; status: RsvpStatus | undefined }) {
  return isHost || (allowGuestInvites && (status === 'invited' || status === 'yes' || status === 'maybe'));
}
