import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, ScrollView, Text } from 'react-native';
import Screen from '@/components/ui/Screen';
import TabScreen, { useTopInset } from '@/components/ui/TabScreen';
import Confetti from '@/components/ui/Confetti';
import DialogHost from '@/components/ui/DialogHost';
import { closeDialog, confirmAction, showAlert } from '@/lib/alert';
import { TestTheme } from './theme';

let mockWide = false;
let mockTop = 0;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: mockTop, bottom: 20, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), select: jest.fn() } }));

beforeEach(() => { mockWide = false; mockTop = 0; });

describe.each(['light', 'dark'] as const)('%s page primitives', (name) => {
  const wrap = ({ children }: { children: React.ReactNode }) => <TestTheme name={name}>{children}</TestTheme>;

  test('Screen renders content with an optional event glow', () => {
    render(<Screen maxWidth={1440} glow={{ theme: 'ocean' }}><Text>Page</Text></Screen>, { wrapper: wrap });
    expect(screen.getByText('Page')).toBeTruthy();
  });

  test.each([false, true])('TabScreen renders at wide=%s and forwards scrolling', (wide) => {
    mockWide = wide; const onScroll = jest.fn();
    render(<TabScreen keyboardAvoiding withTabBar={false} onScroll={onScroll} glow={{ theme: 'ocean' }}><Text>Tab content</Text></TabScreen>, { wrapper: wrap });
    const event = { nativeEvent: { contentOffset: { y: 10 } } };
    fireEvent.scroll(screen.UNSAFE_getByType(ScrollView), event);
    expect(onScroll).toHaveBeenCalledWith(event); expect(screen.getByText('Tab content')).toBeTruthy();
  });

  test('Confetti is absent without a burst and mounts when requested', () => {
    const view = render(<Confetti burstKey={0} />, { wrapper: wrap });
    expect(screen.toJSON()).toEqual(expect.objectContaining({ props: expect.objectContaining({ testID: 'active-theme' }) }));
    view.rerender(<Confetti burstKey={1} colors={['#FFFFFF']} />);
    expect(screen.toJSON()).toHaveLength(2);
  });

  test('DialogHost queues messages and resolves cancellation and confirmation', async () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    // DialogHost registers browser key listeners on web.
    const add = jest.fn(); const remove = jest.fn();
    const originalWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { addEventListener: add, removeEventListener: remove } });

    try {
      render(<DialogHost />, { wrapper: wrap });
      act(() => { showAlert('Error', 'TypeError: Failed to fetch'); showAlert('Saved', 'All done'); });
      expect(screen.getByText(/Check your connection/)).toBeTruthy();
      fireEvent.press(screen.getByText('OK')); expect(screen.getByText('All done')).toBeTruthy();
      fireEvent.press(screen.getByText('OK'));
      let answer: Promise<boolean> = Promise.resolve(true);
      act(() => { answer = confirmAction('Remove?', 'This cannot be undone', 'Remove', true); });
      fireEvent.press(screen.getByText('Cancel')); await expect(answer).resolves.toBe(false);
      act(() => { answer = confirmAction('Continue?', 'Ready', 'Continue'); });
      fireEvent.press(screen.getByText('Continue')); await expect(answer).resolves.toBe(true);
    } finally {
      act(() => { for (let id = 1; id < 30; id++) closeDialog(id, false); });
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
      Object.defineProperty(Platform, 'OS', { configurable: true, value: original });
    }
  });
});

function Inset() { return <Text>{useTopInset()}</Text>; }
test.each([[0, 0], [20, 28], [44, 44], [59, 53]])('top inset %i leaves the expected content space', (top, expected) => {
  mockTop = top; render(<Inset />); expect(screen.getByText(String(expected))).toBeTruthy();
});

/* eslint-disable @typescript-eslint/no-require-imports -- extend the official animation mock locally */
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
/* eslint-enable @typescript-eslint/no-require-imports */
