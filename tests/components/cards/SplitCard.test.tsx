// The split card in the chat (8.3) and its people rows: each debt state, and who gets which button (#257).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import SplitCard from '@/components/chat/SplitCard';
import SplitPeople from '@/components/chat/SplitPeople';
import { chatMessage, GARY, HANNAH, JO, payerRow, SAM, splitRow } from '@/tests/components/support/fixtures';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockMaybeSingle = jest.fn();
// from('obligations').select().eq().eq().maybeSingle() answers with mockMaybeSingle
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: () => require('@/tests/components/support/query').query(mockMaybeSingle()) },
}));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const OFFLINE = { message: 'TypeError: Failed to fetch' };
const splitMessage = (data: object = {}) =>
  chatMessage({ kind: 'split', user_id: HANNAH, data: { split_id: 's1', description: 'Dinner', total_cents: 9000, people: 3, ...data } });

// get_split answers once with the rows; later calls (after an action) answer the same
function rows(r: object[]) {
  mockRpc.mockImplementation((fn: string) => Promise.resolve(fn === 'get_split' ? { data: r, error: null } : { error: null }));
}

beforeEach(() => {
  mockRpc.mockReset(); mockMaybeSingle.mockReset(); mockShowAlert.mockReset(); mockConfirm.mockReset(); mockPush.mockReset();
  mockConfirm.mockResolvedValue(true);
});

describe('SplitPeople', () => {
  test.each([
    ['the payer', payerRow(), 'Paid the bill'],
    ['owed', splitRow(), 'Owes'],
    ['reported paid', splitRow({ status: 'paid' }), 'Marked paid'],
    ['disputed', splitRow({ status: 'disputed' }), 'Not received'],
    ['waived', splitRow({ status: 'waived' }), 'Let off'],
  ])('%s shows its chip', (_, row, label) => {
    render(<SplitPeople rows={[row]} myId={JO} />);
    expect(screen.getByText(label)).toBeTruthy();
  });

  test('your own row says You, others by first name, with the share', () => {
    render(<SplitPeople rows={[payerRow(), splitRow({ user_id: JO, name: 'Jo Joiner' })]} myId={JO} />);
    expect(screen.getByText('You')).toBeTruthy();
    expect(screen.getByText('Hannah')).toBeTruthy();
    expect(screen.getAllByText('$30')).toHaveLength(2);
  });

  // PAY-H2: only the payer gets "Didn't get it", only on a reported, unconfirmed PayID payment
  test('Didn\'t get it shows only on a reported, unconfirmed row when the payer can dispute', () => {
    const onDispute = jest.fn();
    const r = [
      splitRow({ status: 'paid' }),
      splitRow({ user_id: JO, name: 'Jo', status: 'owed' }),
      splitRow({ user_id: SAM, name: 'Sam', status: 'paid', confirmed: true } as object),
      splitRow({ user_id: 'u-w', name: 'Wal', status: 'paid', paid_via: 'wallet' }),
    ];
    render(<SplitPeople rows={r} myId={HANNAH} onDispute={onDispute} />);
    expect(screen.getAllByText("Didn't get it")).toHaveLength(1);
    fireEvent.press(screen.getByText("Didn't get it"));
    expect(onDispute).toHaveBeenCalledWith(expect.objectContaining({ user_id: GARY }));
  });

  test('without onDispute (debtor, or a bill) there is no Didn\'t get it', () => {
    render(<SplitPeople rows={[splitRow({ status: 'paid' })]} myId={GARY} />);
    expect(screen.queryByText("Didn't get it")).toBeNull();
  });
});

