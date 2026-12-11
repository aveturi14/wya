// The You tab (docs/flows/account.md): ACC-H6, ACC-H7, ACC-H9, ACC-E2, ACC-E22, ACC-E23, ACC-E27, ACC-E28.
import './env';
import AccountScreen from '@/app/(tabs)/account';
import { ThemeProvider } from '@/hooks/useTheme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockUpdateEq = jest.fn();
const mockUpdate = jest.fn((_: unknown) => ({ eq: (...a: unknown[]) => mockUpdateEq(...a) }));
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: () => ({ update: (v: unknown) => mockUpdate(v) }) },
}));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
const mockSignOut = jest.fn();
const mockRefresh = jest.fn(async () => {});
let mockProfile: object | null = { full_name: 'Gary Guest', phone: '0400 000 000', avatar_url: null };
jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'gary@wya.test' }, profile: mockProfile, signOut: mockSignOut, refreshProfile: mockRefresh }),
}));
let mockDues: unknown[] | null = [];
jest.mock('@/lib/dues', () => ({ ...jest.requireActual('@/lib/dues'), useDues: () => ({ dues: mockDues }) }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: jest.fn(),
}));
jest.mock('@/components/ui/TabScreen', () => ({ __esModule: true, default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock('@/components/ChangeEmail', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/DeleteAccount', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/pledges/GetPaidCard', () => ({ __esModule: true, default: () => null, useMyPayid: () => ({ payid: null, reload: jest.fn() }) }));
jest.mock('@/components/pledges/Reliability', () => ({
  OwesFlag: () => null,
  useReliability: () => ({ attended: 3, counted: 4, open_debts: 0 }),
}));
// Sheet's drag-to-close uses gesture handler, which has no native module here
jest.mock('react-native-gesture-handler', () => {
  const chain: Record<string, unknown> = new Proxy({}, { get: () => () => chain });
  return { Gesture: { Pan: () => chain }, GestureDetector: ({ children }: { children: React.ReactNode }) => children, GestureHandlerRootView: ({ children }: { children: React.ReactNode }) => children };
});
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/lib/upload', () => ({ uploadImage: jest.fn() }));

const renderScreen = () => render(<ThemeProvider><AccountScreen /></ThemeProvider>);

beforeEach(() => {
  [mockRpc, mockUpdateEq, mockUpdate, mockShowAlert, mockConfirm, mockSignOut, mockRefresh, mockPush].forEach((m) => m.mockClear());
  mockRpc.mockResolvedValue({ data: [{ hosted: 2 }], error: null });
  mockUpdateEq.mockResolvedValue({ error: null });
  mockProfile = { full_name: 'Gary Guest', phone: '0400 000 000', avatar_url: null };
  mockDues = [];
});

test('shows the name, email, record and hosted count', async () => {
  renderScreen();
  expect(screen.getByText('Gary Guest')).toBeTruthy();
  expect(screen.getByText('gary@wya.test')).toBeTruthy();
  expect(screen.getByText('3 of 4')).toBeTruthy();
  expect(await screen.findByText('2')).toBeTruthy();
});

test('a profile without a name asks to set one', () => {
  mockProfile = null;
  renderScreen();
  expect(screen.getByText('Set your name')).toBeTruthy();
});

test('ACC-E28: when get_host_record fails, Hosted shows 0', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
  renderScreen();
  expect(await screen.findByText('0')).toBeTruthy();
});

test('ACC-H6: picking Dark is kept on this device', async () => {
  renderScreen();
  await act(async () => { fireEvent.press(screen.getByText('Dark')); });
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(expect.any(String), 'dark');
});

test('ACC-H9: the dues row sums what you owe and are owed, and opens /dues', () => {
  mockDues = [
    { key: 'a', direction: 'owe', state: 'owed', amount_cents: 2500 },
    { key: 'b', direction: 'owed', state: 'owed', amount_cents: 1000 },
  ];
  renderScreen();
  expect(screen.getByText(/You owe \$25\.00 · owed \$10\.00/)).toBeTruthy();
  fireEvent.press(screen.getByText('Your dues'));
  expect(mockPush).toHaveBeenCalledWith('/dues');
});

// get_my_dues failing leaves useDues with an empty list, which reads as settled
test('ACC-E27: with no dues (or a failed read) the row says all square', () => {
  renderScreen();
  expect(screen.getByText("You're all square with everyone")).toBeTruthy();
});

test('ACC-H7: Sign out asks first, and does nothing if you say no', async () => {
  mockConfirm.mockResolvedValue(false);
  renderScreen();
  fireEvent.press(screen.getByText('Sign out'));
  await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
  expect(mockSignOut).not.toHaveBeenCalled();
  mockConfirm.mockResolvedValue(true);
  fireEvent.press(screen.getByText('Sign out'));
  await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
});

const openProfile = () => { renderScreen(); fireEvent.press(screen.getByText('Profile')); };

test('Profile opens with the current name, and Save writes name and phone', async () => {
  openProfile();
  fireEvent.changeText(screen.getByDisplayValue('Gary Guest'), 'Gary G');
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ full_name: 'Gary G', phone: '0400 000 000' }));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
});

test('ACC-E22: Save with the name emptied is allowed and saves it blank', async () => {
  openProfile();
  fireEvent.changeText(screen.getByDisplayValue('Gary Guest'), '');
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ full_name: '', phone: '0400 000 000' }));
});

test('ACC-E2: a failed profile save shows a message and does not refresh', async () => {
  mockUpdateEq.mockResolvedValue({ error: { message: 'permission denied' } });
  openProfile();
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Error', 'permission denied'));
  expect(mockRefresh).not.toHaveBeenCalled();
});

// BUG #263: the profile save shows error.message, not friendlyError
test.failing('ACC-E23: offline, the profile save alert says the connection failed (bug #263)', async () => {
  mockUpdateEq.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'TypeError' } });
  openProfile();
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
  expect(String(mockShowAlert.mock.calls[0][1])).toMatch(/Can't reach wya right now/);
});
