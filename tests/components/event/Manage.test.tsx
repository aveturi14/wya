// Manage (H7): each row shows its value and saves on its own; delete and its money rule. EVT-E10, E14, E16, INV-H11.
import ManageEventScreen from '@/app/event/manage/[id]';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { makeEvent } from '@/tests/components/support/fixtures';
import { query } from '@/tests/components/support/query';

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
jest.mock('@/components/money/AskSheet', () => ({ __esModule: true, default: ({ visible, prefill }: { visible: boolean; prefill?: { kind: string } }) => { const { Text } = require('react-native'); return visible ? <Text>[ask: {prefill?.kind}]</Text> : null; } }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
const mockUser = { id: 'u-host' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
const mockDelete = jest.fn();
jest.mock('@/lib/album', () => ({ deleteEvent: (...a: unknown[]) => mockDelete(...a) }));
jest.mock('@/lib/eventPhotos', () => ({ deleteEventPhotos: jest.fn() }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'e1' }),
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a) } }));

let event: ReturnType<typeof makeEvent> | null;
let invite: { expires_at: string | null; max_uses: number | null; uses: number; requires_approval: boolean };
let collection: object | null;
let block: 'money' | 'disputed' | null;
let updates: object[];

beforeEach(() => {
  [mockRpc, mockFrom, mockPush, mockReplace, mockShowAlert, mockConfirm, mockDelete].forEach((m) => m.mockReset());
  event = makeEvent();
  invite = { expires_at: null, max_uses: null, uses: 1, requires_approval: false };
  collection = null; block = null; updates = [];
  mockRpc.mockImplementation(async (fn: string) => ({ data: fn === 'event_delete_block' ? block : null, error: null }));
  mockFrom.mockImplementation((table: string) => {
    if (table === 'events') return { select: () => query({ data: event }), update: (v: object) => { updates.push(v); return query({ error: null }); } };
    if (table === 'event_invites') return { select: () => query({ data: invite }) };
    if (table === 'collections') return { select: () => query({ data: collection }) };
    throw new Error(`unexpected table ${table}`);
  });
});

const open = async () => { render(<ManageEventScreen />); await screen.findByText('Who can get in'); };
const link = (over: object) => ({ p_event_id: 'e1', p_expires_at: null, p_max_uses: null, p_requires_approval: false, ...over });

test('every row shows its value, and the details row opens the form', async () => {
  await open();
  for (const l of ['Guest limit, none', 'Invite link expires, Never', 'Link uses, no limit']) expect(screen.getByLabelText(l)).toBeTruthy();
  expect(screen.getByText('Off')).toBeTruthy();
  expect(screen.getByText(/ · \d{1,2}:\d{2} [AP]M/)).toBeTruthy();
  expect(screen.getByText("Events with money owed can't be deleted until it's settled.")).toBeTruthy();
  fireEvent.press(screen.getByLabelText(/^Edit details of Sunday dinner/));
  expect(mockPush).toHaveBeenCalledWith('/event/edit/e1');
});

test.each([['12', 12], ['', null]])('a guest limit of %j saves %j', async (typed, saved) => {
  event = makeEvent({ max_guests: 5 });
  await open();
  fireEvent.press(screen.getByLabelText('Guest limit, 5'));
  fireEvent.changeText(screen.getByLabelText("Most people who can say I'm in"), typed);
  fireEvent.press(screen.getByText('Save'));
  expect(updates).toEqual([{ max_guests: saved }]);
  expect(screen.getByLabelText(`Guest limit, ${saved ?? 'none'}`)).toBeTruthy();
});

test.each(['0', '-3', '2.5', 'abc', '501'])('a guest limit of %j is refused (CRT-E21)', async (typed) => {
  await open();
  fireEvent.press(screen.getByLabelText('Guest limit, none'));
  fireEvent.changeText(screen.getByLabelText("Most people who can say I'm in"), typed);
  fireEvent.press(screen.getByText('Save'));
  fireEvent(screen.getByLabelText("Most people who can say I'm in"), 'submitEditing');
  expect(updates).toEqual([]);
  expect(screen.getByText('Use a whole number from 1 to 500, or leave it empty.')).toBeTruthy();
});

