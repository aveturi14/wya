// "Save your answer" and "Check your email" (G2, G3; M18, M20): name and email, an 8-digit code that
// autofills, a resend timer, and a way back to fix the address. J2 #316; reuses AUTH-H4, E5, E6, E17 to E19, E28, E29.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import SaveAnswerSheet from '@/components/invite/SaveAnswerSheet';
import { haptics } from '@/lib/haptics';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
jest.mock('@/lib/haptics', () => ({ haptics: { warning: jest.fn(), success: jest.fn(), tap: jest.fn(), select: jest.fn() } }));
const mockInvoke = jest.fn();
const mockVerify = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { functions: { invoke: (...a: unknown[]) => mockInvoke(...a) }, auth: { verifyOtp: (...a: unknown[]) => mockVerify(...a) } },
}));

beforeEach(() => { mockInvoke.mockReset(); mockVerify.mockReset().mockResolvedValue({ error: null }); (haptics.warning as jest.Mock).mockClear(); });
afterEach(() => jest.useRealTimers());

const open = (props: Partial<React.ComponentProps<typeof SaveAnswerSheet>> = {}) =>
  render(<SaveAnswerSheet visible onClose={jest.fn()} answer="going" eventTitle="Friday dinner" hostFirst="Hana" requiresApproval={false} {...props} />);
const fill = (name = 'Alex Rivera', email = ' Alex@Example.com ') => {
  fireEvent.changeText(screen.getByPlaceholderText('Alex Rivera'), name);
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), email);
};
const toCode = async () => {
  mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
  const view = open();
  fill();
  fireEvent.press(screen.getByText('Email me a code'));
  await screen.findByLabelText('8-digit code');
  return view;
};
const refused = (status: number, body: object) => ({ error: { name: 'FunctionsHttpError', message: 'non-2xx', context: { status, json: async () => body } } });

