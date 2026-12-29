import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useAlbum } from '@/hooks/useAlbum';
import { album, urls } from '@/tests/components/support/fixtures';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
jest.mock('@/lib/album', () => ({ signUrls: async () => jest.requireActual('@/tests/components/support/fixtures').urls }));
jest.mock('expo-router', () => ({ useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]) }));

async function loaded() {
  mockRpc.mockResolvedValueOnce({ data: album, error: null });
  const hook = renderHook(() => useAlbum('event', false));
  await waitFor(() => expect(hook.result.current.urls).toEqual(urls));
  return hook.result;
}

test('PHO-E17 a refused refetch clears the photos and links', async () => {
  const result = await loaded();
  mockRpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Not found' } });
  await act(async () => { await result.current.reload(); });
  expect(result.current.album).toBeNull();
  expect(result.current.urls).toEqual({});
  expect(result.current.error).toBe('Not found');
});

test('PHO-E17 a network failure keeps the photos showing', async () => {
  const result = await loaded();
  mockRpc.mockResolvedValueOnce({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } });
  await act(async () => { await result.current.reload(); });
  expect(result.current.album).toEqual(album);
  expect(result.current.urls).toEqual(urls);
});
