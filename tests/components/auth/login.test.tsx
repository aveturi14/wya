// Sign in (S1, J11; docs/flows/auth.md): code first (AUTH-H4, AUTH-H9, AUTH-H10, AUTH-E39), password as the option (AUTH-H3, AUTH-E9, AUTH-E10, AUTH-E27).
import LoginScreen from '@/app/(auth)/login';
import { LAST_EMAIL_KEY } from '@/components/auth/useEmailCode';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockSignIn = jest.fn();
const mockInvoke = jest.fn();
const mockVerify = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { signInWithPassword: (...a: unknown[]) => mockSignIn(...a), verifyOtp: (...a: unknown[]) => mockVerify(...a) },
    functions: { invoke: (...a: unknown[]) => mockInvoke(...a) },
  },
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: jest.fn(),
}));

beforeEach(async () => {
  [mockSignIn, mockInvoke, mockVerify, mockPush].forEach((m) => m.mockReset());
  await AsyncStorage.clear();
});

const email = (v: string) => fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), v);
// The steps crossfade (M20), so wait for the password step to be drawn
const toPassword = async () => {
  fireEvent.press(screen.getByText('Set a password? Use it instead'));
  await screen.findByPlaceholderText('Your password');
};

test('S1: Welcome back, the email box and one button; new people use the same one', () => {
  render(<LoginScreen />);
  expect(screen.getByText("We'll email you a code. No password needed.")).toBeTruthy();
  expect(screen.getByText('Email me a code')).toBeTruthy();
  expect(screen.getByText("New here? Same button: we'll make your account.")).toBeTruthy();
  expect(screen.queryByPlaceholderText('Your password')).toBeNull();
});

test('AUTH-H10: the last email used on this device is filled in', async () => {
  await AsyncStorage.setItem(LAST_EMAIL_KEY, 'gary@wya.test');
  render(<LoginScreen />);
  expect(await screen.findByDisplayValue('gary@wya.test')).toBeTruthy();
  expect(screen.getByText('Last used on this device')).toBeTruthy();
});

test('AUTH-H4/H9: Email me a code sends the email alone, then the code signs in', async () => {
  mockInvoke.mockResolvedValue({ data: { sent: true }, error: null });
  mockVerify.mockResolvedValue({ error: null });
  render(<LoginScreen />);
  email(' Gary@WYA.test ');
  fireEvent.press(screen.getByText('Email me a code'));
  expect(await screen.findByText('We sent a code to gary@wya.test. It can take a minute.')).toBeTruthy();
  expect(mockInvoke).toHaveBeenCalledWith('send-code', { body: { email: 'gary@wya.test', name: '' } });
  // Kept for next time, on this device only
  expect(await AsyncStorage.getItem(LAST_EMAIL_KEY)).toBe('gary@wya.test');
  fireEvent.changeText(screen.getByPlaceholderText('12345678'), '12345678');
  fireEvent.press(screen.getByText('Continue'));
  await waitFor(() => expect(mockVerify).toHaveBeenCalledWith({ email: 'gary@wya.test', token: '12345678', type: 'email' }));
});

test('AUTH-E39: a blank email asks for one and sends nothing', () => {
  render(<LoginScreen />);
  fireEvent.press(screen.getByText('Email me a code'));
  expect(screen.getByText('Enter your email')).toBeTruthy();
  expect(mockInvoke).not.toHaveBeenCalled();
});

test('M20: Change email goes back with the address still editable', async () => {
  mockInvoke.mockResolvedValue({ data: { sent: true }, error: null });
  render(<LoginScreen />);
  email('gary@wya.test');
  fireEvent.press(screen.getByText('Email me a code'));
  fireEvent.press(await screen.findByText('Change email'));
  // Both ways: the code step is still there while it fades out, then the address is back
  expect(screen.queryByText('Email me a code')).toBeNull();
  expect(await screen.findByText('Email me a code')).toBeTruthy();
  expect(screen.getByDisplayValue('gary@wya.test')).toBeTruthy();
});

test('AUTH-E9: password sign-in with a field empty asks for both and sends nothing', async () => {
  render(<LoginScreen />);
  await toPassword();
  email('gary@wya.test');
  fireEvent.press(screen.getByText('Sign in'));
  expect(screen.getByText('Enter your email and password')).toBeTruthy();
  expect(mockSignIn).not.toHaveBeenCalled();
});

test('AUTH-H3: Use it instead signs in with the typed email and password', async () => {
  mockSignIn.mockResolvedValue({ error: null });
  render(<LoginScreen />);
  await toPassword();
  email('gary@wya.test');
  fireEvent.changeText(screen.getByPlaceholderText('Your password'), 'correct-horse');
  fireEvent.press(screen.getByText('Sign in'));
  await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith({ email: 'gary@wya.test', password: 'correct-horse' }));
});

test("AUTH-E10: a wrong password shows Auth's message", async () => {
  mockSignIn.mockResolvedValue({ error: { message: 'Invalid login credentials', status: 400 } });
  render(<LoginScreen />);
  await toPassword();
  email('gary@wya.test');
  fireEvent.changeText(screen.getByPlaceholderText('Your password'), 'wrong-pass');
  fireEvent.press(screen.getByText('Sign in'));
  expect(await screen.findByText('Invalid login credentials')).toBeTruthy();
});

test('AUTH-E27: offline shows the friendly connection message (bug #263)', async () => {
  mockSignIn.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
  render(<LoginScreen />);
  await toPassword();
  email('gary@wya.test');
  fireEvent.changeText(screen.getByPlaceholderText('Your password'), 'correct-horse');
  fireEvent.press(screen.getByText('Sign in'));
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
});

test('Forgot password? carries the typed email over; Email me a code instead goes back', async () => {
  render(<LoginScreen />);
  await toPassword();
  email('gary@wya.test');
  fireEvent.press(screen.getByText('Forgot password?'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/forgot', params: { email: 'gary@wya.test' } });
  fireEvent.press(screen.getByText('Email me a code instead'));
  expect(await screen.findByText('Email me a code')).toBeTruthy();
});
