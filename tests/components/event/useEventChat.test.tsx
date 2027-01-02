// Sending from the chat composer, and loading the messages. CHAT-E1, CHAT-E40, #597.
import { useEventChat } from '@/hooks/useEventChat';
import { showAlert } from '@/lib/alert';
import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockInsert = jest.fn();
const mockRpc = jest.fn();
const mockList = jest.fn(); // what a read of the messages answers
const mockOne = jest.fn(); // the read of one message that arrived live
const mockRead = { order: jest.fn(), limit: jest.fn() };
const mockLive: { handlers: Record<string, (p: any) => void>; status?: (s: string) => void } = { handlers: {} };
jest.mock('@/lib/supabase', () => {
  const chain = {
    insert: (row: unknown) => mockInsert(row),
    select: () => chain,
    eq: () => chain,
    order: (...a: unknown[]) => { mockRead.order(...a); return chain; },
    limit: (n: number) => { mockRead.limit(n); return mockList(); },
    single: () => mockOne(),
  };
  const channel = {
    on: (type: string, filter: { event?: string; table?: string }, cb: (p: any) => void) => {
      mockLive.handlers[type === 'system' ? 'system' : `${filter.event} ${filter.table}`] = cb;
      return channel;
    },
    subscribe: (cb: (s: string) => void) => { mockLive.status = cb; return channel; },
  };
  return { supabase: { from: () => chain, rpc: (...a: unknown[]) => mockRpc(...a), channel: () => channel, removeChannel: jest.fn() } };
});
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn() }));
// One object: a new refresh every render would re-subscribe forever
jest.mock('@/hooks/useUnread', () => { const unread = { refresh: jest.fn() }; return { useUnread: () => unread }; });

test.each([
  ['rate_limited', "You're doing that a lot. Try again a bit later."],
  ['too_long', 'That message is too long. Keep it under 4,000 characters.'],
])('a message refused as %s says why and stays in the box (CHAT-E40)', async (hint, message) => {
  mockInsert.mockResolvedValue({ error: { code: 'P0001', hint, message } });
  const { result } = renderHook(() => useEventChat({ id: 'e1', userId: 'u1', isHost: false, active: false }));
  act(() => result.current.setDraft('see you there'));
  await act(() => result.current.send());
  expect(showAlert).toHaveBeenCalledWith('Could not send', message);
  expect(result.current.draft).toBe('see you there');
});

test('a message with a word that is not allowed stays in the box, with no pop-up (CHAT-E50)', async () => {
  jest.mocked(showAlert).mockClear();
  mockInsert.mockResolvedValue({ error: { code: 'P0001', hint: 'blocked_word', message: 'blocked_word' } });
  const { result } = renderHook(() => useEventChat({ id: 'e1', userId: 'u1', isHost: false, active: false }));
  act(() => result.current.setDraft('a rude word'));
  await act(() => result.current.send());
  expect(result.current.notSent).toBe(true);
  expect(result.current.draft).toBe('a rude word');
  expect(showAlert).not.toHaveBeenCalled();
  act(() => result.current.setDraft('a kind word'));
  expect(result.current.notSent).toBe(false);
});

const quiet = () => renderHook(() => useEventChat({ id: 'e1', userId: 'u1', isHost: false, active: false }));

test('a second tap on Send while the first is going posts once, and Send works again afterwards (#597)', async () => {
  let answer!: (r: object) => void;
  mockInsert.mockReset().mockReturnValue(new Promise((r) => { answer = r; }));
  const { result } = quiet();
  act(() => result.current.setDraft('once'));
  let sends!: Promise<unknown>;
  // Both taps land before anything re-renders
  act(() => { sends = Promise.all([result.current.send(), result.current.send()]); });
  expect(mockInsert).toHaveBeenCalledTimes(1);
  expect(result.current.sending).toBe(true);
  await act(async () => { answer({ error: { message: 'Failed to fetch' } }); await sends; });
  expect(result.current.sending).toBe(false);
  mockInsert.mockResolvedValue({ error: null });
  await act(() => result.current.send());
  expect(mockInsert).toHaveBeenCalledTimes(2);
  expect(result.current.draft).toBe('');
});