describe('SplitCard', () => {
  const people = [payerRow(), splitRow(), splitRow({ user_id: JO, name: 'Jo Joiner', obligation_id: 'o-jo' })];

  // CHAT-H11: the debtor gets "Pay Hannah $30", which opens the pay page
  test.each(['owed', 'disputed'])('the debtor with a %s share sees Pay and it opens the pay page', async (status) => {
    rows([payerRow(), splitRow({ status })]);
    render(<SplitCard message={splitMessage()} myId={GARY} version={0} />);
    fireEvent.press(await screen.findByText('Pay Hannah $30'));
    expect(mockPush).toHaveBeenCalledWith('/pay/o-gary');
    expect(screen.getByText(/^Hannah split a bill/)).toBeTruthy();
    expect(screen.queryByText('Cancel split')).toBeNull();
    expect(screen.queryByText("Didn't get it")).toBeNull();
  });

  test.each([
    ['reported and waiting', 'paid', 'Awaiting confirmation'],
    ['waived', 'waived', 'Let off'],
  ])('the debtor with a %s share sees no Pay button', async (_, status, chip) => {
    rows([payerRow(), splitRow({ status })]);
    render(<SplitCard message={splitMessage()} myId={GARY} version={0} />);
    expect(await screen.findByText(chip)).toBeTruthy();
    expect(screen.queryByText(/^Pay /)).toBeNull();
    expect(screen.queryByText('Got it')).toBeNull();
  });

  test('the headline: total and how many ways', async () => {
    rows(people);
    render(<SplitCard message={splitMessage()} myId={GARY} version={0} />);
    expect(await screen.findByText('Dinner')).toBeTruthy();
    expect(screen.getByText('$90 · split 3 ways')).toBeTruthy();
  });

  // CHAT-E32: a chat member not in the split sees the headline only
  test('someone not in the split sees "You\'re not in this one"', async () => {
    rows([]);
    render(<SplitCard message={splitMessage()} myId={SAM} version={0} />);
    expect(await screen.findByText("You're not in this one.")).toBeTruthy();
    expect(screen.queryByText(/^Pay /)).toBeNull();
  });

  test('the payer sees Cancel split and Didn\'t get it on a reported row, never Pay', async () => {
    rows([payerRow(), splitRow({ status: 'paid' })]);
    render(<SplitCard message={splitMessage()} myId={HANNAH} version={0} />);
    expect(await screen.findByText("Didn't get it")).toBeTruthy();
    expect(screen.getByText('Cancel split')).toBeTruthy();
    expect(screen.getByText(/^You split a bill/)).toBeTruthy();
    expect(screen.queryByText(/^Pay /)).toBeNull();
  });

  test('a cancelled split shows Cancelled and no actions for anyone', async () => {
    rows([payerRow({ split_status: 'cancelled' }), splitRow({ split_status: 'cancelled' })]);
    render(<SplitCard message={splitMessage({ cancelled: true })} myId={GARY} version={0} />);
    expect(await screen.findByText('Cancelled')).toBeTruthy();
    expect(screen.queryByText(/^Pay /)).toBeNull();
    expect(screen.queryByText('Cancel split')).toBeNull();
  });

  // PAY-H13: the payer cancels after confirming
  test('Cancel split asks, then calls cancel_split', async () => {
    rows(people);
    render(<SplitCard message={splitMessage()} myId={HANNAH} version={0} />);
    fireEvent.press(await screen.findByText('Cancel split'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('cancel_split', { p_split_id: 's1' }));
    expect(mockConfirm).toHaveBeenCalled();
  });

  test('Didn\'t get it disputes the right debt', async () => {
    rows([payerRow(), splitRow({ status: 'paid' })]);
    mockMaybeSingle.mockResolvedValue({ data: { id: 'o-gary' } });
    render(<SplitCard message={splitMessage()} myId={HANNAH} version={0} />);
    fireEvent.press(await screen.findByText("Didn't get it"));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('dispute_payment', { p_obligation_id: 'o-gary' }));
  });

  // Errors on screen go through friendlyError (#263): these cards pass error.message straight through
  test('a failed split cancel (offline, CHAT-E19 alert path) shows a friendly message, not the raw error', async () => {
    mockRpc.mockImplementation((fn: string) => Promise.resolve(fn === 'get_split' ? { data: people, error: null } : { error: OFFLINE }));
    render(<SplitCard message={splitMessage()} myId={HANNAH} version={0} />);
    fireEvent.press(await screen.findByText('Cancel split'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][1]).toMatch(/Can't reach wya right now/);
  });

  test('a failed dispute (offline, CHAT-E18 alert path) shows a friendly message, not the raw error', async () => {
    mockRpc.mockImplementation((fn: string) => Promise.resolve(fn === 'get_split' ? { data: [payerRow(), splitRow({ status: 'paid' })], error: null } : { error: OFFLINE }));
    mockMaybeSingle.mockResolvedValue({ data: { id: 'o-gary' } });
    render(<SplitCard message={splitMessage()} myId={HANNAH} version={0} />);
    fireEvent.press(await screen.findByText("Didn't get it"));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][1]).toMatch(/Can't reach wya right now/);
  });
});
