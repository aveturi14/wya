// Create an account, then the emailed code when confirmation is on (docs/flows/auth.md).
import './env';
import RegisterScreen from '@/app/(auth)/register';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockSignUp = jest.fn();
const mockVerify = jest.fn();
const mockResend = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: {
    signUp: (...a: unknown[]) => mockSignUp(...a),
    verifyOtp: (...a: unknown[]) => mockVerify(...a),
    resend: (...a: unknown[]) => mockResend(...a),
  } },
}));
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: jest.fn(),
}));

beforeEach(() => {
  [mockSignUp, mockVerify, mockResend, mockPush].forEach((m) => m.mockReset());
  mockParams = {};
});
afterEach(() => jest.useRealTimers());

const fill = ({ name = 'Gary Guest', email = ' Gary@wya.test ', password = 'long-enough', phone = '' } = {}) => {
  fireEvent.changeText(screen.getByPlaceholderText('Alex Rivera'), name);
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), email);
  fireEvent.changeText(screen.getByPlaceholderText('Make one up'), password);
  if (phone) fireEvent.changeText(screen.getByPlaceholderText('+61 4…'), phone);
};

// Reaches the code step: sign-up returns no session because confirmation is on
const toCodeStep = async () => {
  mockSignUp.mockResolvedValue({ data: { session: null }, error: null });
  render(<RegisterScreen />);
  fill();
  fireEvent.press(screen.getByText('Create account'));
  await screen.findByText('Continue');
};

test('details step: the copy, fields and the way to sign in', () => {
  render(<RegisterScreen />);
  expect(screen.getByText('Takes a minute. Then you can RSVP, chat and host your own events.')).toBeTruthy();
  expect(screen.getByText('At least 8 characters')).toBeTruthy();
  expect(screen.getByText('Already have an account? Sign in')).toBeTruthy();
});

