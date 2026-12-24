// Passwordless sign-in with an emailed code (#96; docs/flows/auth.md AUTH-H4, H9, E5, E6, E17 to E19, E21, E28, E29).
import EmailCodeSignIn from '@/components/EmailCodeSignIn';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockInvoke = jest.fn();
const mockVerify = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    functions: { invoke: (...a: unknown[]) => mockInvoke(...a) },
    auth: { verifyOtp: (...a: unknown[]) => mockVerify(...a) },
  },
}));

beforeEach(() => { mockInvoke.mockReset(); mockVerify.mockReset(); });
afterEach(() => jest.useRealTimers());

// send-code refused with a JSON body written for people (what FunctionsHttpError carries)
const refused = (status: number, body: object) => ({ error: { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context: { status, json: async () => body } } });

const show = (props: { cta?: string; visible?: boolean } = {}) => render(<EmailCodeSignIn visible onClose={() => {}} {...props} />);
const codeBox = () => screen.getByLabelText('8-digit code');
const details = (name = 'Jo Joiner', email = ' Jo@WYA.test ') => {
  fireEvent.changeText(screen.getByPlaceholderText('Alex Rivera'), name);
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), email);
};
const toCodeStep = async () => {
  mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
  show();
  details();
  fireEvent.press(screen.getByText('Email me a code'));
  await screen.findByText('Continue');
};

test('shows name, email and the button text it is given', () => {
  show({ cta: 'Email me a code to RSVP' });
  expect(screen.getByPlaceholderText('Alex Rivera')).toBeTruthy();
  expect(screen.getByText('Email me a code to RSVP')).toBeTruthy();
});

test.each([['name', '', 'jo@wya.test'], ['email', 'Jo Joiner', 'jo-at-wya']])(
  'AUTH-E17: a missing %s is refused before any request', (_, name, email) => {
    show();
    details(name, email);
    fireEvent.press(screen.getByText('Email me a code'));
    expect(screen.getByText('Fill in your name and email')).toBeTruthy();
    expect(mockInvoke).not.toHaveBeenCalled();
  });

test('AUTH-H4: asks send-code with the lower-cased address and the name, then shows the code step', async () => {
  await toCodeStep();
  expect(mockInvoke).toHaveBeenCalledWith('send-code', { body: { email: 'jo@wya.test', name: 'Jo Joiner' } });
  expect(screen.getByText('We sent an 8-digit code to jo@wya.test. It can take a minute.')).toBeTruthy();
  expect(screen.getByText('Send a new code in 60s')).toBeTruthy();
});

test.each([
  ['AUTH-E18', 400, { error: 'bad_email', message: "That email address doesn't look right." }],
  ['AUTH-E19', 429, { error: 'rate_limited', message: 'Too many codes for this address. Try again in an hour.' }],
  ['AUTH-E21', 429, { error: 'rate_limited', message: 'Wait a minute before asking for another code.' }],
])("%s: send-code's own message is shown and the step stays", async (_, status, body) => {
  mockInvoke.mockResolvedValue(refused(status, body));
  show();
  details();
  fireEvent.press(screen.getByText('Email me a code'));
  expect(await screen.findByText(body.message)).toBeTruthy();
  expect(screen.queryByText('Continue')).toBeNull();
});

test('a refusal without a readable body falls back to a friendly message', async () => {
  mockInvoke.mockResolvedValue({ error: { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', status: 502, context: { json: async () => { throw new Error('not json'); } } } });
  show();
  details();
  fireEvent.press(screen.getByText('Email me a code'));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByText(/non-2xx|not json/)).toBeNull();
});

test('AUTH-E29: offline, Email me a code says the connection failed (bug #265)', async () => {
  mockInvoke.mockResolvedValue({ error: { name: 'FunctionsFetchError', message: 'Failed to send a request to the Edge Function', context: new TypeError('Failed to fetch') } });
  show();
  details();
  fireEvent.press(screen.getByText('Email me a code'));
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
});

test('AUTH-E5: a code under 8 digits is refused before any request', async () => {
  await toCodeStep();
  fireEvent.changeText(codeBox(), '123');
  fireEvent.press(screen.getByText('Continue'));
  expect(screen.getByText('Enter the 8-digit code from the email')).toBeTruthy();
  expect(mockVerify).not.toHaveBeenCalled();
});

test('AUTH-H4, AUTH-H9: the code is checked for that address; success leaves it to the session', async () => {
  await toCodeStep();
  mockVerify.mockResolvedValue({ error: null });
  fireEvent.changeText(codeBox(), '1234-5678');
  await waitFor(() => expect(mockVerify).toHaveBeenCalledWith({ email: 'jo@wya.test', token: '12345678', type: 'email' }));
  expect(screen.queryByRole('alert')).toBeNull();
});

test('AUTH-E6: a wrong code says so, not the raw error', async () => {
  await toCodeStep();
  mockVerify.mockResolvedValue({ error: { message: 'Token has expired or is invalid', status: 403 } });
  fireEvent.changeText(codeBox(), '00000000');
  expect(await screen.findByText('That code is wrong or has expired. Check it, or ask for a new one.')).toBeTruthy();
  expect(screen.queryByText(/Token has expired/)).toBeNull();
});

test('AUTH-E28: Continue offline says the connection failed, not that the code is wrong', async () => {
  await toCodeStep();
  mockVerify.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
  fireEvent.changeText(codeBox(), '12345678');
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
});

test('resend waits 60 seconds, then asks send-code again', async () => {
  jest.useFakeTimers();
  await toCodeStep();
  fireEvent.press(screen.getByText('Send a new code in 60s'));
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  act(() => { jest.advanceTimersByTime(1000); });
  expect(screen.getByText('Send a new code in 59s')).toBeTruthy();
  for (let i = 0; i < 59; i++) act(() => { jest.advanceTimersByTime(1000); });
  fireEvent.press(screen.getByText('Send a new code'));
  await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(2));
  expect(await screen.findByText('Send a new code in 60s')).toBeTruthy();
});

test('Use a different email goes back and clears the error', async () => {
  await toCodeStep();
  fireEvent.press(screen.getByText('Continue'));
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.press(screen.getByText('Use a different email'));
  // M20 both ways: the code step fades out before the email step is drawn
  expect(screen.queryByText('Email me a code')).toBeNull();
  expect(await screen.findByText('Email me a code')).toBeTruthy();
  expect(screen.queryByText('Continue')).toBeNull();
  expect(screen.getByPlaceholderText('you@example.com').props.value).toBe('jo@wya.test');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('closing the sheet and opening it again keeps the code step', async () => {
  mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
  const view = show();
  details();
  fireEvent.press(screen.getByText('Email me a code'));
  await screen.findByText('Continue');
  view.rerender(<EmailCodeSignIn visible={false} onClose={() => {}} />);
  view.rerender(<EmailCodeSignIn visible onClose={() => {}} />);
  expect(await screen.findByText('Continue')).toBeTruthy();
  expect(mockInvoke).toHaveBeenCalledTimes(1);
});
