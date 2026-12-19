// Registering merged into code sign-in (J11): the old route sends you to Sign in and keeps returnTo (AUTH-H6).
import RegisterScreen from '@/app/(auth)/register';
import { render } from '@testing-library/react-native';

const mockRedirect = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  Redirect: (p: { href: unknown }) => { mockRedirect(p.href); return null; },
  useLocalSearchParams: () => mockParams,
}));

beforeEach(() => { mockRedirect.mockReset(); mockParams = {}; });

test('sends you to Sign in', () => {
  render(<RegisterScreen />);
  expect(mockRedirect).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: {} });
});

test('AUTH-H6: keeps returnTo', () => {
  mockParams = { returnTo: '/invite/abc' };
  render(<RegisterScreen />);
  expect(mockRedirect).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/invite/abc' } });
});
