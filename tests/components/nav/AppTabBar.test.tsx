// Navigation (J1, #315): phone Events · Chats · + · Money · You, desktop Events · Chats · Money · Photos · Activity.
// Flow rows: HOME-H11 (hide on scroll), HOME-H5 (phone bar), HOME-H6 (desktop bar), HOME-H7 (Money from the bar), HOME-H5 (unread badge).
import AppTabBar, { WithTopBar } from '@/components/nav/AppTabBar';
import TabScreen from '@/components/ui/TabScreen';
import { barHiddenAfter, useTabBarHidden } from '@/hooks/useTabBarSpace';
import { TestTheme } from '@/tests/components/ui/theme';
import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

let mockWide = false;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }) }));
const mockPush = jest.fn();
const mockNavigate = jest.fn();
let mockPath = '/';
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
  usePathname: () => mockPath,
}));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ profile: { full_name: 'Pat Payer', avatar_url: null }, user: { id: 'u1' } }) }));
let mockUnread = { chats: 0, activity: 0 };
jest.mock('@/hooks/useUnread', () => ({ useUnread: () => mockUnread }));

const NAMES = ['home', 'chats', 'create', 'money', 'photos', 'account'];
const bar = (active = 'home') => {
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  const navigation = { emit, navigate: jest.fn() };
  const state = { index: NAMES.indexOf(active), routes: NAMES.map((name) => ({ key: `${name}-key`, name })) };
  // The navigator's own props: only the parts the bar reads
  return { navigation, props: { state, navigation } as unknown as Parameters<typeof AppTabBar>[0] };
};
const tabNames = () => screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel as string);

beforeEach(() => { mockWide = false; mockPath = '/'; mockUnread = { chats: 0, activity: 0 }; [mockPush, mockNavigate].forEach((m) => m.mockClear()); });

