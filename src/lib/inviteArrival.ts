// The invite and event screens share this single handoff. Reloading the app drops it.
let pending: { eventId: string; userId: string } | undefined;

export function markInviteArrival(eventId: string, userId: string) {
  pending = { eventId, userId };
}

export function takeInviteArrival(eventId: string, userId: string) {
  const matched = pending?.eventId === eventId && pending.userId === userId;
  pending = undefined;
  return matched;
}
