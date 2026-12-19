// The Money tab (J1, #315): the dues list that used to be /dues, and the old /dues link that now lands on it.
import { fireEvent, render, screen } from '@testing-library/react-native';
import MoneyScreen from '@/app/(tabs)/money';
import DuesRedirect from '@/app/dues';

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
jest.mock('@/components/dues/DuesPanel', () => ({ __esModule: true, default: ({ dues }: { dues: unknown[] }) => { const { Text } = require('react-native'); return <Text>{`[dues panel: ${dues.length}]`}</Text>; } }));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: false }) }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: { user: { id: 'guest' } } }) }));
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: (props: { href: string }) => { mockRedirect(props.href); return null; },
}));
const mockDues = jest.fn();
jest.mock('@/lib/dues', () => ({ useDues: () => mockDues() }));

beforeEach(() => mockRedirect.mockClear());

test('a failed first load says so with Try again, not "all square" (PAY-E8)', () => {
  const reload = jest.fn();
  mockDues.mockReturnValue({ dues: null, error: { message: 'Failed to fetch' }, reload });
  render(<MoneyScreen />);
  expect(screen.getByText("Couldn't load your dues")).toBeTruthy();
  expect(screen.queryByText(/dues panel/)).toBeNull();
  fireEvent.press(screen.getByText('Try again'));
  expect(reload).toHaveBeenCalled();
});

test('loaded dues show the panel under a Money heading (PAY-H3, HOME-H7)', () => {
  mockDues.mockReturnValue({ dues: [{}], error: null, reload: jest.fn() });
  render(<MoneyScreen />);
  expect(screen.getByRole('header', { name: 'Money' })).toBeTruthy();
  expect(screen.getByText('[dues panel: 1]')).toBeTruthy();
});

test('the first load shows a spinner, not an empty panel', () => {
  mockDues.mockReturnValue({ dues: null, error: null, reload: jest.fn() });
  render(<MoneyScreen />);
  expect(screen.queryByText(/dues panel/)).toBeNull();
  expect(screen.queryByText("Couldn't load your dues")).toBeNull();
});

test('the old /dues link redirects to the Money tab (HOME-H7)', () => {
  render(<DuesRedirect />);
  expect(mockRedirect).toHaveBeenCalledWith('/(tabs)/money');
});
