import { fireEvent, render, screen } from '@testing-library/react-native';
import DuesScreen from '@/app/dues';

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
jest.mock('@/components/dues/DuesPanel', () => ({ __esModule: true, default: ({ dues }: { dues: unknown[] }) => { const { Text } = require('react-native'); return <Text>{`[dues panel: ${dues.length}]`}</Text>; } }));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ canGoBack: () => true, back: jest.fn(), replace: jest.fn() }) }));
const mockDues = jest.fn();
jest.mock('@/lib/dues', () => ({ useDues: () => mockDues() }));

test('a failed first load says so with Try again, not "all square" (PAY-E8)', () => {
  const reload = jest.fn();
  mockDues.mockReturnValue({ dues: null, error: { message: 'Failed to fetch' }, reload });
  render(<DuesScreen />);
  expect(screen.getByText("Couldn't load your dues")).toBeTruthy();
  expect(screen.queryByText(/dues panel/)).toBeNull();
  fireEvent.press(screen.getByText('Try again'));
  expect(reload).toHaveBeenCalled();
});

test('loaded dues show the panel (PAY-H3)', () => {
  mockDues.mockReturnValue({ dues: [{}], error: null, reload: jest.fn() });
  render(<DuesScreen />);
  expect(screen.getByText('[dues panel: 1]')).toBeTruthy();
});