test('AUTH-H6: from an invite it says you go straight back, and Sign in keeps returnTo', () => {
  mockParams = { returnTo: '/invite/seedinvite' };
  render(<RegisterScreen />);
  expect(screen.getByText("Takes a minute. Then you're straight back to your invite.")).toBeTruthy();
  fireEvent.press(screen.getByText('Already have an account? Sign in'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/invite/seedinvite' } });
});

test.each([['name', { name: '' }], ['email', { email: '' }], ['password', { password: '' }]])(
  'AUTH-E2: an empty %s asks for every field and sends nothing', (_, change) => {
    render(<RegisterScreen />);
    fill(change);
    fireEvent.press(screen.getByText('Create account'));
    expect(screen.getByText('Fill in your name, email and a password')).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

test('AUTH-E3: a password under 8 characters is refused before any request', () => {
  render(<RegisterScreen />);
  fill({ password: 'short12' });
  fireEvent.press(screen.getByText('Create account'));
  expect(screen.getByText('Your password needs at least 8 characters')).toBeTruthy();
  expect(mockSignUp).not.toHaveBeenCalled();
});

test('AUTH-H1: sends name and phone as metadata; with a session it stays off the code step', async () => {
  mockSignUp.mockResolvedValue({ data: { session: { access_token: 't' } }, error: null });
  render(<RegisterScreen />);
  fill({ email: 'gary@wya.test', phone: '+61400000000' });
  fireEvent.press(screen.getByText('Create account'));
  await waitFor(() => expect(mockSignUp).toHaveBeenCalledWith({
    email: 'gary@wya.test', password: 'long-enough', options: { data: { full_name: 'Gary Guest', phone: '+61400000000' } },
  }));
  expect(screen.queryByText('Continue')).toBeNull();
});

test("AUTH-E4: an address already registered shows Auth's message", async () => {
  mockSignUp.mockResolvedValue({ data: { session: null }, error: { message: 'User already registered', status: 422 } });
  render(<RegisterScreen />);
  fill();
  fireEvent.press(screen.getByText('Create account'));
  expect(await screen.findByText('User already registered')).toBeTruthy();
  expect(screen.queryByText('Continue')).toBeNull();
});

// BUG #263: error.message is shown as is
test.failing('AUTH-E27: Create account offline shows the friendly connection message (bug #263)', async () => {
  mockSignUp.mockResolvedValue({ data: { session: null }, error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
  render(<RegisterScreen />);
  fill();
  fireEvent.press(screen.getByText('Create account'));
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
});

test('AUTH-H2: no session moves to the code step, which names the address', async () => {
  await toCodeStep();
  expect(screen.getByText('We sent a code to Gary@wya.test. It can take a minute.')).toBeTruthy();
  expect(screen.getByText('Send a new code in 60s')).toBeTruthy();
  expect(screen.getByText('Use a different email')).toBeTruthy();
});

test('AUTH-E5: a code under 6 digits is refused before any request; letters are dropped', async () => {
  await toCodeStep();
  fireEvent.changeText(screen.getByPlaceholderText('12345678'), '12a34');
  fireEvent.press(screen.getByText('Continue'));
  expect(screen.getByText('Enter the code from the email')).toBeTruthy();
  expect(mockVerify).not.toHaveBeenCalled();
});

test('AUTH-H2: the right code is checked against the lower-cased address', async () => {
  await toCodeStep();
  mockVerify.mockResolvedValue({ error: null });
  fireEvent.changeText(screen.getByPlaceholderText('12345678'), '12345678');
  fireEvent.press(screen.getByText('Continue'));
  await waitFor(() => expect(mockVerify).toHaveBeenCalledWith({ email: 'gary@wya.test', token: '12345678', type: 'signup' }));
  expect(mockVerify).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/wrong or has expired/)).toBeNull();
});

test('AUTH-E6: a wrong code tries the other code type, then says it is wrong', async () => {
  await toCodeStep();
  mockVerify.mockResolvedValue({ error: { message: 'Token has expired or is invalid', status: 403 } });
  fireEvent.changeText(screen.getByPlaceholderText('12345678'), '99999999');
  fireEvent.press(screen.getByText('Continue'));
  expect(await screen.findByText('That code is wrong or has expired. Check it, or ask for a new one.')).toBeTruthy();
  expect(mockVerify).toHaveBeenLastCalledWith({ email: 'gary@wya.test', token: '99999999', type: 'email' });
  expect(screen.queryByText('Token has expired or is invalid')).toBeNull();
});

// BUG #264: any verify error reads as a wrong code
test.failing('AUTH-E28: Continue offline says the connection failed, not that the code is wrong (bug #264)', async () => {
  await toCodeStep();
  mockVerify.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
  fireEvent.changeText(screen.getByPlaceholderText('12345678'), '12345678');
  fireEvent.press(screen.getByText('Continue'));
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
});

test('resend counts down from 60s, then sends a new code and restarts', async () => {
  jest.useFakeTimers();
  await toCodeStep();
  fireEvent.press(screen.getByText('Send a new code in 60s'));
  expect(mockResend).not.toHaveBeenCalled();
  for (let i = 0; i < 60; i++) act(() => { jest.advanceTimersByTime(1000); });
  mockResend.mockResolvedValue({ error: null });
  fireEvent.press(screen.getByText('Send a new code'));
  await waitFor(() => expect(screen.getByText('Send a new code in 60s')).toBeTruthy());
  expect(mockResend).toHaveBeenCalledWith({ type: 'signup', email: 'gary@wya.test' });
});

test('AUTH-E7: a refused resend shows a friendly message, not the raw error', async () => {
  jest.useFakeTimers();
  await toCodeStep();
  for (let i = 0; i < 60; i++) act(() => { jest.advanceTimersByTime(1000); });
  mockResend.mockResolvedValue({ error: { message: 'TypeError: Failed to fetch' } });
  fireEvent.press(screen.getByText('Send a new code'));
  expect(await screen.findByText("Can't reach wya right now. Check your connection and try again.")).toBeTruthy();
  expect(screen.getByText('Send a new code')).toBeTruthy();
});

test('Use a different email goes back to the details, keeping what was typed', async () => {
  await toCodeStep();
  fireEvent.press(screen.getByText('Use a different email'));
  expect(screen.getByText('Create account')).toBeTruthy();
  expect(screen.getByDisplayValue('Gary Guest')).toBeTruthy();
});
