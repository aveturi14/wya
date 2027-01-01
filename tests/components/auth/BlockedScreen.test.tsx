// R6d (#564): the screen for a blocked account, and what brings it up.
import BlockedScreen from '@/components/auth/BlockedScreen';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { TestTheme } from '@/tests/components/ui/theme';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

let mockBlock: () => void;
const mockSignOut = jest.fn(async () => { mockBlock(); }); // Auth answers the sign-out with user_banned too
jest.mock('@/lib/supabase', () => ({
  onBlocked: (listener: () => void) => { mockBlock = listener; return () => {}; },
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: () => mockSignOut(),
    },
  },
}));
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));

function Loading() {
  return useAuth().loading ? null : <Text>ready</Text>;
}

test('AUTH-E43: a blocked account sees the screen, and Sign out leaves it', async () => {
  render(<TestTheme name="light"><AuthProvider><BlockedScreen /><Loading /></AuthProvider></TestTheme>);
  await screen.findByText('ready');
  expect(screen.queryByText('Your wya account is blocked')).toBeNull();

  act(() => mockBlock());
  expect(screen.getByText('Your wya account is blocked')).toBeTruthy();
  expect(screen.getByText("The wya team blocked this account. If you think that's a mistake, email wya.devteam@gmail.com.")).toBeTruthy();

  await act(async () => { fireEvent.press(screen.getByText('Sign out')); });
  expect(mockSignOut).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('/(auth)/welcome');
  expect(screen.queryByText('Your wya account is blocked')).toBeNull();
});
