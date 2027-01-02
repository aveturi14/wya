import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { useRouter } from 'expo-router';
import { Modal, View } from 'react-native';

/** R6d (#564): the whole app, for someone the wya team has blocked. A Modal, so nothing behind it can be used. */
export default function BlockedScreen() {
  const { blocked, signOut } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  if (!blocked) return null;

  const leave = async () => {
    await signOut();
    router.replace('/(auth)/welcome');
  };

  return (
    // No way to close it but Sign out
    <Modal visible onRequestClose={() => {}}>
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: theme.colors.background }}>
        <EmptyState
          icon="lock-closed-outline"
          title="Your wya account is blocked"
          body="The wya team blocked this account. If you think that's a mistake, email wya.devteam@gmail.com."
          action={<Button title="Sign out" variant="soft" onPress={leave} />}
        />
      </View>
    </Modal>
  );
}
