import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import GetPaidCard from '@/components/dues/GetPaidCard';
import PayIdCard from '@/components/collect/PayIdCard';
import { collectObligation as obligation } from '@/tests/components/support/fixtures';

const mockRpc = jest.fn(); const mockSingle = jest.fn(); const mockSelect = jest.fn(); const mockEq = jest.fn();
const mockAlert = jest.fn(); const mockConfirm = jest.fn(); const mockCopy = jest.fn();
const mockUser = { id: 'guest' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args), from: () => ({ select: (...args: unknown[]) => mockSelect(...args) }) } }));
jest.mock('@/lib/alert', () => ({ showAlert: (...args: unknown[]) => mockAlert(...args), confirmAction: (...args: unknown[]) => mockConfirm(...args) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: (...args: unknown[]) => mockCopy(...args) }));

beforeEach(() => {
  jest.clearAllMocks(); mockSingle.mockResolvedValue({ data: null, error: null }); mockRpc.mockResolvedValue({ data: null, error: null });
  mockSelect.mockImplementation(() => ({ eq: mockEq })); mockEq.mockImplementation(() => ({ maybeSingle: mockSingle }));
  mockConfirm.mockResolvedValue(true); mockCopy.mockResolvedValue(undefined);
});
afterEach(async () => { await act(async () => {}); });

test('ACC-H3 invalid PayID disables Save; a valid mobile saves through the database', async () => {
  render(<GetPaidCard />); await screen.findByLabelText('Your PayID');
  expect(mockSelect).toHaveBeenCalledWith('value'); expect(mockEq).toHaveBeenCalledWith('provider', 'payid');
  fireEvent.changeText(screen.getByLabelText('Your PayID'), 'not a PayID'); expect(screen.getByText('Save')).toBeDisabled();
  fireEvent.press(screen.getByText('Save')); expect(mockRpc).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Your PayID'), '0412 345 678');
  mockSingle.mockResolvedValue({ data: { value: '+61412345678' } }); fireEvent.press(screen.getByText('Save'));
  await screen.findByText('0412 345 678'); expect(mockRpc).toHaveBeenCalledWith('set_payid', { p_value: '0412 345 678' });
  expect(screen.getByText(/Guests see it only while they owe you/)).toBeTruthy();
});

test('ACC-H10 Change preloads the PayID, Cancel keeps it, and Save replaces it', async () => {
  mockSingle.mockResolvedValue({ data: { value: '+61412345678' } }); render(<GetPaidCard />); await screen.findByText('Change');
  fireEvent.press(screen.getByText('Change')); expect(screen.getByLabelText('Your PayID')).toHaveProp('value', '+61412345678');
  fireEvent.changeText(screen.getByLabelText('Your PayID'), 'new@wya.test'); fireEvent.press(screen.getByText('Cancel'));
  expect(screen.getByText('0412 345 678')).toBeTruthy(); expect(mockRpc).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Change')); fireEvent.changeText(screen.getByLabelText('Your PayID'), 'new@wya.test');
  mockSingle.mockResolvedValue({ data: { value: 'new@wya.test' } }); fireEvent.press(screen.getByText('Save'));
  await screen.findByText('new@wya.test'); expect(mockRpc).toHaveBeenCalledWith('set_payid', { p_value: 'new@wya.test' });
});

test('ACC-H8 / ACC-E9 removal asks first, cancellation preserves it and a refusal stays visible', async () => {
  mockSingle.mockResolvedValue({ data: { value: '+61412345678' } }); render(<GetPaidCard />); await screen.findByText('Remove');
  mockConfirm.mockResolvedValueOnce(false); fireEvent.press(screen.getByText('Remove'));
  await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1)); expect(mockRpc).not.toHaveBeenCalled();
  mockRpc.mockResolvedValueOnce({ error: { message: 'You are still owed money' } }); fireEvent.press(screen.getByText('Remove'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Could not remove', 'You are still owed money'));
  expect(screen.getByText('0412 345 678')).toBeTruthy();
  mockSingle.mockResolvedValue({ data: null }); fireEvent.press(screen.getByText('Remove')); await screen.findByLabelText('Your PayID');
  expect(mockRpc).toHaveBeenLastCalledWith('remove_payid');
});

