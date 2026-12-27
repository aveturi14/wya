import { useAuth } from '@/hooks/useAuth';
import { Redirect } from 'expo-router';

/**
 * Old "Your dues" links (notifications, the event's bills, emailed or saved links) keep
 * working: dues now live on the Money tab (J1, #315). Signed-out visitors are sent to
 * sign in first by the root layout, which returns them here, then on to Money.
 */
export default function DuesRedirect() {
  const { session } = useAuth();
  if (!session) return null; // the root layout preserves this link through sign-in
  return <Redirect href="/(tabs)/money" />;
}
