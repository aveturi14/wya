// The Chats tab (#266). CHAT-E22 (no chats), CHAT-E23 (read fails), rows, unread, opening a chat.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import ChatsScreen from '@/app/(tabs)/chats';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Themes } from '@/constants/theme';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]) }));
// A stable object: the pages refetch when `user` changes identity
const mockUser = { id: 'u-me' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
const mockRefresh = jest.fn();
jest.mock('@/hooks/useUnread', () => ({ useUnread: () => ({ refresh: mockRefresh, chats: 0, activity: 0 }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));

const chat = (over: object = {}) => ({
  event_id: 'e1', title: 'Sunday dinner', theme: 'sunset', cover_image: null, date: '2026-12-20T19:00:00',
  last_message: 'See you there', last_sender_id: 'u-gary', last_sender_name: 'Gary Guest', last_message_at: '2026-01-05T10:00:00', unread: 0, ...over,
});

beforeEach(() => { mockRpc.mockReset(); mockPush.mockReset(); mockRefresh.mockReset(); });

test('no chats shows the empty state (CHAT-E22)', async () => {
  mockRpc.mockResolvedValue({ data: [] });
  render(<ChatsScreen />);
  expect(await screen.findByText('No chats yet')).toBeTruthy();
  expect(screen.getByText(/Each event you host, or say Going or Maybe to/)).toBeTruthy();
});

test('a failed read says so with Try again, not "No chats yet" (CHAT-E23)', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
  render(<ChatsScreen />);
  expect(await screen.findByText("Couldn't load your chats")).toBeTruthy();
  expect(screen.queryByText('No chats yet')).toBeNull();
});

test('Try again reloads the chats (CHAT-E23)', async () => {
  mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
  render(<ChatsScreen />);
  await screen.findByText("Couldn't load your chats");
  mockRpc.mockResolvedValue({ data: [chat()] });
  fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Sunday dinner')).toBeTruthy();
  expect(screen.queryByText("Couldn't load your chats")).toBeNull();
});

test('a row shows the title, the sender\'s first name and the last message', async () => {
  mockRpc.mockResolvedValue({ data: [chat()] });
  render(<ChatsScreen />);
  expect(await screen.findByText('Sunday dinner')).toBeTruthy();
  expect(screen.getByText('Gary: See you there')).toBeTruthy();
  expect(screen.getByText('Jan 5')).toBeTruthy();
});

test('your own last message says "You"', async () => {
  mockRpc.mockResolvedValue({ data: [chat({ last_sender_id: 'u-me', last_message: 'On my way' })] });
  render(<ChatsScreen />);
  expect(await screen.findByText('You: On my way')).toBeTruthy();
});

test('a chat with no messages invites a hello and shows no time', async () => {
  mockRpc.mockResolvedValue({ data: [chat({ last_message: null, last_message_at: null, last_sender_id: null, last_sender_name: null })] });
  render(<ChatsScreen />);
  expect(await screen.findByText('No messages yet. Say hi!')).toBeTruthy();
});

test('unread shows a count in the label and a badge, capped at 9+', async () => {
  mockRpc.mockResolvedValue({ data: [chat({ unread: 3 }), chat({ event_id: 'e2', title: 'Pub', unread: 12 })] });
  render(<ChatsScreen />);
  expect(await screen.findByLabelText('Sunday dinner, 3 unread')).toBeTruthy();
  expect(screen.getByText('3')).toBeTruthy();
  expect(screen.getByText('9+')).toBeTruthy();
});

test('tapping a chat opens that event on its chat tab', async () => {
  mockRpc.mockResolvedValue({ data: [chat()] });
  render(<ChatsScreen />);
  fireEvent.press(await screen.findByLabelText('Sunday dinner'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/event/[id]', params: { id: 'e1', tab: 'chat' } });
});

test('loading the list also refreshes the tab badges', async () => {
  mockRpc.mockResolvedValue({ data: [] });
  render(<ChatsScreen />);
  await screen.findByText('No chats yet');
  expect(mockRefresh).toHaveBeenCalled();
});

test('the unread badge is ink on pink, and a read chat has none', async () => {
  mockRpc.mockResolvedValue({ data: [chat({ unread: 3 }), chat({ event_id: 'e2', title: 'Pub', unread: 0 })] });
  render(<ChatsScreen />);
  const count = await screen.findByText('3');
  expect(StyleSheet.flatten(count.props.style).color).toBe(Themes.light.colors.onSecondary);
  expect(StyleSheet.flatten(count.parent?.parent?.props.style).backgroundColor).toBe(Themes.light.colors.secondary);
  expect(screen.queryByText('0')).toBeNull();
});

test('search narrows the list by event name', async () => {
  mockRpc.mockResolvedValue({ data: [chat(), chat({ event_id: 'e2', title: 'Pub quiz' })] });
  render(<ChatsScreen />);
  fireEvent.changeText(await screen.findByLabelText('Search chats'), 'pub');
  expect(screen.getByText('Pub quiz')).toBeTruthy();
  expect(screen.queryByText('Sunday dinner')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Search chats'), 'zzz');
  expect(screen.getByText('No chats match.')).toBeTruthy();
});
