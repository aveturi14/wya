// Sign in (L1 to L6, #433; docs/flows/auth.md): code first (AUTH-H4, AUTH-H9, AUTH-H10, AUTH-E39), password as the option (AUTH-H3, AUTH-E9, AUTH-E10, AUTH-E27).
import LoginScreen from '@/app/(auth)/login';
import { ANSWERS } from '@/components/auth/Answers';
import { LAST_EMAIL_KEY } from '@/components/auth/useEmailCode';
import { Motion } from '@/constants/motion';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';

const mockSignIn = jest.fn();
const mockInvoke = jest.fn();
const mockVerify = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { signInWithPassword: (...a: unknown[]) => mockSignIn(...a), verifyOtp: (...a: unknown[]) => mockVerify(...a) },
    functions: { invoke: (...a: unknown[]) => mockInvoke(...a) },
  },
}));
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => mockCanGoBack };
let mockCanGoBack = false;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}), useFocusEffect: jest.fn() }));

const dimensions = jest.requireMock('react-native/Libraries/Utilities/useWindowDimensions').default as jest.Mock;
const size = (width: number) => dimensions.mockReturnValue({ width, height: 852, scale: 3, fontScale: 1 });

beforeEach(async () => {
  [mockSignIn, mockInvoke, mockVerify, mockRouter.push, mockRouter.back].forEach((m) => m.mockReset());
  mockCanGoBack = false;
  size(393);
  await AsyncStorage.clear();
});

const HEADING = "What's your email?";
const emailBox = () => screen.getByLabelText(HEADING);
const email = (v: string) => fireEvent.changeText(emailBox(), v);
// The steps crossfade (M20), so wait for each one to be drawn
const toEmail = async () => {
  fireEvent.press(screen.getByText('Continue with email'));
  await screen.findByText('Send code');
};
const toPassword = async (address = 'gary@wya.test') => {
  await toEmail();
  email(address);
  fireEvent.press(screen.getByText('Use a password instead'));
  await screen.findByPlaceholderText('Your password');
};
const toCode = async (address = 'gary@wya.test') => {
  await toEmail();
  email(address);
  fireEvent.press(screen.getByText('Send code'));
  return screen.findByLabelText('8-digit code');
};

test('L1: "wya.", what it is and one button; no email box, no way back, and the answers are hidden from screen readers', () => {
  render(<LoginScreen />);
  expect(screen.getByRole('header')).toHaveTextContent('wya.');
  expect(screen.getByText('Invites, chat and shared costs for plans with friends.')).toBeTruthy();
  expect(screen.getByText('Continue with email')).toBeTruthy();
  expect(screen.queryByLabelText(HEADING)).toBeNull();
  expect(screen.queryByLabelText('Back')).toBeNull();
  expect(screen.queryByText(ANSWERS[0])).toBeNull();
  expect(screen.getByText(ANSWERS[0], { includeHiddenElements: true })).toBeTruthy();
});

test('AUTH-H12: coming from an invite or a link, there is a way back', () => {
  mockCanGoBack = true;
  render(<LoginScreen />);
  fireEvent.press(screen.getByLabelText('Back'));
  expect(mockRouter.back).toHaveBeenCalled();
});

const answer = (i: number) => screen.queryByText(ANSWERS[i], { includeHiddenElements: true });

test('the answer changes every 3.5 seconds, in order, and comes round again', () => {
  jest.useFakeTimers();
  render(<LoginScreen />);
  for (const i of [1, 2, 3, 0]) {
    act(() => jest.advanceTimersByTime(Motion.answerEvery));
    expect(answer(i)).toBeTruthy();
  }
  jest.useRealTimers();
});

test('with Reduce Motion the first answer stays', () => {
  jest.useFakeTimers();
  const still = jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
  render(<LoginScreen />);
  act(() => jest.advanceTimersByTime(Motion.answerEvery * 3));
  expect(answer(0)).toBeTruthy();
  still.mockRestore();
  jest.useRealTimers();
});

