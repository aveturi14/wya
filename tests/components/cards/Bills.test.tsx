// Bills (8.18): the bill summary (Bills tab and older chat cards), the Bills tab, and the claim list (#257).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import ReceiptCard, { ReceiptSummary } from '@/components/chat/ReceiptCard';
import BillsTab from '@/components/receipts/BillsTab';
import { ClaimList } from '@/components/receipts/ClaimView';
import type { Receipt } from '@/lib/receipts';
import { chatMessage, CREATED, GARY, HANNAH, JO, line, obligation, payerRow, person, receipt, splitRow } from '@/tests/components/support/fixtures';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    // from(table).select().eq().order() answers with mockFrom(table)
    from: (table: string) => require('@/tests/components/support/query').query(mockFrom(table)),
  },
}));
jest.mock('@/components/collect/CollectCard', () => ({ __esModule: true, default: () => { const { Text } = require('react-native'); return <Text>[deposit card]</Text>; } }));
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn(), confirmAction: jest.fn(async () => true) }));
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: [], reload: jest.fn() }) }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const served = (r: Receipt | null) => mockRpc.mockResolvedValue({ data: r, error: null });
const headline = { receiptId: 'r1', payerId: HANNAH, payerName: 'Hannah Host', description: 'Pizza night', totalCents: 5000, createdAt: CREATED };

beforeEach(() => { mockRpc.mockReset(); mockFrom.mockReset(); mockPush.mockReset(); });