test('ACC-E24 save refusal keeps the entered PayID available to retry', async () => {
  mockRpc.mockResolvedValue({ error: { message: 'Synthetic save refusal' } }); render(<GetPaidCard />); await screen.findByLabelText('Your PayID');
  fireEvent.changeText(screen.getByLabelText('Your PayID'), 'synthetic@wya.test'); fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Could not save', 'Synthetic save refusal'));
  expect(screen.getByLabelText('Your PayID')).toHaveProp('value', 'synthetic@wya.test');
});

test('ACC-E24 offline save and remove say so in plain words, not "Failed to fetch"', async () => {
  const offline = "Can't reach wya right now. Check your connection and try again.";
  mockRpc.mockResolvedValue({ error: { message: 'TypeError: Failed to fetch' } }); render(<GetPaidCard />); await screen.findByLabelText('Your PayID');
  fireEvent.changeText(screen.getByLabelText('Your PayID'), 'synthetic@wya.test'); fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Could not save', offline));
  mockSingle.mockResolvedValue({ data: { value: '+61412345678' } });
  render(<GetPaidCard />); fireEvent.press(await screen.findByText('Remove'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Could not remove', offline));
});

test('ACC-E25 a failed PayID read says so, offers no form to overwrite it with, and can retry', async () => {
  mockSingle.mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' } }); render(<GetPaidCard />);
  await screen.findByText("Couldn't load your PayID. Check your connection and try again.");
  expect(screen.queryByLabelText('Your PayID')).toBeNull(); expect(screen.queryByText('Save')).toBeNull();
  mockSingle.mockResolvedValue({ data: { value: '+61412345678' }, error: null }); fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('0412 345 678')).toBeTruthy();
});

test('PAY-H4 / COL-H2 / M3 payment card shows amount and reason, gets private instructions and copies the raw PayID or the reference', async () => {
  mockRpc.mockResolvedValue({ data: [{ host_name: 'Ava Payer', provider: 'payid', payid: '+61412345678', reference: 'WYA-TEST01' }], error: null });
  render(<PayIdCard obligation={obligation} onChange={jest.fn()} />); await screen.findByText('Reference');
  expect(mockRpc).toHaveBeenCalledWith('get_payment_instructions', { p_obligation_id: obligation.id });
  expect(screen.getByText('$12.34')).toBeTruthy(); expect(screen.getByText('Dinner')).toBeTruthy();
  expect(screen.getByText('In your bank app, pay by PayID')).toBeTruthy(); expect(screen.getByText('0412 345 678')).toBeTruthy();
  jest.useFakeTimers();
  try {
  fireEvent.press(screen.getByLabelText("Copy Ava's PayID")); await waitFor(() => expect(mockCopy).toHaveBeenCalledWith('+61412345678'));
  fireEvent.press(screen.getByLabelText('Copy reference')); await waitFor(() => expect(mockCopy).toHaveBeenCalledWith('WYA-TEST01'));
  await waitFor(() => expect(screen.getAllByText('Copied')).toHaveLength(2)); // each row says so for itself
  expect(screen.getByText(/Check your bank shows/)).toBeTruthy();
  expect(screen.getByText('The reference lets Ava match your payment.')).toBeTruthy();
  act(() => { jest.runOnlyPendingTimers(); });
  expect(screen.queryByText('Copied')).toBeNull();
  } finally { jest.useRealTimers(); }
});

test('M3 a copy the browser refuses says so instead of showing Copied', async () => {
  mockRpc.mockResolvedValue({ data: [{ host_name: 'Ava Payer', provider: 'payid', payid: '+61412345678', reference: 'WYA-TEST01' }], error: null });
  mockCopy.mockRejectedValue(new Error('denied'));
  render(<PayIdCard obligation={obligation} onChange={jest.fn()} />); await screen.findByText('Reference');
  fireEvent.press(screen.getByLabelText('Copy reference'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith("Couldn't copy", expect.any(String)));
  expect(screen.queryByText('Copied')).toBeNull();
});

test('only the payer reports: the card has I\'ve paid and no confirm or dispute action', async () => {
  render(<PayIdCard obligation={obligation} onChange={jest.fn()} />); await screen.findByText('Ask Ava for their PayID.');
  expect(screen.getByText("I've paid Ava")).toBeTruthy();
  expect(screen.queryByText(/Yes, it's in|Not yet|Got it|Not received/)).toBeNull();
});

test('PAY-E2 missing PayID still allows a payment report and does not confirm receipt', async () => {
  const onChange = jest.fn(); render(<PayIdCard obligation={obligation} onChange={onChange} />);
  await screen.findByText('Ask Ava for their PayID.'); fireEvent.press(screen.getByText("I've paid Ava"));
  await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
  expect(mockRpc).toHaveBeenCalledWith('claim_paid', { p_obligation_id: obligation.id });
  expect(mockRpc).not.toHaveBeenCalledWith('confirm_received', expect.anything());
});

test('payment instructions read failure is distinct from no PayID and can retry', async () => {
  mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
  const view = render(<PayIdCard obligation={obligation} onChange={jest.fn()} />);
  await screen.findByText("Couldn't load payment details. Check your connection and try again.");
  expect(screen.queryByText('Ask Ava for their PayID.')).toBeNull();
  mockRpc.mockResolvedValueOnce({ data: [{ host_name: 'Ava Payer', provider: 'payid', payid: '+61412345678', reference: 'WYA-TEST01' }], error: null });
  fireEvent.press(screen.getByText('Try again'));
  expect(screen.getByText('Loading payment details…')).toBeTruthy();
  expect(screen.queryByText('Try again')).toBeNull();
  expect(await screen.findByText('Reference')).toBeTruthy();
  view.unmount();
});

test('COL-E17 failed report gives a friendly error and allows retry', async () => {
  mockRpc.mockImplementation((name: string) => Promise.resolve(name === 'claim_paid' ? { error: { message: 'Failed to fetch' } } : { data: null }));
  const onChange = jest.fn(); render(<PayIdCard obligation={{ ...obligation, status: 'disputed' }} onChange={onChange} />);
  expect(screen.getByText(/hasn.t received your payment/)).toBeTruthy(); fireEvent.press(screen.getByText("I've paid Ava"));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith("Couldn't save that", expect.stringContaining('Check your connection')));
  expect(onChange).not.toHaveBeenCalled(); expect(screen.getByText("I've paid Ava")).toBeEnabled();
});

test('a late PayID response cannot replace the instructions for a different payment', async () => {
  let finishFirst!: () => void;
  mockRpc.mockImplementationOnce(() => new Promise((resolve) => {
    finishFirst = () => resolve({ data: [{ payid: 'first@wya.test', reference: 'WYA-FIRST' }], error: null });
  }));
  mockRpc.mockResolvedValueOnce({ data: [{ payid: 'second@wya.test', reference: 'WYA-SECOND' }], error: null });
  const onChange = jest.fn();
  const view = render(<PayIdCard obligation={obligation} onChange={onChange} />);
  view.rerender(<PayIdCard obligation={{ ...obligation, id: 'second' }} onChange={onChange} />);
  await screen.findByText('second@wya.test');
  await act(async () => { finishFirst(); });
  expect(screen.getByText('second@wya.test')).toBeTruthy();
  expect(screen.queryByText('first@wya.test')).toBeNull();
});