test('L2: the keyboard is up, and Back returns to the first screen', async () => {
  render(<LoginScreen />);
  await toEmail();
  expect(screen.getByText("We'll send you a code. Same step if you're new.")).toBeTruthy();
  expect(emailBox().props.autoFocus).toBe(true);
  fireEvent.press(screen.getByLabelText('Back'));
  expect(await screen.findByText('Continue with email')).toBeTruthy();
});

test('L6: a laptop has the words and the email box together, with no first screen and no way back', () => {
  size(1280);
  render(<LoginScreen />);
  expect(screen.getByRole('header', { name: 'wya.' })).toBeTruthy();
  expect(emailBox()).toBeTruthy();
  expect(screen.getByText('Send code')).toBeTruthy();
  expect(screen.queryByText('Continue with email')).toBeNull();
  expect(screen.queryByLabelText('Back')).toBeNull();
});

test('AUTH-H10: the last email used on this device is filled in', async () => {
  await AsyncStorage.setItem(LAST_EMAIL_KEY, 'gary@wya.test');
  render(<LoginScreen />);
  await toEmail();
  expect(await screen.findByDisplayValue('gary@wya.test')).toBeTruthy();
});

test('AUTH-H4/H9: Send code sends the email alone, then the eighth digit signs in with no button', async () => {
  mockInvoke.mockResolvedValue({ data: { sent: true }, error: null });
  mockVerify.mockResolvedValue({ error: null });
  render(<LoginScreen />);
  const box = await toCode(' Gary@WYA.test ');
  expect(screen.getByText('Sent to gary@wya.test')).toBeTruthy();
  expect(screen.getByText('Send a new code in 60s')).toBeTruthy();
  expect(screen.queryByText('Continue')).toBeNull();
  expect(mockInvoke).toHaveBeenCalledWith('send-code', { body: { email: 'gary@wya.test', name: '' } });
  // Kept for next time, on this device only
  expect(await AsyncStorage.getItem(LAST_EMAIL_KEY)).toBe('gary@wya.test');
  fireEvent.changeText(box, '1234567');
  expect(mockVerify).not.toHaveBeenCalled();
  // Autofill and paste drop every digit in at once
  fireEvent.changeText(box, '12345678');
  await waitFor(() => expect(mockVerify).toHaveBeenCalledWith({ email: 'gary@wya.test', token: '12345678', type: 'email' }));
});

test('while the code is checked the boxes take no more input and a spinner replaces the resend line', async () => {
  mockInvoke.mockResolvedValue({ data: { sent: true }, error: null });
  mockVerify.mockReturnValue(new Promise(() => {}));
  render(<LoginScreen />);
  const box = await toCode();
  fireEvent.changeText(box, '12345678');
  expect(screen.getByLabelText('Checking')).toBeTruthy();
  expect(screen.queryByText(/Send a new code/)).toBeNull();
  fireEvent.changeText(box, '1234567');
  expect(screen.getByLabelText('8-digit code').props.value).toBe('12345678');
  expect(mockVerify).toHaveBeenCalledTimes(1);
});

test('a wrong code says so and empties the boxes', async () => {
  mockInvoke.mockResolvedValue({ data: { sent: true }, error: null });
  mockVerify.mockResolvedValue({ error: { message: 'Token has expired or is invalid', status: 403 } });
  render(<LoginScreen />);
  fireEvent.changeText(await toCode(), '00000000');
  expect(await screen.findByText(/That code is wrong or has expired/)).toBeTruthy();
  expect(screen.getByLabelText('8-digit code').props.value).toBe('');
  expect(screen.queryByText('Try again')).toBeNull();
});