// BILL-H10: one action for each person and stage
describe('ReceiptSummary', () => {
  test('a draft, for the payer: only they see it, "Check the lines and send"', async () => {
    served(receipt({ status: 'draft', is_payer: true }));
    render(<ReceiptSummary bill={headline} myId={HANNAH} version={0} />);
    expect(await screen.findByText('Draft · only you can see it')).toBeTruthy();
    fireEvent.press(screen.getByText('Check the lines and send'));
    expect(mockPush).toHaveBeenCalledWith('/receipt/r1');
    expect(screen.getByText(/^You paid/)).toBeTruthy();
  });

  test.each([
    ['nothing picked yet', {}, 'Pick what you had'],
    ['picked, not confirmed', { claimed: true, share_cents: 1200 }, 'Confirm $12.00'],
  ])('claiming, a guest with %s: "%s"', async (_, me, button) => {
    served(receipt({ people: [person({ user_id: HANNAH, is_payer: true }), person({ user_id: GARY, ...me })] }));
    render(<ReceiptSummary bill={headline} myId={GARY} version={0} />);
    expect(await screen.findByText(button)).toBeTruthy();
    expect(screen.getByText(/^\$24\.00 of \$50\.00 claimed · 0 of \d confirmed$/)).toBeTruthy();
    expect(screen.getByText(/^Hannah paid/)).toBeTruthy();
    fireEvent.press(screen.getByText(button));
    expect(mockPush).toHaveBeenCalledWith('/receipt/r1');
  });

  test('claiming, a guest who confirmed: no main action, just Open the bill', async () => {
    served(receipt({ people: [person({ user_id: GARY, claimed: true, confirmed: true })] }));
    render(<ReceiptSummary bill={headline} myId={GARY} version={0} />);
    expect(await screen.findByText('Open the bill')).toBeTruthy();
    expect(screen.queryByText(/^Pick|^Confirm|^Pay /)).toBeNull();
  });

  test.each([
    [[], 'Lock the split'],
    [['Jo hasn\'t confirmed'], 'Open the bill'],
  ])('claiming, the payer with blockers %p: "%s"', async (blockers, button) => {
    served(receipt({ is_payer: true, blockers }));
    render(<ReceiptSummary bill={headline} myId={HANNAH} version={0} />);
    expect((await screen.findAllByText(button)).length).toBeGreaterThan(0);
  });

  test.each(['owed', 'disputed'])('locked, a debtor with a %s share: Pay opens the pay page; shares listed', async (status) => {
    served(receipt({ status: 'locked', split: [payerRow({ share_cents: 2000 }), splitRow({ status, share_cents: 1500 })] }));
    render(<ReceiptSummary bill={headline} myId={GARY} version={0} />);
    fireEvent.press(await screen.findByText('Pay Hannah $15.00'));
    expect(mockPush).toHaveBeenCalledWith('/pay/o-gary');
    expect(screen.getByText('Itemised · locked')).toBeTruthy();
    expect(screen.getByText('See who had what')).toBeTruthy();
    expect(screen.queryByText('Got it')).toBeNull();
  });

  test.each([
    ['reported and waiting', 'paid', 'Marked paid'],
    ['waived', 'waived', 'Let off'],
  ])('locked, a debtor %s: no Pay', async (_, status, chip) => {
    served(receipt({ status: 'locked', split: [payerRow(), splitRow({ status })] }));
    render(<ReceiptSummary bill={headline} myId={GARY} version={0} />);
    expect(await screen.findByText(chip)).toBeTruthy();
    expect(screen.queryByText(/^Pay /)).toBeNull();
  });

  // BILL-E40: a locked bill with a $0 share for me
  test('locked, someone with no debt: list only, no Pay', async () => {
    served(receipt({ status: 'locked', split: [payerRow(), splitRow()] }));
    render(<ReceiptSummary bill={headline} myId={JO} version={0} />);
    expect(await screen.findByText('Itemised · locked')).toBeTruthy();
    expect(screen.queryByText(/^Pay /)).toBeNull();
  });

  test('cancelled: the chip, no amount, no actions', async () => {
    served(receipt({ status: 'cancelled' }));
    render(<ReceiptSummary bill={{ ...headline, cancelled: true, edited: true }} myId={GARY} version={0} />);
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_receipt', { p_receipt_id: 'r1' }));
    expect(screen.getAllByText('Cancelled').length).toBeGreaterThan(0);
    expect(screen.queryByText('$50.00')).toBeNull();
    expect(screen.queryByText(/ · edited/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  // CHAT-E38: an older bill card that can't load shows its headline only
  test('a bill that can\'t load shows the headline only', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    render(<ReceiptSummary bill={{ ...headline, edited: true }} myId={GARY} version={0} />);
    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(screen.getByText('Pizza night')).toBeTruthy();
    expect(screen.getByText('$50.00')).toBeTruthy();
    expect(screen.getByText(/ · edited$/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText(/Failed to fetch/)).toBeNull();
  });
});

// CHAT-H12: older bill cards in the chat
describe('ReceiptCard', () => {
  test('draws the summary from the message', async () => {
    served(receipt());
    render(<ReceiptCard message={chatMessage({ kind: 'receipt', data: { receipt_id: 'r1', description: 'Pizza night', total_cents: 5000 } })} myId={GARY} version={0} />);
    expect(await screen.findByText('Pick what you had')).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith('get_receipt', { p_receipt_id: 'r1' });
  });

  test('a message without a receipt id draws nothing', () => {
    render(<ReceiptCard message={chatMessage({ kind: 'receipt', data: {} })} myId={GARY} version={0} />);
    expect(screen.toJSON()).toBeNull();
  });
});

describe('BillsTab', () => {
  const tab = (over: Partial<Parameters<typeof BillsTab>[0]> = {}) =>
    render(<BillsTab eventId="e1" myId={GARY} canStart onScan={jest.fn()} onAsk={jest.fn()} starting={false} obligations={[]} version={0} {...over} />);
  const tables = (receipts: object[], splits: object[], error: object | null = null, deposits: object[] = []) =>
    mockFrom.mockImplementation((t: string) => Promise.resolve(t === 'receipts' ? { data: receipts, error } : { data: t === 'collections' ? deposits : splits, error: null }));
  const split = { id: 's1', payer_id: HANNAH, description: 'Dinner', total_cents: 9000, status: 'open', created_at: CREATED };

  // BILL-H4, BILL-H5
  test('nothing asked yet: the empty state, then two ways in', async () => {
    tables([], []);
    const onScan = jest.fn(); const onAsk = jest.fn();
    tab({ onScan, onAsk });
    expect(await screen.findByText('No bills yet')).toBeTruthy();
    fireEvent.press(screen.getByText('Scan a receipt'));
    fireEvent.press(screen.getByText('Ask for money'));
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onAsk).toHaveBeenCalledTimes(1);
  });

  // BILL-E29: only the host or someone going can ask
  test('canStart false hides both buttons', async () => {
    tables([], []);
    tab({ canStart: false });
    expect(await screen.findByText('No bills yet')).toBeTruthy();
    expect(screen.queryByText('Scan a receipt')).toBeNull();
    expect(screen.queryByText('Ask for money')).toBeNull();
  });

  test('each deposit is a card of its own', async () => {
    tables([], [], null, [{ id: 'c1' }, { id: 'c2' }]);
    tab();
    expect(await screen.findAllByText('[deposit card]')).toHaveLength(2);
    expect(screen.queryByText('No bills yet')).toBeNull();
  });

  // E2: whoever paid an even split sees each person, with Check or Remind
  test('the payer of a split sees who has said they paid and who has not', async () => {
    tables([], [split]);
    const host = (over: object) => obligation({ role: 'host', split_id: 's1', kind: 'split', ...over });
    tab({ myId: HANNAH, obligations: [host({ status: 'paid', other_name: 'Gus Grey' }), host({ id: 'o2', status: 'owed', other_name: 'Alex Ash' })] });
    expect(await screen.findByText('Gus says they paid')).toBeTruthy();
    expect(screen.getByText('Alex · not yet')).toBeTruthy();
    expect(screen.getByLabelText("Check Gus's payment")).toBeTruthy();
    expect(screen.getByLabelText('Remind Alex')).toBeTruthy();
  });

  // BILL-H10
  test('a new version reloads both lists', async () => {
    tables([], []);
    const view = tab();
    await screen.findByText('No bills yet');
    expect(mockFrom).toHaveBeenCalledTimes(3);
    view.rerender(<BillsTab eventId="e1" myId={GARY} canStart onScan={jest.fn()} onAsk={jest.fn()} starting={false} obligations={[]} version={1} />);
    await waitFor(() => expect(mockFrom).toHaveBeenCalledTimes(6));
  });

  // BILL-E30
  test('a failed load: "Couldn\'t load the bills", a friendly reason and Try again', async () => {
    tables([], [], { message: 'TypeError: Failed to fetch' });
    tab();
    expect(await screen.findByText("Couldn't load the bills")).toBeTruthy();
    expect(screen.getByText("Can't reach wya right now. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByText('No bills yet')).toBeNull();
    tables([], []);
    fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('No bills yet')).toBeTruthy();
  });

  test('lists the bills; dues live on the Money tab now, not here (J8)', async () => {
    tables([{ id: 'r1', payer_id: HANNAH, description: 'Pizza night', total_cents: 5000, status: 'claiming', created_at: CREATED, split_id: null, updated_at: CREATED }], []);
    served(receipt());
    tab();
    expect(await screen.findByText('Pizza night')).toBeTruthy();
    expect(screen.queryByText('Your dues here')).toBeNull();
  });

  test('a locked bill\'s split is shown once, as the bill', async () => {
    tables([{ id: 'r1', payer_id: HANNAH, description: 'Pizza night', total_cents: 5000, status: 'locked', created_at: CREATED, split_id: 's1', updated_at: CREATED }], [{ ...split, description: 'Pizza night' }]);
    served(receipt({ status: 'locked', split: [] }));
    tab();
    expect(await screen.findByText('Pizza night')).toBeTruthy();
    expect(screen.queryByText('Split evenly')).toBeNull();
  });

  describe('an even split', () => {
    test.each([
      ['owed', obligation({ status: 'owed' }), 'Pay Hannah $30'],
      ['disputed', obligation({ status: 'disputed' }), 'Pay Hannah $30'],
    ])('the debtor, %s: Pay', async (_, o, button) => {
      tables([], [split]);
      tab({ obligations: [o] });
      fireEvent.press(await screen.findByText(button));
      expect(mockPush).toHaveBeenCalledWith('/pay/o1');
      expect(screen.getByText('Dinner · $90.00')).toBeTruthy();
    });

    test.each([
      ['reported and waiting', obligation({ status: 'paid' }), 'Awaiting confirmation'],
      ['confirmed', obligation({ status: 'paid', confirmed_at: CREATED }), 'Your share is confirmed'],
      ['waived', obligation({ status: 'waived' }), 'Nothing to pay'],
    ])('the debtor, %s: "%s", no Pay', async (_, o, text) => {
      tables([], [split]);
      tab({ obligations: [o] });
      expect(await screen.findByText(text)).toBeTruthy();
      expect(screen.queryByText(/^Pay /)).toBeNull();
    });

    test('cancelled: no Pay for an open debt', async () => {
      tables([], [{ ...split, status: 'cancelled' }]);
      tab({ obligations: [obligation({ status: 'owed' })] });
      expect(await screen.findByText('Split evenly · cancelled')).toBeTruthy();
      expect(screen.queryByText(/^Pay /)).toBeNull();
    });

    const host = (over: object) => obligation({ role: 'host', other_name: 'Gary Guest', ...over });
    test.each([
      ['still owed', [host({ status: 'owed' }), host({ id: 'o2', status: 'disputed' })], '2 still to pay you $60'],
      ['reports to confirm', [host({ status: 'paid' })], '1 to confirm: check your bank.'],
      ['all settled', [host({ status: 'paid', confirmed_at: CREATED }), host({ id: 'o2', status: 'waived' })], 'Everyone has settled up.'],
    ])('the payer, %s: "%s"', async (_, obligations, text) => {
      tables([], [split]);
      tab({ myId: HANNAH, obligations });
      expect(await screen.findByText(text)).toBeTruthy();
      expect(screen.queryByText(/^Pay /)).toBeNull();
    });
  });
});

describe('ClaimList', () => {
  const r = receipt({
    lines: [
      line({ claimers: [GARY] }),
      line({ id: 'l2', name: 'Chips', amount_cents: 900, claimers: [GARY, JO] }),
      line({ id: 'l3', name: 'Wine', quantity: 3, amount_cents: 3000, claimers: [JO, GARY], claims: [{ user_id: JO, units: 1 }, { user_id: GARY, units: null }], units_claimed: 1 }),
      line({ id: 'x1', kind: 'adjustment', name: 'Service 10%', amount_cents: 630 }),
    ],
  });

  test('items, who had them and each share; extras below', () => {
    render(<ClaimList receipt={r} myId={GARY} editable onToggle={jest.fn()} />);
    expect(screen.getByText('You')).toBeTruthy();
    expect(screen.getByText('$4.50 each')).toBeTruthy();
    expect(screen.getByText('Wine ×3')).toBeTruthy();
    expect(screen.getByText('Jo ×1 · You shares the rest')).toBeTruthy();
    expect(screen.getByText('Service 10%')).toBeTruthy();
    expect(screen.getByText('Shared by what each person ordered. GST is already included.')).toBeTruthy();
  });

  test('ticking a line calls onToggle; my lines are checked', () => {
    const onToggle = jest.fn();
    render(<ClaimList receipt={r} myId={JO} editable onToggle={onToggle} />);
    expect(screen.getByLabelText('Pizza, $24.00').props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByLabelText('Chips, $9.00').props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(screen.getByLabelText('Pizza, $24.00'));
    expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }));
  });

  test('locked (not editable): lines can\'t be ticked', () => {
    const onToggle = jest.fn();
    render(<ClaimList receipt={r} myId={GARY} editable={false} onToggle={onToggle} />);
    fireEvent.press(screen.getByLabelText('Pizza, $24.00'));
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.queryByText('You had')).toBeNull();
  });

  // BILL-E39: more units than are left do nothing
  test('several of one thing: pick how many you had, never more than are left', () => {
    const onSetUnits = jest.fn();
    render(<ClaimList receipt={r} myId={GARY} editable onToggle={jest.fn()} onSetUnits={onSetUnits} />);
    expect(screen.getByText('You had')).toBeTruthy();
    expect(screen.getByText(/^Sharing what nobody else claims, out of 3\. 1 claimed by others\.$/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('I had 2 of 3'));
    expect(onSetUnits).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'l3' }), 2);
    onSetUnits.mockClear();
    fireEvent.press(screen.getByLabelText('I had 3 of 3'));
    expect(onSetUnits).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Shared'));
    expect(onSetUnits).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'l3' }), null);
  });

  test('the payer\'s edit mode: tapping a line edits it', () => {
    const onEditLine = jest.fn();
    const onToggle = jest.fn();
    render(<ClaimList receipt={r} myId={HANNAH} editable={false} onToggle={onToggle} onEditLine={onEditLine} />);
    fireEvent.press(screen.getByLabelText('Pizza, $24.00'));
    fireEvent.press(screen.getByText('Service 10%'));
    expect(onEditLine.mock.calls.map((c) => c[0].id)).toEqual(['l1', 'x1']);
    expect(onToggle).not.toHaveBeenCalled();
  });
});
