import { Place, Safety } from '@/hooks/useSafety';
import { confirmAction, showAlert } from '@/lib/alert';
import { friendlyError, isOffline } from '@/lib/errors';

type Who = { userId: string; name: string };

// R7d: a change that didn't go through says nothing changed
function failed(title: string, error: unknown) {
  showAlert(title, isOffline(error) ? 'You’re offline. Nothing changed. Try again when you’re back.' : friendlyError(error));
}

export async function hidePerson(safety: Safety, { userId, name }: Who, ask = true) {
  if (ask && !(await confirmAction(`Hide ${name}?`, `You won’t see ${name}’s messages or photos in any event. Everyone else still does. You can undo this in Hidden people, under You.`, 'Hide'))) return false;
  const error = await safety.hide(userId);
  if (error) failed(`Couldn't hide ${name}`, error);
  return !error;
}

export async function stopHiding(safety: Safety, { userId, name }: Who) {
  const error = await safety.unhide(userId);
  if (error) failed(`Couldn't stop hiding ${name}`, error);
  return !error;
}

const LOSES: Record<Place, (name: string) => string> = {
  chat: (name) => `${name} can’t read or write in this chat. What they already sent stays. They keep the rest of the event. You can let them back.`,
  photos: (name) => `${name} can’t see or add photos here. Photos they added stay, and you can still delete them. They keep the rest of the event. You can let them back.`,
};

export async function removeFrom(safety: Safety, { userId, name }: Who, place: Place) {
  if (!(await confirmAction(`Remove ${name} from ${place}?`, LOSES[place](name), 'Remove', true))) return false;
  const error = await safety.setBlock(userId, place, true);
  if (error) failed(`Couldn't remove ${name}`, error);
  return !error;
}

// Giving it back takes nothing away, so there's no question
export async function letBack(safety: Safety, { userId, name }: Who, place: Place) {
  const error = await safety.setBlock(userId, place, false);
  if (error) failed(`Couldn't let ${name} back`, error);
  return !error;
}