test('AUTH-E28: with no connection the digits stay and Try again sends them again', async () => {
  mockInvoke.mockResolvedValue({ data: { sent: true }, error: null });
  mockVerify.mockResolvedValueOnce({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } }).mockResolvedValue({ error: null });
  render(<LoginScreen />);
  fireEvent.changeText(await toCode(), '12345678');
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
  expect(screen.getByLabelText('8-digit code').props.value).toBe('12345678');
  fireEvent.press(screen.getByText('Try again'));
  await waitFor(() => expect(mockVerify).toHaveBeenCalledTimes(2));
  expect(mockVerify.mock.calls[1][0].token).toBe('12345678');
});

test('AUTH-E39: a blank email asks for one and sends nothing', async () => {
  render(<LoginScreen />);
  await toEmail();
  fireEvent.press(screen.getByText('Send code'));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter your email');
  expect(mockInvoke).not.toHaveBeenCalled();
});

test('Use a password instead with no email says so and stays', async () => {
  render(<LoginScreen />);
  await toEmail();
  email('gary');
  fireEvent.press(screen.getByText('Use a password instead'));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter your email');
  expect(screen.getByText('Send code')).toBeTruthy();
});

test('M20: Back from the code goes to the email, still there and editable', async () => {
  mockInvoke.mockResolvedValue({ data: { sent: true }, error: null });
  render(<LoginScreen />);
  await toCode();
  fireEvent.press(screen.getByLabelText('Back'));
  // Both ways: the code step is still there while it fades out, then the address is back
  expect(screen.queryByText('Send code')).toBeNull();
  expect(await screen.findByText('Send code')).toBeTruthy();
  expect(screen.getByDisplayValue('gary@wya.test')).toBeTruthy();
});

test('L5: the address comes from L2; an empty password asks and sends nothing (AUTH-E9)', async () => {
  render(<LoginScreen />);
  await toPassword();
  expect(screen.getByText('For gary@wya.test')).toBeTruthy();
  expect(screen.queryByLabelText(HEADING)).toBeNull();
  fireEvent.press(screen.getByText('Sign in'));
  expect(screen.getByText('Enter your email and password')).toBeTruthy();
  expect(mockSignIn).not.toHaveBeenCalled();
});

test('L5: the password can be shown and hidden again', async () => {
  render(<LoginScreen />);
  await toPassword();
  const box = () => screen.getByLabelText('Enter your password').props.secureTextEntry;
  expect(box()).toBe(true);
  fireEvent.press(screen.getByLabelText('Show password'));
  expect(box()).toBe(false);
  fireEvent.press(screen.getByLabelText('Hide password'));
  expect(box()).toBe(true);
});

test('AUTH-H3: signs in with the email and password', async () => {
  mockSignIn.mockResolvedValue({ error: null });
  render(<LoginScreen />);
  await toPassword();
  fireEvent.changeText(screen.getByPlaceholderText('Your password'), 'correct-horse');
  fireEvent.press(screen.getByText('Sign in'));
  await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith({ email: 'gary@wya.test', password: 'correct-horse' }));
});

test("AUTH-E10: a wrong password shows Auth's message", async () => {
  mockSignIn.mockResolvedValue({ error: { message: 'Invalid login credentials', status: 400 } });
  render(<LoginScreen />);
  await toPassword();
  fireEvent.changeText(screen.getByPlaceholderText('Your password'), 'wrong-pass');
  fireEvent.press(screen.getByText('Sign in'));
  expect(await screen.findByText('Invalid login credentials')).toBeTruthy();
});

test('AUTH-E27: offline shows the friendly connection message (bug #263)', async () => {
  mockSignIn.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
  render(<LoginScreen />);
  await toPassword();
  fireEvent.changeText(screen.getByPlaceholderText('Your password'), 'correct-horse');
  fireEvent.press(screen.getByText('Sign in'));
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
});

test('Forgot password? carries the email over; Email me a code instead goes back to it', async () => {
  render(<LoginScreen />);
  await toPassword();
  fireEvent.press(screen.getByText('Forgot password?'));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/(auth)/forgot', params: { email: 'gary@wya.test' } });
  fireEvent.press(screen.getByText('Email me a code instead'));
  expect(await screen.findByText('Send code')).toBeTruthy();
});
