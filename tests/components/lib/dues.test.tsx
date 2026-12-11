import { isOpenDue, isSettledDue, sumDues, useDues } from '@/lib/dues';
import { renderHook, waitFor } from '@testing-library/react-native';
import { due } from '@/tests/components/support/fixtures';

const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a) } }));
/* eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('expo-router', () => ({ useFocusEffect: (cb: () => void) => { require('react').useEffect(cb, [cb]); } }));

// supabase.from('obligations').select().eq().is().or() resolves to the unconfirmed rows
const unconfirmed = (result: { data: unknown; error: unknown }) =>
  mockFrom.mockReturnValue({ select: () => ({ eq: () => ({ is: () => ({ or: () => Promise.resolve(result) }) }) }) });

beforeEach(() => { mockRpc.mockReset(); mockFrom.mockReset(); });

test.each([
  ['owed', true, false], ['disputed', true, false], ['excuse_pending', true, false],
  ['paid', false, true], ['waived', false, true], ['pending', false, false], ['awaiting', false, false],
] as const)('PAY-H3 a due that is %s: open=%s settled=%s', (state, open, settled) => {
  expect(isOpenDue(due({ state }))).toBe(open);
  expect(isSettledDue(due({ state }))).toBe(settled);
});

test('PAY-H3 totals count open dues by direction and keep pending bills apart', () => {
  const t = sumDues([
    due({ direction: 'owe', state: 'owed', amount_cents: 1000 }),
    due({ direction: 'owe', state: 'disputed', amount_cents: 250 }),
    due({ direction: 'owe', state: 'paid', amount_cents: 9999 }),
    due({ direction: 'owe', state: 'pending', amount_cents: 400 }),
    due({ direction: 'owed', state: 'excuse_pending', amount_cents: 700 }),
    due({ direction: 'owed', state: 'pending', amount_cents: 50 }),
    due({ direction: 'owed', state: 'waived', amount_cents: 5000 }),
  ]);
  expect(t).toEqual({ owe: 1250, owed: 700, pendingOwe: 400, pendingOwed: 50 });
});

test('PAY-H3 totals of nothing are zero', () => {
  expect(sumDues([])).toEqual({ owe: 0, owed: 0, pendingOwe: 0, pendingOwed: 0 });
});

test('PAY-H3 a reported payment the payee has not confirmed shows as awaiting', async () => {
  mockRpc.mockResolvedValue({ data: [due({ state: 'paid', obligation_id: 'o1' }), due({ key: 'k2', state: 'paid', obligation_id: 'o2' })], error: null });
  unconfirmed({ data: [{ id: 'o1' }], error: null });
  const { result } = renderHook(() => useDues('e1'));
  await waitFor(() => expect(result.current.dues).not.toBeNull());
  expect(result.current.dues!.map((d) => d.state)).toEqual(['awaiting', 'paid']);
  expect(mockRpc).toHaveBeenCalledWith('get_my_dues', { p_event_id: 'e1' });
});

test('PAY-H3 with no event id it asks for every event', async () => {
  mockRpc.mockResolvedValue({ data: [], error: null });
  unconfirmed({ data: [], error: null });
  renderHook(() => useDues());
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_my_dues', {}));
});

// PAY-E8 is a possible bug (docs/flows/dues.md): a failed first load looks like "all square"
test('PAY-E8 a failed first load gives an empty list', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
  unconfirmed({ data: null, error: null });
  const { result } = renderHook(() => useDues());
  await waitFor(() => expect(result.current.dues).toEqual([]));
});
