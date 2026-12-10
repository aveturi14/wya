// Only the person being paid can confirm a payment or say it didn't arrive (#196).
import ConfirmPayments from '@/components/dues/ConfirmPayments';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
const mockShowAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: jest.fn(async () => true) }));
let mockObligations: object[] = [];
const mockReload = jest.fn();
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: mockObligations, reload: mockReload }) }));

// A split debt Gary says he has paid, seen by the person owed (role host)
const reported = {
  id: 'o1', role: 'host', kind: 'split', status: 'paid', paid_via: 'payid', confirmed_at: null,
  event_id: 'e1', amount_cents: 3000, other_name: 'Gary Guest', description: 'Dinner', reference: 'WYA-ABC123',
};

beforeEach(() => { mockRpc.mockReset(); mockShowAlert.mockReset(); mockReload.mockReset(); });

test('the person owed sees the report with Got it and Not received', () => {
  mockObligations = [reported];
  render(<ConfirmPayments />);
  expect(screen.getByText('Gary says they paid you $30')).toBeTruthy();
  expect(screen.getByText('Got it')).toBeTruthy();
  expect(screen.getByText('Not received')).toBeTruthy();
});

test.each([
  ['the debtor', { role: 'guest' }],
  ['a confirmed payment', { confirmed_at: '2026-12-10T00:00:00Z' }],
  ['a debt not yet reported', { status: 'owed' }],
  ['a collection share (confirmed on its own page)', { kind: 'collect' }],
])('shows nothing for %s', (_, change) => {
  mockObligations = [{ ...reported, ...change }];
  render(<ConfirmPayments />);
  expect(screen.queryByText('Got it')).toBeNull();
});

test('only this event when an event id is given', () => {
  mockObligations = [reported, { ...reported, id: 'o2', event_id: 'e2', other_name: 'Jo' }];
  render(<ConfirmPayments eventId="e2" />);
  expect(screen.getByText('Jo says they paid you $30')).toBeTruthy();
  expect(screen.queryByText(/Gary/)).toBeNull();
});

test('Got it confirms and reloads', async () => {
  mockObligations = [reported];
  mockRpc.mockResolvedValue({ error: null });
  render(<ConfirmPayments />);
  fireEvent.press(screen.getByText('Got it'));
  await waitFor(() => expect(mockReload).toHaveBeenCalled());
  expect(mockRpc).toHaveBeenCalledWith('confirm_received', { p_obligation_id: 'o1' });
});

test('Not received disputes after asking', async () => {
  mockObligations = [reported];
  mockRpc.mockResolvedValue({ error: null });
  render(<ConfirmPayments />);
  fireEvent.press(screen.getByText('Not received'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('dispute_payment', { p_obligation_id: 'o1' }));
});

test('a failure shows a friendly message, not the raw error', async () => {
  mockObligations = [reported];
  mockRpc.mockResolvedValue({ error: { message: 'TypeError: Failed to fetch' } });
  render(<ConfirmPayments />);
  fireEvent.press(screen.getByText('Got it'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
  expect(mockShowAlert.mock.calls[0][1]).not.toMatch(/TypeError|Failed to fetch/);
  expect(mockReload).not.toHaveBeenCalled();
});
