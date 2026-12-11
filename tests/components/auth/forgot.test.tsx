// Forgot password (docs/flows/auth.md): AUTH-H5 (first half), AUTH-E11, AUTH-E12, AUTH-E27.
import './env';
import ForgotScreen from '@/app/(auth)/forgot';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockReset = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { auth: { resetPasswordForEmail: (...a: unknown[]) => mockReset(...a) } } }));
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: jest.fn(),
}));

// Invite and reset links are built from this (lib/links.ts); .env isn't read in tests
process.env.EXPO_PUBLIC_WEB_URL = 'https://wya.test';

beforeEach(() => { mockReset.mockReset(); mockParams = {}; });

test('the email typed on Sign in is filled in', () => {
  mockParams = { email: 'gary@wya.test' };
  render(<ForgotScreen />);
  expect(screen.getByDisplayValue('gary@wya.test')).toBeTruthy();
  expect(screen.getByText("We'll email you a link to pick a new one.")).toBeTruthy();
});

test('AUTH-E11: an address without @ is refused before any request', () => {
  render(<ForgotScreen />);
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'gary');
  fireEvent.press(screen.getByText('Send reset link'));
  expect(screen.getByText('Enter the email you signed up with')).toBeTruthy();
  expect(mockReset).not.toHaveBeenCalled();
});

test('AUTH-H5: sends a link to the web reset page and says so without confirming the account exists', async () => {
  mockReset.mockResolvedValue({ error: null });
  render(<ForgotScreen />);
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), ' gary@wya.test ');
  fireEvent.press(screen.getByText('Send reset link'));
  expect(await screen.findByText('If gary@wya.test has a wya account, a reset link is on its way. It works once, for an hour.')).toBeTruthy();
  expect(mockReset.mock.calls[0][0]).toBe('gary@wya.test');
  expect(mockReset.mock.calls[0][1]).toEqual({ redirectTo: 'https://wya.test/reset-password' });
  expect(screen.getByText('Send it again')).toBeTruthy();
});

test("AUTH-E12: a refusal (rate limit) shows Auth's message and no notice", async () => {
  mockReset.mockResolvedValue({ error: { message: 'For security purposes, you can only request this after 42 seconds.', status: 429 } });
  render(<ForgotScreen />);
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'gary@wya.test');
  fireEvent.press(screen.getByText('Send reset link'));
  expect(await screen.findByText('For security purposes, you can only request this after 42 seconds.')).toBeTruthy();
  expect(screen.queryByText(/reset link is on its way/)).toBeNull();
  await waitFor(() => expect(screen.getByText('Send reset link')).toBeTruthy());
});

// BUG #263: error.message is shown as is
test.failing('AUTH-E27: Send reset link offline shows the friendly connection message (bug #263)', async () => {
  mockReset.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
  render(<ForgotScreen />);
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'gary@wya.test');
  fireEvent.press(screen.getByText('Send reset link'));
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
});
