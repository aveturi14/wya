// Where the reset email lands (docs/flows/auth.md): AUTH-H5, AUTH-E13 to E16, AUTH-E27, AUTH-E36.
import './env';
import ResetPasswordScreen from '@/app/reset-password';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

const mockSetSession = jest.fn();
const mockUpdateUser = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { setSession: (...a: unknown[]) => mockSetSession(...a), updateUser: (...a: unknown[]) => mockUpdateUser(...a) } },
}));
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockReplace, back: jest.fn(), canGoBack: () => false }),
  useFocusEffect: jest.fn(),
}));
let mockSession: object | null = null;
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: mockSession }) }));

const os = Platform.OS;
beforeEach(() => { mockSetSession.mockReset(); mockUpdateUser.mockReset(); mockReplace.mockReset(); mockSession = { user: { id: 'u1' } }; });
afterEach(() => { Platform.OS = os; });

// The web reset link: tokens (or an error) in the URL fragment
const openOnWeb = (hash: string) => {
  Platform.OS = 'web';
  const replaceState = jest.fn();
  Object.assign(globalThis, { window: Object.assign(globalThis.window ?? {}, { location: { hash, pathname: '/reset-password' }, history: { replaceState } }) });
  return replaceState;
};

describe('on a phone (no link to read)', () => {
  test('AUTH-E36: signed in, it shows the new-password form', () => {
    render(<ResetPasswordScreen />);
    expect(screen.getByText("Then you're straight back to your plans.")).toBeTruthy();
    expect(screen.getByText('Save and sign in')).toBeTruthy();
  });

  test('signed out and no link: asks for a new link', () => {
    mockSession = null;
    render(<ResetPasswordScreen />);
    expect(screen.getByText('Open the link from your reset email on this device, or ask for a new one.')).toBeTruthy();
    fireEvent.press(screen.getByText('Send a new link'));
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/forgot');
    expect(screen.queryByText('Save and sign in')).toBeNull();
  });

  test('AUTH-E15: a new password under 8 characters is refused before any request', () => {
    render(<ResetPasswordScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('Make one up'), 'short');
    fireEvent.press(screen.getByText('Save and sign in'));
    expect(screen.getByText('Your password needs at least 8 characters')).toBeTruthy();
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  test('AUTH-H5: saves the new password and goes Home', async () => {
    mockUpdateUser.mockResolvedValue({ error: null });
    render(<ResetPasswordScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('Make one up'), 'a-new-password');
    fireEvent.press(screen.getByText('Save and sign in'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home'));
    expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'a-new-password' });
  });

  test("AUTH-E16: a refused update shows Auth's message and stays", async () => {
    mockUpdateUser.mockResolvedValue({ error: { message: 'New password should be different from the old password.', status: 422 } });
    render(<ResetPasswordScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('Make one up'), 'same-password');
    fireEvent.press(screen.getByText('Save and sign in'));
    expect(await screen.findByText('New password should be different from the old password.')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  // BUG #263: error.message is shown as is
  test.failing('AUTH-E27: Save offline shows the friendly connection message (bug #263)', async () => {
    mockUpdateUser.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
    render(<ResetPasswordScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('Make one up'), 'a-new-password');
    fireEvent.press(screen.getByText('Save and sign in'));
    expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
  });
});

describe('on the web, from the email link', () => {
  test('AUTH-H5: hands the link tokens to Auth and clears them from the address bar', async () => {
    const replaceState = openOnWeb('#access_token=at&refresh_token=rt&type=recovery');
    mockSetSession.mockResolvedValue({ error: null });
    render(<ResetPasswordScreen />);
    await waitFor(() => expect(mockSetSession).toHaveBeenCalledWith({ access_token: 'at', refresh_token: 'rt' }));
    expect(replaceState).toHaveBeenCalledWith(null, '', '/reset-password');
    expect(await screen.findByText('Save and sign in')).toBeTruthy();
  });

  test('AUTH-E13: an error in the link is shown and no session is set', async () => {
    mockSession = null;
    openOnWeb('#error=access_denied&error_description=Email+link+is+invalid+or+has+expired');
    render(<ResetPasswordScreen />);
    expect(await screen.findByText('Email link is invalid or has expired')).toBeTruthy();
    expect(screen.getByText('Send a new link')).toBeTruthy();
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  test('AUTH-E14: an expired or used link says so', async () => {
    mockSession = null;
    openOnWeb('#access_token=old&refresh_token=old');
    mockSetSession.mockResolvedValue({ error: { message: 'Invalid Refresh Token: Already Used', status: 400 } });
    render(<ResetPasswordScreen />);
    expect(await screen.findByText('This link has expired or was already used. Ask for a new one.')).toBeTruthy();
    expect(screen.queryByText(/Invalid Refresh Token/)).toBeNull();
  });
});
