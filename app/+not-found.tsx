import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Screen from '@/components/ui/Screen';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useRouter } from 'expo-router';

// Old or mistyped links (the removed wallet, say), instead of the router's list of every screen
export default function NotFound() {
  const router = useRouter();
  usePageTitle('Page not found');
  return (
    <Screen style={{ justifyContent: 'center' }}>
      <EmptyState icon="eye-off-outline" title="Page not found" action={<Button title="Go home" onPress={() => router.replace('/')} />} />
    </Screen>
  );
}