describe.each(['light', 'dark'] as const)('%s navigation', (name) => {
  const wrap = ({ children }: { children: React.ReactNode }) => <TestTheme name={name}>{children}</TestTheme>;

  test('HOME-H5: the phone bar is Events · Chats · + · Money · You, with no Photos', () => {
    const { props } = bar();
    render(<AppTabBar {...props} />, { wrapper: wrap });
    expect(tabNames()).toEqual(['Events', 'Chats', 'Money', 'You']);
    expect(screen.getByLabelText('Create event')).toBeTruthy();
    expect(screen.queryByLabelText('Photos')).toBeNull();
    expect(screen.queryByText('Bills')).toBeNull();
  });

  test('HOME-H5: nothing shows through the bar (#406)', () => {
    const { props } = bar();
    render(<AppTabBar {...props} />, { wrapper: wrap });
    // iPhone has no blur behind the bar, so its fill has to be solid: a six-digit colour has no alpha
    const [fill] = screen.getByTestId('bottom-bar').findAllByProps({ accessibilityRole: 'tablist' });
    expect(StyleSheet.flatten(fill.props.style).backgroundColor).toMatch(/^#[0-9A-F]{6}$/i);
  });

  test('PHO-H2: phones get no bar on Photos, desktop keeps the top bar', () => {
    const { props } = bar('photos');
    const view = render(<AppTabBar {...props} />, { wrapper: wrap });
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    mockWide = true;
    view.rerender(<AppTabBar {...props} />);
    expect(screen.getByRole('tab', { name: 'Photos' })).toBeTruthy();
  });

  test('HOME-H5: the selected phone tab says so to VoiceOver', () => {
    const { props } = bar('money');
    render(<AppTabBar {...props} />, { wrapper: wrap });
    expect(screen.getByRole('tab', { name: 'Money' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole('tab', { name: 'Events' }).props.accessibilityState).toMatchObject({ selected: false });
  });

  test('HOME-H7: tapping Money on a phone goes to the Money tab; tapping the current tab does nothing', () => {
    const { props, navigation } = bar('home');
    render(<AppTabBar {...props} />, { wrapper: wrap });
    fireEvent.press(screen.getByRole('tab', { name: 'Money' }));
    expect(navigation.emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'tabPress', target: 'money-key' }));
    expect(navigation.navigate).toHaveBeenCalledWith('money');
    navigation.navigate.mockClear();
    fireEvent.press(screen.getByRole('tab', { name: 'Events' }));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  test('HOME-H5: the + button opens Create from the phone bar', () => {
    const { props, navigation } = bar('home');
    render(<AppTabBar {...props} />, { wrapper: wrap });
    fireEvent.press(screen.getByLabelText('Create event'));
    expect(navigation.navigate).toHaveBeenCalledWith('create');
  });

  test('HOME-H5: unread chats show on the Chats tab and in its label', () => {
    mockUnread = { chats: 12, activity: 0 };
    const { props } = bar();
    render(<AppTabBar {...props} />, { wrapper: wrap });
    expect(screen.getByRole('tab', { name: 'Chats, 12 unread' })).toBeTruthy();
    expect(screen.getByText('9+')).toBeTruthy();
  });

  test('HOME-H6: the desktop bar is Events · Chats · Money · Photos · Activity, then You', () => {
    mockWide = true;
    const { props } = bar();
    render(<AppTabBar {...props} />, { wrapper: wrap });
    expect(tabNames()).toEqual(['Events', 'Chats', 'Money', 'Photos', 'Activity', 'You']);
    expect(screen.queryByText('Bills')).toBeNull();
    expect(screen.getByLabelText('Create event')).toBeTruthy();
  });

  test('HOME-H6: on desktop Money and Photos switch tab, and Activity is pushed on top', () => {
    mockWide = true;
    mockUnread = { chats: 0, activity: 3 };
    const { props, navigation } = bar('home');
    render(<AppTabBar {...props} />, { wrapper: wrap });
    fireEvent.press(screen.getByRole('tab', { name: 'Money' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('money');
    fireEvent.press(screen.getByRole('tab', { name: 'Photos' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('photos');
    fireEvent.press(screen.getByRole('tab', { name: 'Activity, 3 unread' }));
    expect(mockPush).toHaveBeenCalledWith('/activity');
  });

  test('HOME-H6: outside the tabs, desktop gets the same bar and Money goes to the Money tab', () => {
    mockWide = true;
    mockPath = '/event/manage/e1';
    render(<WithTopBar><Text>An event page</Text></WithTopBar>, { wrapper: wrap });
    expect(screen.getByText('An event page')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Events' }).props.accessibilityState).toMatchObject({ selected: true });
    fireEvent.press(screen.getByRole('tab', { name: 'Money' }));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/money');
    fireEvent.press(screen.getByRole('tab', { name: 'Photos' }));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/photos');
  });

  test('the event page draws its own top bar, so WithTopBar stays out of the way (#394)', () => {
    mockWide = true;
    mockPath = '/event/e1';
    render(<WithTopBar><Text>An event page</Text></WithTopBar>, { wrapper: wrap });
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });

  test('HOME-H5: outside the tabs, phones get no bar from WithTopBar', () => {
    render(<WithTopBar><Text>An event page</Text></WithTopBar>, { wrapper: wrap });
    expect(screen.getByText('An event page')).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });
});

test('HOME-H11: scrolling down hides the bar, scrolling up or reaching the top brings it back', () => {
  expect(barHiddenAfter(100, 140, 1000)).toBe(true);
  expect(barHiddenAfter(400, 380, 1000)).toBe(false);
  expect(barHiddenAfter(100, 20, 1000)).toBe(false); // near the top
  expect(barHiddenAfter(400, 404, 1000)).toBeNull(); // too small to mean anything
  expect(barHiddenAfter(1000, 1040, 1000)).toBeNull(); // bounce past the end
  expect(barHiddenAfter(0, 80, -200)).toBeNull(); // a page too short to scroll
});

test('HOME-H11: a tab page reports its scrolling to the bar, and leaving it shows the bar again', () => {
  const wrap = ({ children }: { children: React.ReactNode }) => <TestTheme name="light">{children}</TestTheme>;
  const scrollTo = (y: number) => fireEvent.scroll(screen.getByText('Rows'), {
    nativeEvent: { contentOffset: { y }, contentSize: { height: 2000 }, layoutMeasurement: { height: 800 } },
  });
  const { result } = renderHook(() => useTabBarHidden());
  const page = render(<TabScreen><Text>Rows</Text></TabScreen>, { wrapper: wrap });
  scrollTo(300);
  expect(result.current).toBe(true);
  scrollTo(250);
  expect(result.current).toBe(false);
  scrollTo(400);
  page.unmount();
  expect(result.current).toBe(false);
});
