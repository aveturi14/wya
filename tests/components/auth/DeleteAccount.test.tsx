// Download my data and Delete account (docs/flows/account.md ACC-H4, ACC-H5, ACC-E10, E13 to E16, E30, E39).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LAST_EMAIL_KEY } from '@/components/auth/useEmailCode';
import DeleteAccount from '@/components/DeleteAccount';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';

const mockRpc = jest.fn();
const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    functions: { invoke: (...a: unknown[]) => mockInvoke(...a) },
    auth: { signOut: (...a: unknown[]) => mockSignOut(...a) },
  },
}));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
const mockSignOut = jest.fn(async (..._a: unknown[]) => ({ error: null }));
let mockUser: object | null = { id: 'u1' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));

beforeEach(() => {
  [mockRpc, mockInvoke, mockShowAlert, mockConfirm, mockSignOut].forEach((m) => m.mockReset());
  mockUser = { id: 'u1' };
});

// delete-account passes on the database's reason as JSON
const refused = (message: string) => ({ error: { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context: { json: async () => ({ message }) } } });

test('shows both buttons', () => {
  render(<DeleteAccount />);
  expect(screen.getByText('Download my data')).toBeTruthy();
  expect(screen.getByText('Delete account')).toBeTruthy();
});

test('ACC-H5: Download my data shares the export as JSON on a phone', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  mockRpc.mockResolvedValue({ data: { email: 'gary@wya.test', rsvps: [] }, error: null });
  render(<DeleteAccount />);
  fireEvent.press(screen.getByText('Download my data'));
  await waitFor(() => expect(share).toHaveBeenCalled());
  expect(mockRpc).toHaveBeenCalledWith('export_my_data');
  expect(JSON.parse((share.mock.calls[0][0] as { message: string }).message)).toEqual({ email: 'gary@wya.test', rsvps: [] });
});

test('ACC-E10: a failed export shows a friendly message, not the raw error', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch' } });
  render(<DeleteAccount />);
  fireEvent.press(screen.getByText('Download my data'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
  expect(mockShowAlert).toHaveBeenCalledWith("Couldn't get your data", "Can't reach wya right now. Check your connection and try again.");
});

test('asks first, with what is removed, and does nothing on No', async () => {
  mockConfirm.mockResolvedValue(false);
  render(<DeleteAccount />);
  fireEvent.press(screen.getByText('Delete account'));
  await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
  const [title, body, action, destructive] = mockConfirm.mock.calls[0];
  expect([title, action, destructive]).toEqual(['Delete your account?', 'Delete account', true]);
  expect(body).toMatch(/can't be undone/);
  expect(mockInvoke).not.toHaveBeenCalled();
});

test('ACC-H4: confirmed, it calls delete-account and signs out on this device only (#311)', async () => {
  mockConfirm.mockResolvedValue(true);
  mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
  await AsyncStorage.setItem(LAST_EMAIL_KEY, 'gary@wya.test');
  render(<DeleteAccount />);
  fireEvent.press(screen.getByText('Delete account'));
  await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
  // Sign in no longer offers the deleted account's address
  await waitFor(async () => expect(await AsyncStorage.getItem(LAST_EMAIL_KEY)).toBeNull());
  expect(mockInvoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
  // A global sign-out asks the server about the deleted user, which failed and kept the session
  expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
});

test('ACC-E39: the button stops spinning after the delete (#311)', async () => {
  mockConfirm.mockResolvedValue(true);
  mockInvoke.mockResolvedValue({ data: { deleted: true }, error: null });
  render(<DeleteAccount />);
  fireEvent.press(screen.getByText('Delete account'));
  await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByText('Delete account')).toBeTruthy());
});

test.each([
  ['ACC-E13', 'Cancel or hand over the events you are hosting first.'],
  ['ACC-E14', 'Close your open collections first.'],
  ['ACC-E15', 'Refund the people in your collections first.'],
  ['ACC-E16', 'Settle what you owe first.'],
])("%s: a blocker shows the database's reason and keeps you signed in", async (_, reason) => {
  mockConfirm.mockResolvedValue(true);
  mockInvoke.mockResolvedValue(refused(reason));
  render(<DeleteAccount />);
  fireEvent.press(screen.getByText('Delete account'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith("Couldn't delete your account", reason));
  expect(mockSignOut).not.toHaveBeenCalled();
});

test('signed out: nothing is asked or sent', async () => {
  mockUser = null;
  render(<DeleteAccount />);
  fireEvent.press(screen.getByText('Delete account'));
  await new Promise((r) => setTimeout(r, 0));
  expect(mockConfirm).not.toHaveBeenCalled();
  expect(mockInvoke).not.toHaveBeenCalled();
});

test('ACC-E30: offline, the alert says the connection failed (bug #265)', async () => {
  mockConfirm.mockResolvedValue(true);
  mockInvoke.mockResolvedValue({ error: { name: 'FunctionsFetchError', message: 'Failed to send a request to the Edge Function', context: new TypeError('Failed to fetch') } });
  render(<DeleteAccount />);
  fireEvent.press(screen.getByText('Delete account'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
  expect(mockShowAlert.mock.calls[0][1]).toMatch(/Can't reach wya right now/);
});
