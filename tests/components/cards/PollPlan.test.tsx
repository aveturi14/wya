// Poll (8.2) cards in the event chat (#257).
import PollCard from '@/components/chat/PollCard';
import { chatMessage, GARY, HANNAH, JO } from '@/tests/components/support/fixtures';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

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
