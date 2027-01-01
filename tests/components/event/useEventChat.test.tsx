// Sending from the chat composer. CHAT-E1, CHAT-E40.
import { useEventChat } from '@/hooks/useEventChat';
import { showAlert } from '@/lib/alert';
import { act, renderHook } from '@testing-library/react-native';

const mockInsert = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ insert: (row: unknown) => mockInsert(row) }) } }));
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn() }));
jest.mock('@/hooks/useUnread', () => ({ useUnread: () => ({ refresh: jest.fn() }) }));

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
