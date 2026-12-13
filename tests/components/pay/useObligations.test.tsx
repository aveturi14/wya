import { useObligations } from '@/hooks/useObligations';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useEffect as mockUseEffect } from 'react';

let mockUser = { id: 'payer' };
const mockRpc = jest.fn();
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => (() => void) | void) => mockUseEffect(effect, [effect]),
}));

beforeEach(() => {
  mockUser = { id: 'payer' };
  mockRpc.mockReset();
});

test('an older response cannot restore a payable state after a newer refresh sees the payment', async () => {
  let finishFirst!: () => void;
  mockRpc.mockImplementationOnce(() => new Promise((resolve) => {
    finishFirst = () => resolve({ data: [{ status: 'owed' }], error: null });
  }));
  mockRpc.mockResolvedValueOnce({ data: [{ status: 'paid' }], error: null });
  const { result } = renderHook(useObligations);
  expect(result.current.loaded).toBe(false);
  await act(() => result.current.reload());
  expect(result.current.obligations).toEqual([{ status: 'paid' }]);
  await act(async () => { finishFirst(); });
  expect(result.current.obligations).toEqual([{ status: 'paid' }]);
});

test('a retry clears the failure and a switched account starts without the previous account’s payments', async () => {
  mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
  mockRpc.mockResolvedValueOnce({ data: [{ id: 'private-debt' }], error: null });
  mockRpc.mockImplementationOnce(() => new Promise(() => {}));
  const { result, rerender } = renderHook(useObligations);
  await waitFor(() => expect(result.current.error).toEqual({ message: 'offline' }));
  await act(() => result.current.reload());
  expect(result.current.error).toBeNull();
  expect(result.current.obligations).toEqual([{ id: 'private-debt' }]);

  mockUser = { id: 'new-payer' };
  rerender({});
  expect(result.current.obligations).toEqual([]);
  expect(result.current.loaded).toBe(false);
});
