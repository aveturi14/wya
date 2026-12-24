// Where the root layout sends a signed-out visitor (auth.md: AUTH-E24, E26, H6).
import RootLayout from '@/app/_layout';
import { render } from '@testing-library/react-native';

const mockRouter = { replace: jest.fn() };
let mockSegments: string[] = [];
jest.mock('expo-router', () => ({
  Stack: () => null,
  useRouter: () => mockRouter,
  useSegments: () => mockSegments,
  usePathname: () => '/the-path',
  useGlobalSearchParams: () => ({}),
}));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: () => Promise.resolve(), hideAsync: () => Promise.resolve() }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: () => Promise.resolve() }));
jest.mock('@expo-google-fonts/geist', () => ({ useFonts: () => [true, null] }));
jest.mock('@/hooks/useAuth', () => ({
  AuthProvider: ({ children }: { children: unknown }) => children,
  useAuth: () => ({ session: null, loading: false }),
}));
jest.mock('@/hooks/useUnread', () => ({ UnreadProvider: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/ui/DialogHost', () => () => null);
jest.mock('@/components/auth/AskName', () => () => null);

beforeEach(() => mockRouter.replace.mockClear());

const open = (...segments: string[]) => {
  mockSegments = segments;
  render(<RootLayout />);
};

test.each([[['+not-found']], [['invite', '[code]']], [['c', '[code]']], [['reset-password']], [['(auth)', 'login']]])(
  'signed out, %j stays', (segments) => {
    open(...segments);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

test.each(['pay', 'collect', 'event', 'receipt', 'dues', 'activity', 'events'])('signed out, %s goes to sign-in with returnTo', (first) => {
  open(first);
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/the-path' } });
});

test.each([[['(tabs)', 'chats']], [[]]])('signed out, %j goes to Welcome', (segments) => {
  open(...segments);
  expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/welcome');
});
