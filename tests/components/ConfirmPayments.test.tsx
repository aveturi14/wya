// Only the person being paid can confirm a payment or say it hasn't arrived (#196), in the
// "Did Gary pay you?" sheet (M4). Confirming settles it with a check and a success haptic (M13).
import ConfirmPayments from '@/components/dues/ConfirmPayments';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
const mockShowAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: jest.fn(async () => true) }));
const mockSuccess = jest.fn();
jest.mock('@/lib/haptics', () => ({ haptics: { success: () => mockSuccess(), tap: jest.fn() } }));
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
let mockObligations: object[] = [];
const mockReload = jest.fn();
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: mockObligations, reload: mockReload }) }));

// A split debt Gary says he has paid, seen by the person owed (role host)
const reported = {
  id: 'o1', role: 'host', kind: 'split', status: 'paid', paid_via: 'payid', confirmed_at: null,
  event_id: 'e1', event_title: 'Seed Dinner Party', amount_cents: 3000, other_name: 'Gary Guest', other_user_id: 'u-gary',
  description: 'Dinner', reference: 'WYA-ABC123', paid_at: '2026-12-10T12:00:00Z',
};
const open = (name = /Gary says they paid \$30.00/) => fireEvent.press(screen.getByLabelText(name));

beforeEach(() => { mockRpc.mockReset(); mockShowAlert.mockReset(); mockReload.mockReset(); mockSuccess.mockReset(); });

test('the person owed sees the report with its amount and reason, and Check opens the sheet', () => {
  mockObligations = [reported];
  render(<ConfirmPayments />);
  expect(screen.getByText('Gary says they paid $30.00')).toBeTruthy();
  expect(screen.getByText('Dinner · Seed Dinner Party')).toBeTruthy();
  expect(screen.queryByText("Yes, it's in")).toBeNull();
  open();
  expect(screen.getByText('Did Gary pay you?')).toBeTruthy();
  expect(screen.getByText(/^Gary says they paid on \w{3} \d{1,2} Dec$/)).toBeTruthy();
  expect(screen.getByText('Reference WYA-ABC123')).toBeTruthy();
  expect(screen.getByText('Check your bank for $30.00 from Gary before you confirm.')).toBeTruthy();
  expect(screen.getByText('Not yet')).toBeTruthy();
  expect(screen.getByText("Yes, it's in")).toBeTruthy();
});

test.each([
  ['the debtor', { role: 'guest' }],
  ['a confirmed payment', { confirmed_at: '2026-12-10T00:00:00Z' }],
  ['a debt not yet reported', { status: 'owed' }],
  ['a collection share (confirmed on its own page)', { kind: 'collect' }],
])('shows nothing for %s', (_, change) => {
  mockObligations = [{ ...reported, ...change }];
  render(<ConfirmPayments />);
  expect(screen.queryByText('Check')).toBeNull();
  expect(screen.queryByText(/says they paid/)).toBeNull();
});

test('only this event when an event id is given', () => {
  mockObligations = [reported, { ...reported, id: 'o2', event_id: 'e2', other_name: 'Jo' }];
  render(<ConfirmPayments eventId="e2" />);
  expect(screen.getByText('Jo says they paid $30.00')).toBeTruthy();
  expect(screen.queryByText(/Gary/)).toBeNull();
});

test('a standalone collection does not repeat its title, and a missing date is left out', () => {
  mockObligations = [{ ...reported, description: 'Seed Dinner Party', paid_at: null }];
  render(<ConfirmPayments />);
  expect(screen.getByText('Seed Dinner Party')).toBeTruthy();
  open();
  expect(screen.getByText('Gary says they paid')).toBeTruthy();
});

test("Yes, it's in confirms, reloads, settles the row with a success haptic and no pronouns", async () => {
  mockObligations = [reported];
  mockRpc.mockResolvedValue({ error: null });
  const onChange = jest.fn();
  render(<ConfirmPayments onChange={onChange} />);
  open();
  fireEvent.press(screen.getByText("Yes, it's in"));
  await waitFor(() => expect(mockReload).toHaveBeenCalled());
  expect(mockRpc).toHaveBeenCalledWith('confirm_received', { p_obligation_id: 'o1' });
  expect(mockSuccess).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalled();
  // The sheet closes and the row says settled, with its drawn check
  expect(screen.queryByText("Yes, it's in")).toBeNull();
  expect(screen.getByText("Gary's $30.00 is settled")).toBeTruthy();
  expect(screen.getByLabelText('Settled')).toBeTruthy();
  expect(screen.queryByText('Check')).toBeNull();
});

test('M13 settled feedback stays with the event that was confirmed', async () => {
  mockObligations = [reported];
  mockRpc.mockResolvedValue({ error: null });
  const view = render(<ConfirmPayments eventId="e1" />);
  open(); fireEvent.press(screen.getByText("Yes, it's in"));
  await waitFor(() => expect(screen.getByText("Gary's $30.00 is settled")).toBeTruthy());
  view.rerender(<ConfirmPayments eventId="e2" />);
  expect(screen.queryByText(/is settled/)).toBeNull();
});

test('Not yet tells the payer without asking twice, and leaves no settled row or haptic', async () => {
  mockObligations = [reported];
  mockRpc.mockResolvedValue({ error: null });
  render(<ConfirmPayments />);
  open();
  expect(screen.getByText('"Not yet" tells Gary, and the debt stays open.')).toBeTruthy();
  fireEvent.press(screen.getByText('Not yet'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('dispute_payment', { p_obligation_id: 'o1' }));
  await waitFor(() => expect(mockReload).toHaveBeenCalled());
  expect(mockSuccess).not.toHaveBeenCalled();
  expect(screen.queryByText(/is settled/)).toBeNull();
});

test('a failure shows a friendly message, keeps the sheet open and does not settle', async () => {
  mockObligations = [reported];
  mockRpc.mockResolvedValue({ error: { message: 'TypeError: Failed to fetch' } });
  render(<ConfirmPayments />);
  open();
  fireEvent.press(screen.getByText("Yes, it's in"));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
  expect(mockShowAlert.mock.calls[0][1]).not.toMatch(/TypeError|Failed to fetch/);
  expect(mockReload).not.toHaveBeenCalled();
  expect(mockSuccess).not.toHaveBeenCalled();
  expect(screen.getByText("Yes, it's in")).toBeTruthy();
  expect(screen.queryByText(/is settled/)).toBeNull();
});

test('closes a stale check when the payment report changes during a refresh', () => {
  mockObligations = [reported];
  const view = render(<ConfirmPayments />);
  open();
  mockObligations = [{ ...reported, paid_at: '2026-12-11T12:00:00Z' }];
  view.rerender(<ConfirmPayments />);
  expect(screen.queryByText("Yes, it's in")).toBeNull();
  expect(screen.getByText('Check')).toBeTruthy();
  expect(mockRpc).not.toHaveBeenCalled();
});