describe('G2: save your answer', () => {
  test('says what is being saved and that there is no password', () => {
    open();
    expect(screen.getByText(/Save your/)).toBeTruthy();
    expect(screen.getByText("You're in for Friday dinner. We'll email you a code, no password.")).toBeTruthy();
    expect(screen.queryByText(/Already used wya/)).toBeNull();
  });

  test('the name field takes focus first', () => {
    open();
    expect(screen.getByLabelText('Your name').props.autoFocus).toBe(true);
    expect(screen.getByLabelText('Email').props.autoFocus).toBe(false);
  });

  test.each([['name', '', 'a@b.test'], ['email', 'Alex', 'alex-at-example']])('AUTH-E17: a missing %s is refused before any request', (_, name, email) => {
    open();
    fill(name, email);
    fireEvent.press(screen.getByText('Email me a code'));
    expect(screen.getByText('Fill in your name and email')).toBeTruthy();
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  test.each([
    ['AUTH-E18', 400, { error: 'bad_email', message: "That email address doesn't look right." }],
    ['AUTH-E19', 429, { error: 'rate_limited', message: 'Too many codes for this address. Try again in an hour.' }],
  ])("%s: send-code's own message shows and the form stays", async (_, status, body) => {
    mockInvoke.mockResolvedValue(refused(status, body));
    open();
    fill();
    fireEvent.press(screen.getByText('Email me a code'));
    expect(await screen.findByText(body.message)).toBeTruthy();
    expect(screen.queryByLabelText('8-digit code')).toBeNull();
  });

  test('AUTH-E29: offline says the connection failed', async () => {
    mockInvoke.mockResolvedValue({ error: { name: 'FunctionsFetchError', message: 'Failed to send a request to the Edge Function', context: new TypeError('Failed to fetch') } });
    open();
    fill();
    fireEvent.press(screen.getByText('Email me a code'));
    expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
  });

  test.each([['maybe', "You're a maybe for Friday dinner."], ['not_going', "You can't make it to Friday dinner."]] as const)(
    'a %s answer is described as such', (answer, words) => {
      open({ answer });
      expect(screen.getByText(new RegExp(words))).toBeTruthy();
    });

  test('a link that needs approval says this asks to join (not for a decline)', () => {
    const view = open({ requiresApproval: true });
    expect(screen.getByText("You're in for Friday dinner. Hana approves new guests, so this asks to join. We'll email you a code, no password.")).toBeTruthy();
    view.rerender(<SaveAnswerSheet visible onClose={jest.fn()} answer="not_going" eventTitle="Friday dinner" hostFirst="Hana" requiresApproval />);
    expect(screen.queryByText(/asks to join/)).toBeNull();
  });
});

describe('G3: check your email', () => {
  test('asks send-code with the lower-cased address, then shows where the code went and an 8-digit box that autofills', async () => {
    await toCode();
    expect(mockInvoke).toHaveBeenCalledWith('send-code', { body: { email: 'alex@example.com', name: 'Alex Rivera' } });
    expect(screen.getByText(/Check your/)).toBeTruthy();
    expect(screen.getByText('Sent to alex@example.com')).toBeTruthy();
    const input = screen.getByLabelText('8-digit code');
    // Web reads autoComplete, iPhone reads textContentType: either is what lets Mail fill the code in
    expect(input.props.autoComplete === 'one-time-code' || input.props.textContentType === 'oneTimeCode').toBe(true);
    expect(input.props.maxLength).toBe(8);
    expect(input.props.autoFocus).toBe(true);
  });

  test('keeps only digits, at most eight', async () => {
    await toCode();
    fireEvent.changeText(screen.getByLabelText('8-digit code'), '48-21 3x');
    expect(screen.getByLabelText('8-digit code').props.value).toBe('48213');
    fireEvent.changeText(screen.getByLabelText('8-digit code'), '123456789012');
    expect(screen.getByLabelText('8-digit code').props.value).toBe('12345678');
  });

  test('AUTH-E5: there is no button, and nothing is checked before the eighth digit', async () => {
    await toCode();
    fireEvent.changeText(screen.getByLabelText('8-digit code'), '4821');
    expect(screen.queryByText('Confirm')).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(mockVerify).not.toHaveBeenCalled();
  });

  test('the eighth digit (autofill pastes all of them) confirms for that address, without another tap', async () => {
    await toCode();
    mockVerify.mockResolvedValue({ error: null });
    fireEvent.changeText(screen.getByLabelText('8-digit code'), '48213907');
    await waitFor(() => expect(mockVerify).toHaveBeenCalledWith({ email: 'alex@example.com', token: '48213907', type: 'email' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('AUTH-E6, M18: a wrong code says so, buzzes once and clears the boxes', async () => {
    await toCode();
    mockVerify.mockResolvedValue({ error: { message: 'Token has expired or is invalid', status: 403 } });
    fireEvent.changeText(screen.getByLabelText('8-digit code'), '00000000');
    expect(await screen.findByText('That code is wrong or has expired. Check it, or ask for a new one.')).toBeTruthy();
    expect(haptics.warning).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('8-digit code').props.value).toBe('');
    expect(screen.queryByText(/Token has expired/)).toBeNull();
  });

  test('AUTH-E28: offline says the connection failed, not that the code is wrong, and keeps the digits', async () => {
    await toCode();
    mockVerify.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
    fireEvent.changeText(screen.getByLabelText('8-digit code'), '12345678');
    expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
    expect(haptics.warning).not.toHaveBeenCalled();
    expect(screen.getByLabelText('8-digit code').props.value).toBe('12345678');
    // With no button, "Try again" is the only way to send the kept digits
    mockVerify.mockResolvedValue({ error: null });
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(mockVerify).toHaveBeenCalledTimes(2));
    expect(mockVerify).toHaveBeenLastCalledWith({ email: 'alex@example.com', token: '12345678', type: 'email' });
  });

  test('while the code is checked a spinner stands where the resend line was', async () => {
    await toCode();
    mockVerify.mockReturnValue(new Promise(() => {}));
    fireEvent.changeText(screen.getByLabelText('8-digit code'), '12345678');
    expect(screen.getByLabelText('Checking')).toBeTruthy();
    expect(screen.queryByText(/Send a new code/)).toBeNull();
  });

  test('a new code counts down from 60s; sending one clears the old digits and refocuses', async () => {
    jest.useFakeTimers();
    await toCode();
    expect(screen.getByText('Send a new code in 60s')).toBeTruthy();
    fireEvent.press(screen.getByText('Send a new code in 60s'));
    expect(mockInvoke).toHaveBeenCalledTimes(1); // still waiting
    // One second at a time: each tick schedules the next after the screen has updated
    for (let i = 0; i < 18; i++) act(() => { jest.advanceTimersByTime(1000); });
    expect(screen.getByText('Send a new code in 42s')).toBeTruthy();
    for (let i = 0; i < 42; i++) act(() => { jest.advanceTimersByTime(1000); });
    fireEvent.changeText(screen.getByLabelText('8-digit code'), '1234');
    fireEvent.press(screen.getByText('Send a new code'));
    await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(2));
    expect(mockInvoke).toHaveBeenLastCalledWith('send-code', { body: { email: 'alex@example.com', name: 'Alex Rivera' } });
    expect(await screen.findByText('Send a new code in 60s')).toBeTruthy();
    expect(screen.getByLabelText('8-digit code').props.value).toBe('');
    expect(screen.getByLabelText('8-digit code').props.autoFocus).toBe(true);
  });

  test('M20: Change email brings back the same name and address, focused on the email, and clears the code', async () => {
    await toCode();
    fireEvent.changeText(screen.getByLabelText('8-digit code'), '1234');
    fireEvent.press(screen.getByLabelText('Change email'));
    // M20 both ways: the code step is still there while it fades out, never both at once
    expect(screen.getByLabelText('8-digit code')).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(await screen.findByText(/Save your/)).toBeTruthy();
    expect(screen.queryByLabelText('8-digit code')).toBeNull();
    expect(screen.getByLabelText('Your name').props.value).toBe('Alex Rivera');
    expect(screen.getByLabelText('Email').props.value).toBe('alex@example.com');
    expect(screen.getByLabelText('Email').props.autoFocus).toBe(true);
    expect(screen.getByLabelText('Your name').props.autoFocus).toBe(false);
    // and going forward again starts with empty boxes
    fireEvent.changeText(screen.getByLabelText('Email'), 'alex2@example.com');
    fireEvent.press(screen.getByText('Email me a code'));
    await screen.findByLabelText('8-digit code');
    expect(screen.getByText('Sent to alex2@example.com')).toBeTruthy();
    expect(screen.getByLabelText('8-digit code').props.value).toBe('');
  });
});