test.each([
  ['goes through', null, 'and another'],
  ['fails', { message: 'Failed to fetch' }, 'first\nand another'],
])('what you type while a message is sending is kept when it %s (#597)', async (_, error, left) => {
  let answer!: (r: object) => void;
  mockInsert.mockReset().mockReturnValue(new Promise((r) => { answer = r; }));
  const drafts = new Map<string, string>();
  const { result } = renderHook(() => useEventChat({ id: 'e1', userId: 'u1', isHost: false, active: false, drafts }));
  act(() => result.current.setDraft('first'));
  let sent!: Promise<unknown>;
  act(() => { sent = result.current.send(); });
  expect(result.current.draft).toBe('');
  act(() => result.current.setDraft('and another'));
  await act(async () => { answer({ error }); await sent; });
  expect(result.current.draft).toBe(left);
  expect(drafts.get('e1')).toBe(left);
});

const msg = (id: string, minute: number) => ({ id, created_at: `2026-12-10T10:0${minute}:00+00:00` });
const ids = (r: { current: { messages: { id: string }[] } }) => r.current.messages.map((m) => m.id);
const open = () => renderHook(() => useEventChat({ id: 'e1', userId: 'u1', isHost: false, active: true }));

test('reads the newest messages and shows them oldest first (#597)', async () => {
  mockList.mockReset().mockResolvedValue({ data: [msg('b', 2), msg('a', 1)] });
  const { result } = open();
  await waitFor(() => expect(ids(result)).toEqual(['a', 'b']));
  expect(mockRead.order).toHaveBeenCalledWith('created_at', { ascending: false });
  expect(mockRead.limit).toHaveBeenCalledWith(1000);
});

test('reads again once the live connection is back, without doubling anything (#597)', async () => {
  mockList.mockReset().mockResolvedValue({ data: [msg('a', 1)] });
  const { result } = open();
  await waitFor(() => expect(ids(result)).toEqual(['a']));
  const ready = () => act(async () => {
    mockLive.status!('SUBSCRIBED');
    mockLive.handlers.system({ extension: 'postgres_changes', status: 'ok' });
  });
  await ready();
  expect(mockList).toHaveBeenCalledTimes(1);

  mockList.mockResolvedValue({ data: [msg('b', 2), msg('a', 1)] });
  act(() => mockLive.status!('CHANNEL_ERROR'));
  await ready();
  expect(ids(result)).toEqual(['a', 'b']);
  // The live insert for a message the read already brought
  mockOne.mockResolvedValue({ data: msg('b', 2) });
  await act(async () => mockLive.handlers['INSERT chat_messages']({ new: { id: 'b' } }));
  expect(ids(result)).toEqual(['a', 'b']);
});

test('a failed read says so, keeps what is loaded, and clears once a read works (#597)', async () => {
  mockList.mockReset().mockResolvedValue({ data: null, error: { message: 'boom' } });
  const { result } = open();
  await waitFor(() => expect(result.current.loadError).toBeTruthy());
  mockList.mockResolvedValue({ data: [msg('a', 1)] });
  await act(() => result.current.reload());
  expect(result.current.loadError).toBeNull();
  mockList.mockResolvedValue({ data: null, error: { message: 'boom' } });
  await act(() => result.current.reload());
  expect(ids(result)).toEqual(['a']);
});

test('what you type while a poll is starting is kept (#597)', async () => {
  let answer!: (r: object) => void;
  mockRpc.mockReturnValue(new Promise((r) => { answer = r; }));
  const { result } = quiet();
  act(() => result.current.setDraft('/poll Where? | Pizza | Sushi'));
  let sent!: Promise<unknown>;
  act(() => { sent = result.current.send(); });
  act(() => result.current.setDraft('next thought'));
  await act(async () => { answer({ error: null }); await sent; });
  expect(result.current.draft).toBe('next thought');
});

test.each([
  ['finds nothing', { data: [] }],
  ['fails', { data: null, error: { message: 'boom' } }],
])('is not loaded until the first read %s, and not for the next event until its own (#597)', async (_, answer) => {
  let back!: (r: object) => void;
  mockList.mockReset().mockReturnValue(new Promise((r) => { back = r; }));
  const { result, rerender } = renderHook((id: string) => useEventChat({ id, userId: 'u1', isHost: false, active: true }), { initialProps: 'e1' });
  expect(result.current.loaded).toBe(false);
  await act(async () => back(answer));
  expect(result.current.loaded).toBe(true);
  mockList.mockReturnValue(new Promise(() => {}));
  rerender('e2');
  expect(result.current.loaded).toBe(false);
});
