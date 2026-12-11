// "Find a time" on an open event (#266). CRT-E28, CRT-E29, EVT-H (open events), 8.7.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import OpenEventSlots from '@/components/OpenEventSlots';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
jest.mock('expo-router', () => ({ useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]) }));

const slot = (id: string, startsAt: string, over: object = {}) => ({
  slot_id: id, starts_at: startsAt, ends_at: null, label: null, yes: 0, maybe: 0, no: 0, rank: 2, answers: [], ...over,
});
const sat = slot('s1', '2026-12-19T18:00:00', { label: 'Pub first', yes: 2, maybe: 1, no: 0, rank: 1, answers: [
  { user_id: 'me', answer: 'yes' }, { user_id: 'a', answer: 'yes' }, { user_id: 'b', answer: 'maybe' },
] });
const sun = slot('s2', '2026-12-20T12:00:00', { yes: 0, maybe: 1, no: 1, answers: [{ user_id: 'a', answer: 'no' }, { user_id: 'b', answer: 'maybe' }] });

const names: Record<string, string> = { a: 'Ann', b: 'Bo' };
const setup = async (data: object[] | null, over: { isHost?: boolean } = {}) => {
  mockRpc.mockImplementation(async (fn: string) => (fn === 'get_slot_summary' ? { data } : { error: null }));
  const onLocked = jest.fn();
  render(<OpenEventSlots eventId="e1" isHost={!!over.isHost} myId="me" nameOf={(id) => (id ? names[id] ?? null : null)} onLocked={onLocked} />);
  await waitFor(() => expect(screen.queryByText('Find a time')).toBeTruthy());
  return onLocked;
};

beforeEach(() => { mockRpc.mockReset(); mockShowAlert.mockReset(); mockConfirm.mockReset(); });

test('a guest sees the times, counts, who can make it, and "Best so far" on the top one', async () => {
  await setup([sat, sun]);
  expect(screen.getByText('Mark every time you could make. The host picks one.')).toBeTruthy();
  expect(screen.getByText('Sat 19 Dec · 6:00 PM')).toBeTruthy();
  expect(screen.getByText('Pub first')).toBeTruthy();
  expect(screen.getByText(/2 can · 1 maybe · 0 can't · You, Ann/)).toBeTruthy();
  expect(screen.getAllByText('Best so far').length).toBe(1);
  expect(screen.queryByText('Lock it in')).toBeNull();
});

test('no "Best so far" when nobody can make the top time', async () => {
  await setup([slot('s1', '2026-12-19T18:00:00', { rank: 1, yes: 0 })]);
  expect(screen.queryByText('Best so far')).toBeNull();
});

test('no times yet shows its line (CRT-E28)', async () => {
  await setup([]);
  expect(screen.getByText('No times yet.')).toBeTruthy();
});

test('a failed summary read says so with Try again, not "No times yet" (CRT-E29)', async () => {
  mockRpc.mockImplementation(async () => ({ data: null, error: { message: 'down' } }));
  render(<OpenEventSlots eventId="e1" isHost={false} myId="me" nameOf={() => null} onLocked={jest.fn()} />);
  expect(await screen.findByText("Couldn't load the times")).toBeTruthy();
  expect(screen.queryByText('No times yet.')).toBeNull();
});

test('Try again reloads the times (CRT-E29)', async () => {
  mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'down' } });
  render(<OpenEventSlots eventId="e1" isHost={false} myId="me" nameOf={() => null} onLocked={jest.fn()} />);
  await screen.findByText("Couldn't load the times");
  mockRpc.mockResolvedValue({ data: [sat] });
  fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Sat 19 Dec · 6:00 PM')).toBeTruthy();
  expect(screen.queryByText("Couldn't load the times")).toBeNull();
});

test('the host sees how many have answered, and Lock it in on each time', async () => {
  await setup([sat, sun], { isHost: true });
  expect(screen.getByText("3 people have answered. Lock in a time when you're ready.")).toBeTruthy();
  expect(screen.getAllByText('Lock it in').length).toBe(2);
});

test('one person answered reads singular', async () => {
  await setup([slot('s1', '2026-12-19T18:00:00', { answers: [{ user_id: 'a', answer: 'yes' }] })], { isHost: true });
  expect(screen.getByText("1 person has answered. Lock in a time when you're ready.")).toBeTruthy();
});

test('tapping ✓ saves the answer for that time then reloads', async () => {
  await setup([sun]);
  fireEvent.press(screen.getByLabelText('Can make it: Sun 20 Dec 12:00 PM'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('set_availability', { p_event_id: 'e1', p_answers: { s2: 'yes' } }));
  await waitFor(() => expect(mockRpc.mock.calls.filter((c) => c[0] === 'get_slot_summary').length).toBe(2));
});

test('my own answer is marked selected', async () => {
  await setup([sat]);
  expect(screen.getByLabelText('Can make it: Sat 19 Dec 6:00 PM').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  expect(screen.getByLabelText('Maybe: Sat 19 Dec 6:00 PM').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
});

test('a refused answer shows "Could not save" with the reason', async () => {
  await setup([sun]);
  mockRpc.mockImplementation(async (fn: string) => (fn === 'set_availability' ? { error: { message: 'not_a_guest' } } : { data: [sun] }));
  fireEvent.press(screen.getByLabelText("Can't make it: Sun 20 Dec 12:00 PM"));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not save', 'not_a_guest'));
});

describe('locking a time (host)', () => {
  test('asks first; cancelling does nothing', async () => {
    const onLocked = await setup([sat], { isHost: true });
    mockConfirm.mockResolvedValue(false);
    fireEvent.press(screen.getByText('Lock it in'));
    await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
    expect(mockConfirm.mock.calls[0][0]).toBe('Lock in this time?');
    expect(mockRpc).not.toHaveBeenCalledWith('lock_event', expect.anything());
    expect(onLocked).not.toHaveBeenCalled();
  });
  test('confirming locks it and tells the page', async () => {
    const onLocked = await setup([sat], { isHost: true });
    mockConfirm.mockResolvedValue(true);
    fireEvent.press(screen.getByText('Lock it in'));
    await waitFor(() => expect(onLocked).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith('lock_event', { p_event_id: 'e1', p_slot_id: 's1' });
  });
  test('a refused lock shows "Could not lock it in" and the page is not told', async () => {
    const onLocked = await setup([sat], { isHost: true });
    mockConfirm.mockResolvedValue(true);
    mockRpc.mockImplementation(async (fn: string) => (fn === 'lock_event' ? { error: { message: 'not_host' } } : { data: [sat] }));
    fireEvent.press(screen.getByText('Lock it in'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not lock it in', 'not_host'));
    expect(onLocked).not.toHaveBeenCalled();
  });
});
