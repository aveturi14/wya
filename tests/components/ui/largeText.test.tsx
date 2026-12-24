// iOS's largest text sizes: no amount is cut and the bottom bar holds (#403)
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import AppTabBar from '@/components/nav/AppTabBar';
import ActionTiles from '@/components/ui/ActionTiles';
import AnswerButtons from '@/components/ui/AnswerButtons';
import AmountTotal from '@/components/ui/AmountTotal';
import ListRow from '@/components/ui/ListRow';
import { TestTheme } from './theme';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: false }) }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null, profile: null }) }));
jest.mock('@/hooks/useUnread', () => ({ useUnread: () => ({ chats: 2, activity: 0 }) }));
jest.mock('expo-router', () => ({ usePathname: () => '/', useRouter: () => ({}), Tabs: {} }));

const dimensions = jest.requireMock('react-native/Libraries/Utilities/useWindowDimensions').default as jest.Mock;
const wrap = ({ children }: { children: React.ReactNode }) => <TestTheme name="light">{children}</TestTheme>;
const row = <ListRow title="You owe Gus $35" subtitle="Bowling" trailing={<Text>Pay</Text>} />;

afterEach(() => dimensions.mockReset().mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 }));

test('at the largest text size a row cuts nothing and both totals keep their whole amount', () => {
  dimensions.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 3.57 });
  render(<>{row}<AmountTotal oweCents={1057_75} owedCents={1600_00} /></>, { wrapper: wrap });
  expect(screen.getByText('You owe Gus $35').props.numberOfLines).toBeUndefined();
  expect(screen.getByText('Bowling').props.numberOfLines).toBeUndefined();
  for (const amount of ['$1057.75', '$1600.00']) {
    expect(screen.getByText(amount).props).toMatchObject({ adjustsFontSizeToFit: true, maxFontSizeMultiplier: 2 });
  }
});

test('at the normal size a row stays on one line each', () => {
  render(row, { wrapper: wrap });
  expect(screen.getByText('You owe Gus $35').props.numberOfLines).toBe(1);
});

test('the bottom bar holds: its words and badges stop growing', () => {
  const routes = ['home', 'chats', 'create', 'money', 'account'].map((name) => ({ key: name, name }));
  render(<AppTabBar {...({ state: { index: 0, routes }, navigation: {} } as any)} />, { wrapper: wrap });
  for (const label of ['Events', 'Chats', 'Money', 'You', '2']) {
    expect(screen.getByText(label).props.maxFontSizeMultiplier).toBe(1.3);
  }
});

test('at the largest text size the answers and the host tiles keep their words', () => {
  dimensions.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 3.57 });
  render(
    <>
      <AnswerButtons theme="sunset" onAnswer={() => {}} />
      <ActionTiles tiles={[{ label: 'Manage', onPress: () => {} }]} />
    </>,
    { wrapper: wrap },
  );
  for (const label of ["I'm in", 'Maybe', "Can't go", 'Manage']) expect(screen.getByText(label).props.numberOfLines).toBeUndefined();
});
