// Sign in with a password (docs/flows/auth.md): AUTH-H3, AUTH-E9, AUTH-E10, AUTH-E27.
import './env';
import LoginScreen from '@/app/(auth)/login';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockSignIn = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { auth: { signInWithPassword: (...a: unknown[]) => mockSignIn(...a) } } }));
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: jest.fn(),
}));

beforeEach(() => { mockSignIn.mockReset(); mockPush.mockReset(); mockParams = {}; });

const fill = (email: string, password: string) => {
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), email);
  fireEvent.changeText(screen.getByPlaceholderText('Your password'), password);
};

test('shows the heading, fields and the way to register', () => {
  render(<LoginScreen />);
  expect(screen.getByText('Sign in to see your plans.')).toBeTruthy();
  expect(screen.getByText('Sign in')).toBeTruthy();
  expect(screen.getByText('Forgot password?')).toBeTruthy();
  expect(screen.getByText('New here? Create an account')).toBeTruthy();
});

test('AUTH-E9: an empty field asks for both and sends nothing', () => {
  render(<LoginScreen />);
  fill('gary@wya.test', '');
  fireEvent.press(screen.getByText('Sign in'));
  expect(screen.getByText('Enter your email and password')).toBeTruthy();
  expect(mockSignIn).not.toHaveBeenCalled();
});

test('AUTH-H3: signs in with the typed email and password', async () => {
  mockSignIn.mockResolvedValue({ error: null });
  render(<LoginScreen />);
  fill('gary@wya.test', 'correct-horse');
  fireEvent.press(screen.getByText('Sign in'));
  await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith({ email: 'gary@wya.test', password: 'correct-horse' }));
});

test("AUTH-E10: a wrong password shows Auth's message", async () => {
  mockSignIn.mockResolvedValue({ error: { message: 'Invalid login credentials', status: 400 } });
  render(<LoginScreen />);
  fill('gary@wya.test', 'wrong-pass');
  fireEvent.press(screen.getByText('Sign in'));
  expect(await screen.findByText('Invalid login credentials')).toBeTruthy();
});

// BUG #263: the screen shows error.message, not friendlyError
test.failing('AUTH-E27: offline shows the friendly connection message (bug #263)', async () => {
  mockSignIn.mockResolvedValue({ error: { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 } });
  render(<LoginScreen />);
  fill('gary@wya.test', 'correct-horse');
  fireEvent.press(screen.getByText('Sign in'));
  expect(await screen.findByText(/Can't reach wya right now/)).toBeTruthy();
});

test('Forgot password? carries the typed email over', () => {
  render(<LoginScreen />);
  fill('gary@wya.test', '');
  fireEvent.press(screen.getByText('Forgot password?'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/forgot', params: { email: 'gary@wya.test' } });
});

test('AUTH-H6: Create an account keeps returnTo', () => {
  mockParams = { returnTo: '/invite/abc' };
  render(<LoginScreen />);
  fireEvent.press(screen.getByText('New here? Create an account'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/register', params: { returnTo: '/invite/abc' } });
});
