// Chats on a laptop (D7, #326): CHAT-H18 pick and switch, CHAT-H19 drafts, CHAT-E24 access, CHAT-E39.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import ChatsScreen from '@/app/(tabs)/chats';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { makeEvent, makeMessage, makeRsvp } from '@/tests/components/support/fixtures';
import { query } from '@/tests/components/support/query';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
jest.mock('@/components/ui/ImageLightbox', () => ({ __esModule: true, default: () => null }));
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: true, width: 1280, height: 800, contentWidth: 1216 }) }));
// Stable, as the real one is: a new function each render would refocus the page forever
const mockRefresh = jest.fn();
jest.mock('@/hooks/useUnread', () => ({ useUnread: () => ({ refresh: mockRefresh, chats: 0, activity: 0 }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
const mockUser = { id: 'u-me' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/lib/events', () => ({ ...jest.requireActual('@/lib/events'), withAddresses: async (e: unknown[]) => e }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/lib/upload', () => ({ uploadFile: jest.fn() }));
jest.mock('@/lib/payidPrompt', () => ({ offerPayidSetup: jest.fn() }));
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn(), confirmAction: jest.fn() }));
const mockPush = jest.fn();
let mockBlur: (() => void) | void;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => { const out = cb(); if (out) mockBlur = out; return out; }, [cb]),
}));
// Open Realtime channels by name, so a chat left behind shows up
const mockOpen = new Set<string>();
jest.mock('@/lib/realtime', () => ({
  freshChannel: (name: string) => { const c: any = { name, on: () => c, subscribe: () => { mockOpen.add(name); return c; } }; return c; },
}));
const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a),
    removeChannel: (c: { name: string }) => mockOpen.delete(c.name),
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  },
}));

const row = (event_id: string, title: string, unread = 0) => ({
  event_id, title, theme: 'sunset', cover_image: null, date: '2026-12-20T19:00:00',
  last_message: 'hi', last_sender_id: 'u-gary', last_sender_name: 'Gary', last_message_at: '2026-01-05T10:00:00', unread,
});
let chats: object[];
let status: string;
let eventError: object | null;
const reads: string[] = [];

beforeEach(() => {
  chats = [row('e1', 'Friday dinner', 2), row('e2', 'Board games')];
  status = 'yes'; eventError = null; reads.length = 0; mockOpen.clear(); mockBlur = undefined;
  [mockRpc, mockFrom, mockPush].forEach((m) => m.mockReset());
  mockRpc.mockImplementation(async (fn: string) => (fn === 'get_my_chats' ? { data: chats } : fn === 'get_guest_list' ? { data: [] } : { data: null, error: null }));
  mockFrom.mockImplementation((table: string) => ({
    select: () => {
      const calls: unknown[][] = [];
      const id = () => calls.find((c) => c[0] === 'eq')?.[2] as string;
      const result = () => {
        if (table === 'events') return eventError ? { data: null, error: eventError } : { data: makeEvent({ id: id(), title: id() === 'e1' ? 'Friday dinner' : 'Board games' }) };
        if (table === 'rsvps') return { data: makeRsvp({ status: status as 'yes' }) };
        if (table === 'chat_messages') { reads.push(id()); return { data: [makeMessage({ id: `m-${id()}`, content: `message in ${id()}` })] }; }
        return { data: null };
      };
      return query({ then: undefined, get data() { return result().data; }, get error() { return (result() as { error?: object }).error ?? null; } }, calls);
    },
  }));
});

const pick = async (title: string) => fireEvent.press(await screen.findByLabelText(new RegExp(`^${title}`)));
const box = () => screen.getByLabelText('Message');

test('with no chats there is one column and nothing to pick', async () => {
  chats = [];
  render(<ChatsScreen />);
  expect(await screen.findByText('No chats yet')).toBeTruthy();
  expect(screen.queryByText('Pick a chat')).toBeNull();
});

test('nothing is open, or marked read, until you pick a chat', async () => {
  render(<ChatsScreen />);
  expect(await screen.findByText('Pick a chat')).toBeTruthy();
  expect(mockRpc).not.toHaveBeenCalledWith('mark_chat_read', expect.anything());
  expect(mockOpen.size).toBe(0);
});

test('picking a chat opens it beside the list, marks it read and links to the event (CHAT-H18)', async () => {
  render(<ChatsScreen />);
  await pick('Friday dinner');
  expect(await screen.findByText('message in e1')).toBeTruthy();
  expect(mockRpc).toHaveBeenCalledWith('mark_chat_read', { p_event_id: 'e1' });
  expect(screen.queryByLabelText('Friday dinner, 2 unread')).toBeNull();
  expect(mockPush).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Open event'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/event/[id]', params: { id: 'e1' } });
});

test('switching chats drops the old messages and its Realtime channel (CHAT-H18)', async () => {
  render(<ChatsScreen />);
  await pick('Friday dinner');
  await screen.findByText('message in e1');
  expect(mockOpen).toContain('chat:e1');
  await pick('Board games');
  expect(await screen.findByText('message in e2')).toBeTruthy();
  expect(screen.queryByText('message in e1')).toBeNull();
  expect(mockOpen).not.toContain('chat:e1');
  expect(mockOpen).toContain('chat:e2');
});

test('each chat keeps its own half-typed message (CHAT-H19)', async () => {
  render(<ChatsScreen />);
  await pick('Friday dinner');
  await screen.findByText('message in e1');
  fireEvent.changeText(box(), 'running late');
  await pick('Board games');
  await screen.findByText('message in e2');
  expect(box().props.value).toBe('');
  await pick('Friday dinner');
  await screen.findByText('message in e1');
  expect(box().props.value).toBe('running late');
});

test.each(['invited', 'no', 'requested'])('a guest who is "%s" gets the lock screen and no messages (CHAT-E24)', async (s) => {
  status = s;
  render(<ChatsScreen />);
  await pick('Friday dinner');
  expect(await screen.findByText('Chat is for people who are coming')).toBeTruthy();
  expect(screen.queryByLabelText('Message')).toBeNull();
  expect(reads).toEqual([]);
  expect(mockRpc).not.toHaveBeenCalledWith('mark_chat_read', expect.anything());
});

test('a chat whose event cannot load says so (CHAT-E39)', async () => {
  eventError = { message: 'Failed to fetch' };
  render(<ChatsScreen />);
  await pick('Friday dinner');
  expect(await screen.findByText("Couldn't load this chat")).toBeTruthy();
});

test('leaving the page stops listening, so a hidden chat marks nothing read', async () => {
  render(<ChatsScreen />);
  await pick('Friday dinner');
  await screen.findByText('message in e1');
  act(() => { mockBlur?.(); });
  await waitFor(() => expect(mockOpen).not.toContain('chat:e1'));
});