test('link uses says how many joined, and saves with the other link settings as they were', async () => {
  invite = { ...invite, expires_at: '2026-12-31T09:00:00.000Z', requires_approval: true };
  await open();
  fireEvent.press(screen.getByLabelText('Link uses, no limit'));
  expect(screen.getByText('1 person has joined with the link so far.')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Times the link can be used'), '10000');
  fireEvent.press(screen.getByText('Save'));
  expect(mockRpc).toHaveBeenCalledWith('set_invite_limits', link({ p_expires_at: '2026-12-31T09:00:00.000Z', p_max_uses: 10000, p_requires_approval: true }));
});

test('expiry: At the start saves the event date; In 7 days saves a week from now (CRT-E24)', async () => {
  await open();
  fireEvent.press(screen.getByLabelText('Invite link expires, Never'));
  fireEvent.press(screen.getByText('At the start'));
  const start = new Date(event!.date).toISOString();
  expect(mockRpc).toHaveBeenLastCalledWith('set_invite_limits', link({ p_expires_at: start }));
  fireEvent.press(screen.getByLabelText('Invite link expires, At the start'));
  fireEvent.press(screen.getByText('In 7 days'));
  const saved = new Date(mockRpc.mock.calls[1][1].p_expires_at).getTime();
  expect(Math.abs(saved - (Date.now() + 7 * 24 * 3_600_000))).toBeLessThan(5000);
});

test('the two switches save, and the forward warning shows only when nothing restricts the link', async () => {
  await open();
  expect(screen.queryByText(/can still forward/)).toBeNull();
  fireEvent(screen.getByLabelText('Guests can share the link'), 'valueChange', false);
  expect(updates).toEqual([{ allow_guest_invites: false }]);
  expect(screen.getByText('Anyone you send the link to can still forward it.')).toBeTruthy();
  fireEvent(screen.getByLabelText('Approve new people'), 'valueChange', true);
  expect(mockRpc).toHaveBeenCalledWith('set_invite_limits', link({ p_requires_approval: true }));
  expect(screen.queryByText(/can still forward/)).toBeNull();
});

test('a refused save says so and reads the saved value again', async () => {
  mockRpc.mockResolvedValue({ error: { message: 'boom' } });
  await open();
  fireEvent(screen.getByLabelText('Approve new people'), 'valueChange', true);
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not save', expect.any(String)));
  await waitFor(() => expect(screen.getByLabelText('Approve new people').props.value).toBe(false));
});

test('a collection shows its state and opens', async () => {
  collection = { id: 'c1', status: 'open' };
  await open();
  fireEvent.press(screen.getByText('Collecting'));
  expect(mockPush).toHaveBeenCalledWith('/collect/c1');
});

test.each([
  ['money' as const, /has payments on it.*Cancel its bills and collections first/],
  ['disputed' as const, /once marked as not received, so the event stays/],
])('delete blocked by %s says why before asking (EVT-E14)', async (why, body) => {
  block = why;
  await open();
  fireEvent.press(screen.getByLabelText('Delete event'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith("Can't delete this event", expect.stringMatching(body)));
  expect(mockRpc).toHaveBeenCalledWith('event_delete_block', { p_event_id: 'e1' });
  expect(mockConfirm).not.toHaveBeenCalled();
  expect(mockDelete).not.toHaveBeenCalled();
});

test('delete asks first, then deletes and goes home', async () => {
  mockConfirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await open();
  fireEvent.press(screen.getByLabelText('Delete event'));
  await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
  expect(mockDelete).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Delete event'));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home'));
  expect(mockDelete).toHaveBeenCalledWith('e1');
});

test('a failed delete says so and stays (EVT-E16)', async () => {
  mockConfirm.mockResolvedValue(true);
  mockDelete.mockRejectedValue(new Error('down'));
  await open();
  fireEvent.press(screen.getByLabelText('Delete event'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not delete event', expect.any(String)));
  expect(mockReplace).not.toHaveBeenCalled();
});

test('someone who is not the host gets a dead end (EVT-E10)', async () => {
  event = makeEvent({ host_id: 'someone-else' });
  render(<ManageEventScreen />);
  expect(await screen.findByText('Event not found')).toBeTruthy();
  expect(screen.queryByText('Who can get in')).toBeNull();
});

// J10: the money row opens "Ask for money" when there's nothing to open
test.each([['none', null], ['a cancelled one', { id: 'c1', status: 'cancelled' }]])('with %s the money row opens "Ask for money" for a deposit', async (_, c) => {
  collection = c;
  await open();
  fireEvent.press(screen.getByText('Collect money before booking'));
  expect(screen.getByText('[ask: before]')).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

test.each([
  ['a mistyped link is "Event not found", with no Try again', { code: '22P02', message: 'invalid input syntax for type uuid' }, 'Event not found'],
  ['a failed read keeps Try again', { message: 'Failed to fetch' }, 'Try again'],
])('%s', async (_, error, shown) => {
  mockFrom.mockImplementation(() => ({ select: () => query({ data: null, error }) }));
  render(<ManageEventScreen />);
  expect(await screen.findByText(shown)).toBeTruthy();
  expect(screen.queryByText(shown === 'Try again' ? 'Event not found' : 'Try again')).toBeNull();
});
