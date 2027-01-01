// The auth provider (docs/flows/auth.md): AUTH-E34 and sign-out.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { LAST_EMAIL_KEY } from '@/components/auth/useEmailCode';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

const mockGetSession = jest.fn();
const mockSignOut = jest.fn(async () => ({}));
const mockUnsubscribe = jest.fn();
const mockProfileRow = jest.fn();
jest.mock('@/lib/supabase', () => ({
  onBlocked: () => () => {},
  supabase: {
    auth: {
      getSession: () => mockGetSession(),
      signOut: () => mockSignOut(),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: mockUnsubscribe } } }),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => mockProfileRow() }) }) }),
    rpc: async () => ({ data: '0400 000 000' }),
  },
}));

function Probe() {
  const { loading, user, profile, signOut } = useAuth();
  return (
    <>
      <Text>{`loading:${loading}`}</Text>
      <Text>{`user:${user?.email ?? 'none'}`}</Text>
      <Text>{`profile:${profile?.full_name ?? 'none'}`}</Text>
      <Text onPress={signOut}>out</Text>
    </>
  );
}

beforeEach(() => { [mockGetSession, mockSignOut, mockProfileRow, mockUnsubscribe].forEach((m) => m.mockClear()); });

test('a stored session loads the user and their profile (with the phone from get_my_phone)', async () => {
  mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'u1', email: 'gary@wya.test' } } } });
  mockProfileRow.mockResolvedValue({ data: { id: 'u1', full_name: 'Gary Guest' } });
  render(<AuthProvider><Probe /></AuthProvider>);
  expect(await screen.findByText('user:gary@wya.test')).toBeTruthy();
  expect(await screen.findByText('profile:Gary Guest')).toBeTruthy();
  expect(screen.getByText('loading:false')).toBeTruthy();
});

test('no stored session: not loading, no user', async () => {
  mockGetSession.mockResolvedValue({ data: { session: null } });
  render(<AuthProvider><Probe /></AuthProvider>);
  expect(await screen.findByText('loading:false')).toBeTruthy();
  expect(screen.getByText('user:none')).toBeTruthy();
});

test('AUTH-E34: when the profile read fails the user stays signed in with no profile', async () => {
  mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'u1', email: 'gary@wya.test' } } } });
  mockProfileRow.mockResolvedValue({ data: null, error: { message: 'boom' } });
  render(<AuthProvider><Probe /></AuthProvider>);
  expect(await screen.findByText('user:gary@wya.test')).toBeTruthy();
  await waitFor(() => expect(mockProfileRow).toHaveBeenCalled());
  expect(screen.getByText('profile:none')).toBeTruthy();
});

test('signOut calls Auth, and unmounting unsubscribes', async () => {
  mockGetSession.mockResolvedValue({ data: { session: null } });
  const { unmount } = render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText('loading:false');
  await act(async () => { screen.getByText('out').props.onPress(); });
  expect(mockSignOut).toHaveBeenCalled();
  unmount();
  expect(mockUnsubscribe).toHaveBeenCalled();
});

test('AUTH-H10: signing out on the web forgets the last email, so a shared browser does not show it', async () => {
  mockGetSession.mockResolvedValue({ data: { session: null } });
  await AsyncStorage.setItem(LAST_EMAIL_KEY, 'gary@wya.test');
  const os = jest.replaceProperty(Platform, 'OS', 'web');
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText('loading:false');
  await act(async () => { screen.getByText('out').props.onPress(); });
  expect(await AsyncStorage.getItem(LAST_EMAIL_KEY)).toBeNull();
  os.restore();
});

test('AUTH-H10: signing out on a phone keeps the last email for next time', async () => {
  mockGetSession.mockResolvedValue({ data: { session: null } });
  await AsyncStorage.setItem(LAST_EMAIL_KEY, 'gary@wya.test');
  const os = jest.replaceProperty(Platform, 'OS', 'ios');
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText('loading:false');
  await act(async () => { screen.getByText('out').props.onPress(); });
  expect(await AsyncStorage.getItem(LAST_EMAIL_KEY)).toBe('gary@wya.test');
  os.restore();
});
