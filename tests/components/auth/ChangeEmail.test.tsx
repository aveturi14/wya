// Change the sign-in email with codes (#96; docs/flows/account.md ACC-H2, ACC-E4 to E7, ACC-E29).
import ChangeEmail from '@/components/ChangeEmail';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockUpdateUser = jest.fn();
const mockVerify = jest.fn();
const mockGetUser = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: {
    updateUser: (...a: unknown[]) => mockUpdateUser(...a),
    verifyOtp: (...a: unknown[]) => mockVerify(...a),
    getUser: (...a: unknown[]) => mockGetUser(...a),
  } },
}));
const mockRefreshProfile = jest.fn(async () => {});
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'gary@wya.test' }, refreshProfile: mockRefreshProfile }) }));

const onDone = jest.fn();
beforeEach(() => [mockUpdateUser, mockVerify, mockGetUser, mockRefreshProfile, onDone].forEach((m) => m.mockClear()));

const open = (address: string) => {
  render(<ChangeEmail onDone={onDone} />);
  fireEvent.press(screen.getByText('Change email'));
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), address);
  fireEvent.press(screen.getByText('Send codes'));
};
const toNewCode = async () => {
  mockUpdateUser.mockResolvedValue({ error: null });
  open(' Gary.New@WYA.test ');
  await screen.findByText('Enter the code we sent to gary.new@wya.test.');
};
const enterCode = (code: string) => {
  fireEvent.changeText(screen.getByPlaceholderText('12345678'), code);
  fireEvent.press(screen.getByText('Continue'));
};

test('closed: shows the current address, read only, and Change email', () => {
  render(<ChangeEmail onDone={onDone} />);
  expect(screen.getByDisplayValue('gary@wya.test')).toBeTruthy();
  expect(screen.getByText('Change email')).toBeTruthy();
});

test('open: explains both codes and Cancel closes it', () => {
  render(<ChangeEmail onDone={onDone} />);
  fireEvent.press(screen.getByText('Change email'));
  expect(screen.getByText(/may ask for one sent to gary@wya.test too\. Your events and bills stay with you\./)).toBeTruthy();
  fireEvent.press(screen.getByText('Cancel'));
  expect(screen.getByText('Change email')).toBeTruthy();
});

test.each([['the same address', 'GARY@wya.test'], ['an address without @', 'gary.new']])(
  'ACC-E4: %s is refused before any request', (_, address) => {
    open(address);
    expect(screen.getByText('Enter a different email address')).toBeTruthy();
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

test('ACC-E5: asking again within a minute says to wait', async () => {
  mockUpdateUser.mockResolvedValue({ error: { message: 'For security purposes, you can only request this after 51 seconds.', status: 429 } });
  open('gary.new@wya.test');
  expect(await screen.findByText(/^Can't send a code just yet\. Wait a minute/)).toBeTruthy();
});

test("ACC-E5: wya's own limit is shown in its own words", async () => {
  mockUpdateUser.mockResolvedValue({ error: { message: 'Too many codes asked for. Try again in an hour.', status: 429 } });
  open('gary.new@wya.test');
  expect(await screen.findByText('Too many codes asked for. Try again in an hour.')).toBeTruthy();
});

test("ACC-E6: an address someone else uses shows Auth's message", async () => {
  mockUpdateUser.mockResolvedValue({ error: { message: 'A user with this email address has already been registered', status: 422 } });
  open('jo@wya.test');
  expect(await screen.findByText('A user with this email address has already been registered')).toBeTruthy();
});

test("ACC-E29: Send codes offline says wya can't be reached", async () => {
  mockUpdateUser.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
  open('gary.new@wya.test');
  expect(await screen.findByText("Can't reach wya right now. Check your connection and try again.")).toBeTruthy();
});

test('ACC-H2: one code finishes it: profile refreshed, closed, onDone', async () => {
  await toNewCode();
  expect(mockUpdateUser).toHaveBeenCalledWith({ email: 'gary.new@wya.test' });
  mockVerify.mockResolvedValue({ error: null });
  mockGetUser.mockResolvedValue({ data: { user: { email: 'gary.new@wya.test' } } });
  enterCode('12345678');
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(mockVerify).toHaveBeenCalledWith({ email: 'gary.new@wya.test', token: '12345678', type: 'email_change' });
  expect(mockRefreshProfile).toHaveBeenCalled();
  expect(screen.getByText('Change email')).toBeTruthy();
});

test('ACC-H2: with secure change on, asks for the old address code next and checks it against that address', async () => {
  await toNewCode();
  mockVerify.mockResolvedValue({ error: null });
  mockGetUser.mockResolvedValue({ data: { user: { email: 'gary@wya.test' } } });
  enterCode('11111111');
  expect(await screen.findByText('Now enter the code we sent to gary@wya.test.')).toBeTruthy();
  expect(onDone).not.toHaveBeenCalled();
  mockGetUser.mockResolvedValue({ data: { user: { email: 'gary.new@wya.test' } } });
  enterCode('22222222');
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(mockVerify).toHaveBeenLastCalledWith({ email: 'gary@wya.test', token: '22222222', type: 'email_change' });
});

test('ACC-E7: a short code is refused, a wrong one says so', async () => {
  await toNewCode();
  enterCode('123');
  expect(screen.getByText('Enter the code from the email')).toBeTruthy();
  expect(mockVerify).not.toHaveBeenCalled();
  mockVerify.mockResolvedValue({ error: { message: 'Token has expired or is invalid', status: 403 } });
  enterCode('99999999');
  expect(await screen.findByText('That code is wrong or has expired. Check it, or start again.')).toBeTruthy();
  expect(onDone).not.toHaveBeenCalled();
});

test('ACC-E29: Continue offline says the connection failed, not that the code is wrong', async () => {
  await toNewCode();
  mockVerify.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
  enterCode('12345678');
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
});
