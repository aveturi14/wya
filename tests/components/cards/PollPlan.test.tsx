// Poll (8.2) and plan (8.9) cards in the event chat (#257).
import PlanCard from '@/components/chat/PlanCard';
import PollCard from '@/components/chat/PollCard';
import { chatMessage, GARY, HANNAH, JO } from '@/tests/components/support/fixtures';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { format } from 'date-fns';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));

const OFFLINE = { message: 'TypeError: Failed to fetch' };
// The read RPC answers with `read`; every write answers with `write`
function answer(readFn: string, read: unknown, write: { error: object | null } = { error: null }) {
  mockRpc.mockImplementation((fn: string) => Promise.resolve(fn === readFn ? { data: read, error: null } : write));
}

beforeEach(() => {
  mockRpc.mockReset(); mockShowAlert.mockReset(); mockConfirm.mockReset();
  mockConfirm.mockResolvedValue(true);
});

describe('PollCard', () => {
  const names: Record<string, string> = { [HANNAH]: 'Hannah', [GARY]: 'Gary', [JO]: 'Jo' };
  const nameOf = (id: string | null) => (id ? names[id] ?? null : null);
  const message = (data: object = {}) => chatMessage({
    kind: 'poll', user_id: HANNAH,
    data: { question: 'Where to?', options: [{ id: 'a', label: 'Pizza' }, { id: 'b', label: 'Tacos' }], ...data },
  });
  const results = (closed = false, a: string[] = [HANNAH, JO], b: string[] = []) => [
    { option_id: 'a', label: 'Pizza', votes: a.length, voter_ids: a, closed },
    { option_id: 'b', label: 'Tacos', votes: b.length, voter_ids: b, closed },
  ];
  const poll = (myId: string, isHost = false, msg = message()) =>
    render(<PollCard message={msg} myId={myId} isHost={isHost} nameOf={nameOf} version={0} />);

  // CHAT-H3
  test('open poll: question, counts, voters, and the hint until you vote', async () => {
    answer('get_poll_results', results());
    poll(GARY);
    expect(await screen.findByText('Hannah, Jo')).toBeTruthy();
    expect(screen.getByText('Hannah started a poll')).toBeTruthy();
    expect(screen.getByText('Where to?')).toBeTruthy();
    expect(screen.getByLabelText('Pizza, 2 votes')).toBeTruthy();
    expect(screen.getByLabelText('Tacos, 0 votes')).toBeTruthy();
    expect(screen.getByText(/^2 people voted · tap to vote · /)).toBeTruthy();
    expect(screen.queryByText('Close')).toBeNull();
  });

  test('voting sends your pick', async () => {
    answer('get_poll_results', results());
    poll(GARY);
    fireEvent.press(await screen.findByLabelText('Tacos, 0 votes'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('vote_poll', { p_message_id: 'm1', p_option_ids: ['b'] }));
  });

  // CHAT-H10: tap your own pick again to take it back
  test('tapping your pick again takes the vote back', async () => {
    answer('get_poll_results', results());
    poll(JO);
    const mine = await screen.findByLabelText('Pizza, 2 votes');
    expect(mine.props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText('Hannah, You')).toBeTruthy();
    fireEvent.press(mine);
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('vote_poll', { p_message_id: 'm1', p_option_ids: [] }));
  });

  test.each([
    ['the starter', HANNAH, false],
    ['the host', GARY, true],
  ])('%s can close it, after confirming', async (_, me, isHost) => {
    answer('get_poll_results', results());
    poll(me, isHost);
    fireEvent.press(await screen.findByText('Close'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('close_poll', { p_message_id: 'm1' }));
  });

  // CHAT-E14: a closed poll takes no votes
  test('closed: chip, no Close, no hint, and taps do nothing', async () => {
    answer('get_poll_results', results(true));
    poll(HANNAH, true, message({ closed: true }));
    expect(await screen.findByText('Closed')).toBeTruthy();
    expect(screen.queryByText('Close')).toBeNull();
    expect(screen.queryByText(/tap to vote/)).toBeNull();
    fireEvent.press(screen.getByLabelText('Tacos, 0 votes'));
    expect(mockRpc).not.toHaveBeenCalledWith('vote_poll', expect.anything());
  });

  test('multi-choice: checkboxes and "pick any"', async () => {
    answer('get_poll_results', results(false, [], []));
    poll(GARY, false, message({ multi: true }));
    expect(await screen.findByText(/^0 people voted · pick any/)).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  });

  test('a failed vote (offline) shows a friendly message, not the raw error', async () => {
    answer('get_poll_results', results(), { error: OFFLINE });
    poll(GARY);
    fireEvent.press(await screen.findByLabelText('Tacos, 0 votes'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][1]).toMatch(/Can't reach wya right now/);
  });

  test('CHAT-E14: a vote on a closed poll shows the database message as is', async () => {
    answer('get_poll_results', results(), { error: { code: 'P0001', message: 'poll_closed' } });
    poll(GARY);
    fireEvent.press(await screen.findByLabelText('Tacos, 0 votes'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not vote', 'poll_closed'));
  });

  test('CHAT-E17: closing a poll you did not start shows the database message as is', async () => {
    answer('get_poll_results', results(), { error: { code: '42501', message: 'Only the person who started the poll, or the host, can close it' } });
    poll(HANNAH);
    fireEvent.press(await screen.findByText('Close'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not close the poll', expect.stringMatching(/Only the person who started the poll/)));
  });

  test('a failed poll close (offline) shows a friendly message, not the raw error', async () => {
    answer('get_poll_results', results(), { error: OFFLINE });
    poll(HANNAH);
    fireEvent.press(await screen.findByText('Close'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][1]).toMatch(/Can't reach wya right now/);
  });
});

describe('PlanCard', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 20, h, m).toISOString();
  const item = (over: object) => ({
    id: 'i1', item_order: 1, title: 'Dinner', duration_minutes: 90, fixed_start: null,
    starts_at: at(19), ends_at: at(20, 30), conflict: false, created_by: GARY, ...over,
  });
  const plan = (myId: string, isHost = false) =>
    render(<PlanCard message={chatMessage({ kind: 'plan' })} eventId="e1" myId={myId} isHost={isHost} version={0} />);
  const t = (iso: string) => format(new Date(iso), 'h:mm a');

  test('empty plan: the first-thing prompt and Add', async () => {
    answer('get_plan', []);
    plan(GARY);
    expect(await screen.findByText('Nothing planned yet. Add the first thing.')).toBeTruthy();
    expect(screen.getByText('Add to the plan')).toBeTruthy();
  });

  // CHAT-H5
  test('items with times, fixed marks and a clash called out', async () => {
    answer('get_plan', [
      item({}),
      item({ id: 'i2', title: 'Movie', fixed_start: at(20), starts_at: at(20), ends_at: at(22), conflict: true, created_by: JO }),
    ]);
    plan(GARY);
    expect(await screen.findByText('Dinner')).toBeTruthy();
    expect(screen.getByText('Movie  ·  fixed')).toBeTruthy();
    expect(screen.getByText(t(at(19)))).toBeTruthy();
    expect(screen.getByText(`until ${t(at(22))}`)).toBeTruthy();
    expect(screen.getByText(`Dinner now ends ${t(at(20, 30))}, Movie starts ${t(at(20))}`)).toBeTruthy();
  });

  test.each([
    ['who added it', GARY, false, ['Remove Dinner']],
    ['the host', HANNAH, true, ['Remove Dinner', 'Remove Movie']],
    ['someone else', JO, false, ['Remove Movie']],
  ])('remove buttons for %s', async (_, me, isHost, labels) => {
    answer('get_plan', [item({}), item({ id: 'i2', title: 'Movie', created_by: JO })]);
    plan(me, isHost);
    await screen.findByText('Dinner');
    expect(screen.queryAllByLabelText(/^Remove /).map((e) => e.props.accessibilityLabel)).toEqual(labels);
  });

  test('remove asks, then removes', async () => {
    answer('get_plan', [item({})]);
    plan(GARY);
    fireEvent.press(await screen.findByLabelText('Remove Dinner'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('remove_plan_item', { p_item_id: 'i1' }));
  });

  test('running late +30m', async () => {
    answer('get_plan', [item({})]);
    plan(JO);
    fireEvent.press(await screen.findByLabelText('Dinner is running 30 minutes late'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('delay_plan_item', { p_item_id: 'i1', p_minutes: 30 }));
  });

  test('adding: a title and minutes', async () => {
    answer('get_plan', []);
    plan(GARY);
    fireEvent.press(await screen.findByText('Add to the plan'));
    fireEvent.changeText(screen.getByPlaceholderText('Dinner, movie, drinks…'), 'Drinks');
    fireEvent.changeText(screen.getByPlaceholderText('Minutes'), '45');
    fireEvent.press(screen.getByText('Add'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('add_plan_item', { p_event_id: 'e1', p_title: 'Drinks', p_duration_minutes: 45 }));
  });

  // CHAT-E33: minutes not a whole number do nothing, with no message
  test('minutes that aren\'t a whole number: nothing is sent', async () => {
    answer('get_plan', []);
    plan(GARY);
    fireEvent.press(await screen.findByText('Add to the plan'));
    fireEvent.changeText(screen.getByPlaceholderText('Dinner, movie, drinks…'), 'Drinks');
    fireEvent.changeText(screen.getByPlaceholderText('Minutes'), '1.5');
    fireEvent.press(screen.getByText('Add'));
    expect(mockRpc).not.toHaveBeenCalledWith('add_plan_item', expect.anything());
    expect(mockShowAlert).not.toHaveBeenCalled();
  });

  // CHAT-E34
  test('a plan with 8 items hides Add', async () => {
    answer('get_plan', Array.from({ length: 8 }, (_, i) => item({ id: `i${i}`, title: `Thing ${i}` })));
    plan(GARY);
    expect(await screen.findByText('Thing 7')).toBeTruthy();
    expect(screen.queryByText('Add to the plan')).toBeNull();
  });

  test('CHAT-E20: a failed plan change (offline) shows a friendly message, not the raw error', async () => {
    answer('get_plan', [item({})], { error: OFFLINE });
    plan(GARY);
    fireEvent.press(await screen.findByLabelText('Dinner is running 15 minutes late'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][1]).toMatch(/Can't reach wya right now/);
  });
});
