// Activity, opened from the bell (#266). HOME-E13, HOME-E16, HOME-E18, HOME-E20 (mobile half).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import ActivityScreen from '@/app/activity';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { query } from '@/tests/components/support/query';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a) } }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockCanGoBack = true;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack, canGoBack: () => mockCanGoBack }),
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const mockRefresh = jest.fn();
jest.mock('@/hooks/useUnread', () => ({ useUnread: () => ({ refresh: mockRefresh, chats: 0, activity: 0 }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));

const note = (id: string, over: object = {}) => ({
  id, type: 'rsvp', event_id: 'e1', data: { status: 'yes', actor_name: 'Gary Guest', title: 'Sunday dinner' },
  read_at: null, created_at: new Date().toISOString(), ...over,
});

let mockUser: { id: string } | null;
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
let mine: object[] = [];
let event: object = {};
let notifications: object[] = [];
let updates: object[] = [];
let calls: unknown[][] = [];
const wire = () => mockFrom.mockImplementation((table: string) => (table === 'notifications'
  ? { select: () => query({ data: notifications }, calls), update: (v: object) => { updates.push(v); return query({}); } }
  : table === 'rsvps' ? { select: () => query({ data: mine }) }
  : { select: () => query({ data: [{ ...event, id: 'e1', title: 'Sunday dinner', theme: 'sunset', cover_image: null }] }) }));

beforeEach(() => {
  mockUser = { id: 'u-me' };
  mine = []; event = { kind: 'fixed', date: '2099-02-20T19:00:00+00:00' };
  notifications = []; updates = []; calls = []; mockCanGoBack = true;
  [mockRpc, mockFrom, mockPush, mockReplace, mockBack, mockRefresh].forEach((m) => m.mockReset());
  mockRpc.mockResolvedValue({});
  wire();
});

test('no items shows "Nothing yet" (HOME-E13)', async () => {
  render(<ActivityScreen />);
  expect(await screen.findByText('Nothing yet')).toBeTruthy();
  expect(screen.queryByText('Mark all read')).toBeNull();
});

test('a failed read shows the same empty state, no error (HOME-E13)', async () => {
  mockFrom.mockImplementation(() => ({ select: () => query({ data: null, error: { message: 'boom' } }) }));
  render(<ActivityScreen />);
  expect(await screen.findByText('Nothing yet')).toBeTruthy();
});

test('today and earlier are separate groups, each row says what happened', async () => {
  notifications = [note('n1'), note('n2', { type: 'rsvp', data: { status: 'no', actor_name: 'Bo Best', title: 'Sunday dinner' }, created_at: '2026-01-02T10:00:00', read_at: '2026-01-02T11:00:00' })];
  render(<ActivityScreen />);
  expect(await screen.findByText('Today')).toBeTruthy();
  expect(screen.getByText('Earlier')).toBeTruthy();
  expect(screen.getByLabelText('Unread')).toBeTruthy();
});

test('reads at most 60 items (HOME-E18)', async () => {
  render(<ActivityScreen />);
  await screen.findByText('Nothing yet');
  expect(calls).toContainEqual(['limit', 60]);
});

test('Mark all read clears the dots and tells the database', async () => {
  notifications = [note('n1'), note('n2')];
  render(<ActivityScreen />);
  fireEvent.press(await screen.findByText('Mark all read'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('mark_notifications_read'));
  expect(screen.queryByLabelText('Unread')).toBeNull();
  expect(screen.queryByText('Mark all read')).toBeNull();
  expect(mockRefresh).toHaveBeenCalled();
});

test('opening an unread row marks it read and goes to the event', async () => {
  notifications = [note('n1')];
  render(<ActivityScreen />);
  fireEvent.press(await screen.findByText(/is going to/));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/event/e1'));
  expect(updates.length).toBe(1);
  expect(screen.queryByLabelText('Unread')).toBeNull();
});

test('a row for a cancelled event is not tappable (nothing to open)', async () => {
  notifications = [note('n1', { type: 'event_cancelled', event_id: null, data: { actor_name: 'Hannah Host', title: 'Sunday dinner' } })];
  render(<ActivityScreen />);
  expect(await screen.findByText(/cancelled/)).toBeTruthy();
  fireEvent.press(screen.getByText(/cancelled/));
  expect(mockPush).not.toHaveBeenCalled();
});

describe('Back (HOME-E16, HOME-E21)', () => {
  test('goes back when there is history', async () => {
    render(<ActivityScreen />);
    fireEvent.press(await screen.findByLabelText('Back'));
    expect(mockBack).toHaveBeenCalled();
  });
  test('goes Home when there is no history', async () => {
    mockCanGoBack = false;
    render(<ActivityScreen />);
    fireEvent.press(await screen.findByLabelText('Back'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
  });
});

test('each row wears its kind\'s icon and names the event', async () => {
  notifications = [note('n1'), note('n2', { type: 'split_owed', data: { actor_name: 'Hana', title: 'Sunday dinner', amount_cents: 2000 } })];
  render(<ActivityScreen />);
  expect(await screen.findByTestId('kind-checkmark')).toBeTruthy();
  expect(screen.getByTestId('kind-receipt')).toBeTruthy();
  expect(screen.getAllByText(/^Sunday dinner · /)).toHaveLength(2);
});

test('an old row of a retired kind still shows instead of crashing', async () => {
  notifications = [note('n1', { type: 'wallet_paid', data: { actor_name: 'Gus', title: 'Sunday dinner' } })];
  render(<ActivityScreen />);
  expect(await screen.findByText(/Something changed at/)).toBeTruthy();
});

test('a moved event says the new date, with the old one underneath (SYS-H4)', async () => {
  notifications = [note('n1', { type: 'event_updated', data: {
    actor_name: 'Hana Host', title: 'Sunday dinner', changes: ['time'], date: '2027-02-20T19:00:00', old_date: '2027-02-12T19:00:00' } })];
  render(<ActivityScreen />);
  expect(await screen.findByText('Hana moved Sunday dinner to Sat 20 Feb, 7:00 PM')).toBeTruthy();
  expect(screen.getByText(/^It was Fri 12 Feb, 7:00 PM · /)).toBeTruthy();
});

describe('Answer on a new date (#581)', () => {
  const move = (id: string, date: string) => note(id, { type: 'event_updated', data: { actor_name: 'Hana Host', title: 'Sunday dinner', changes: ['time'], date, old_date: '2099-02-12T19:00:00Z' } });
  const both = () => [move('n2', '2099-02-20T19:00:00Z'), move('n1', '2099-02-15T19:00:00Z')];

  test('a reminder says so, and has the button too', async () => {
    const n = move('n3', '2099-02-20T19:00:00Z') as { data: object };
    notifications = [{ ...n, data: { ...n.data, reminder: true } }];
    mine = [{ event_id: 'e1', status: 'yes', answered_for: '2099-02-12T19:00:00Z' }];
    render(<ActivityScreen />);
    expect(await screen.findByText(/^Hana is waiting on your answer: Sunday dinner moved to/)).toBeTruthy();
    expect(screen.getByLabelText('Answer: Sunday dinner')).toBeTruthy();
  });

  test('a refresh reads nothing until it knows who you are, so the button is not lost', async () => {
    mockUser = null;
    notifications = both();
    mine = [{ event_id: 'e1', status: 'yes', answered_for: '2099-02-12T19:00:00Z' }];
    const { rerender } = render(<ActivityScreen />);
    expect(mockFrom).not.toHaveBeenCalled();
    mockUser = { id: 'u-me' };
    rerender(<ActivityScreen />);
    expect(await screen.findByLabelText('Answer: Sunday dinner')).toBeTruthy();
  });

  test('only the note with the date it is on now has the button, and it opens the event', async () => {
    notifications = both();
    mine = [{ event_id: 'e1', status: 'yes', answered_for: '2099-02-12T19:00:00Z' }];
    render(<ActivityScreen />);
    const buttons = await screen.findAllByLabelText('Answer: Sunday dinner');
    expect(buttons).toHaveLength(1);
    fireEvent.press(buttons[0]);
    expect(mockPush).toHaveBeenCalledWith('/event/e1');
  });

  test.each([['yes', null], ['no', null]])('gone once answered (%s)', async (status, answered_for) => {
    notifications = both();
    mine = [{ event_id: 'e1', status, answered_for }];
    render(<ActivityScreen />);
    expect(await screen.findAllByText(/^Hana moved/)).toHaveLength(2);
    expect(screen.queryByText('Answer')).toBeNull();
  });
});
