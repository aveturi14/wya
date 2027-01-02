// "Ask for money" (J10): before is a deposit, after is a bill (docs/flows/collections.md, bills.md).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import AskSheet from '@/components/money/AskSheet';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ComponentProps } from 'react';

let mockOcr: object | null = null;
const mockCreate = jest.fn(); const mockReload = jest.fn(); const mockAlert = jest.fn(); const mockRpc = jest.fn(); const mockPush = jest.fn(); const mockPayidSetup = jest.fn();
let mockPayid: string | null = '+61412345678';
let mockPayidFailed = false;
let mockEvents: object[] = [];
let mockMyYes: object[] = [];
jest.mock('@/modules/receipt-ocr', () => ({ __esModule: true, get default() { return mockOcr; } }));
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
jest.mock('@/components/dues/GetPaidCard', () => ({ __esModule: true, default: () => require('react').createElement(require('react-native').Text, null, 'PayID setup card'), useMyPayid: () => ({ payid: mockPayid, loaded: true, failed: mockPayidFailed, reload: mockReload }) }));
jest.mock('@/lib/collections', () => ({ ...jest.requireActual('@/lib/collections'), createCollection: (...args: unknown[]) => mockCreate(...args) }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    from: (table: string) => require('@/tests/components/support/query').query(
      table === 'events' ? { data: mockEvents } : table === 'rsvps' ? { data: mockMyYes }
        : table === 'profiles' ? { data: { full_name: 'Hannah Host' } } : { data: [] }),
  },
}));
jest.mock('@/lib/alert', () => ({ showAlert: (...args: unknown[]) => mockAlert(...args) }));
jest.mock('@/lib/payidPrompt', () => ({ offerPayidSetup: (...a: unknown[]) => mockPayidSetup(...a) }));
jest.mock('@/hooks/useAuth', () => { const user = { id: 'me' }; return { useAuth: () => ({ user }) }; });
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), launchCameraAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })) }));

const dinner = { id: 'e1', title: 'Taco night', theme: 'ocean', date: '2026-12-20T08:00:00Z', cover_image: null, host_id: 'me', kind: 'event' };
const guest = (id: string, name: string, status = 'yes') => ({ user_id: id, full_name: name, avatar_url: null, status });
const guests = [guest('a', 'Ann Able'), guest('b', 'Bo Best'), guest('c', 'Cy Cole'), guest('d', 'Di Maybe', 'maybe')];

beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(new Date('2026-12-11T00:00:00Z')); jest.clearAllMocks();
  mockOcr = null; mockPayid = '+61412345678'; mockPayidFailed = false; mockEvents = [dinner]; mockMyYes = [];
  mockCreate.mockResolvedValue('collection-1');
  mockRpc.mockImplementation(async (fn: string) => ({ data: fn === 'get_guest_list' ? guests : 'new-id', error: null }));
});
afterEach(async () => { await act(async () => {}); jest.useRealTimers(); });

type Props = ComponentProps<typeof AskSheet>;
const show = async (over: Partial<Props> = {}) => {
  const props = { visible: true, onClose: jest.fn(), onDone: jest.fn(), ...over };
  const view = render(<AskSheet {...props} />);
  await act(async () => {});
  await act(async () => {});
  return { ...props, view };
};
/** A collection with no event: what the Money tab opens for someone who hosts nothing. */
const standalone = (over: Partial<Props> = {}) => { mockEvents = []; return show(over); };
const submit = () => screen.getByRole('button', { name: /^Ask/ });
function fill(amount = '12.34', minimum = '2') {
  fireEvent.changeText(screen.getByLabelText('For'), '  Synthetic dinner  ');
  fireEvent.changeText(screen.getByLabelText('Each'), amount);
  fireEvent.changeText(screen.getByLabelText('Need at least'), minimum);
}

test('COL-E26 missing PayID replaces the form and rechecks when asked', async () => {
  mockPayid = null;
  const { view, onClose } = await standalone();
  expect(screen.getByText("First, add your PayID. That's where everyone sends their share.")).toBeTruthy();
  expect(screen.queryByLabelText('For')).toBeNull();
  fireEvent.press(screen.getByText('Done, carry on'));
  expect(mockReload).toHaveBeenCalledTimes(2);
  mockPayid = '+61412345678';
  view.rerender(<AskSheet visible onClose={onClose} />);
  expect(screen.getByLabelText('For')).toBeTruthy();
});

test('ACC-E25 a PayID that could not be read does not ask you to add one', async () => {
  mockPayid = null; mockPayidFailed = true;
  await standalone();
  expect(screen.queryByText('PayID setup card')).toBeNull();
  expect(screen.getByLabelText('For')).toBeTruthy();
});

test('COL-H1 on your own event the button says who and how much, and sends exact cents', async () => {
  const { onClose, onDone } = await show({ eventId: 'e1' });
  expect(screen.getByText('Taco night · 4 going')).toBeTruthy();
  expect(screen.getByLabelText('Need at least')).toHaveProp('value', '3');
  fireEvent.changeText(screen.getByLabelText('For'), '  Synthetic dinner  ');
  fireEvent.changeText(screen.getByLabelText('Each'), '$12.34');
  fireEvent.press(screen.getByText('More options'));
  fireEvent.changeText(screen.getByLabelText('At most'), '4');
  fireEvent.changeText(screen.getByLabelText("Where you'll book"), '  Synthetic venue  ');
  fireEvent.press(screen.getByText('Ask 3 people for $12.34'));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/collect/collection-1'));
  expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ eventId: 'e1', title: 'Synthetic dinner', perPersonCents: 1234, minPeople: 3, maxPeople: 4, note: 'Synthetic venue', deadline: expect.any(Date) }));
  expect(onClose).toHaveBeenCalled();
  expect(onDone).toHaveBeenCalled();
});

test('COL-H3 with no event, the event and optional fields stay empty', async () => {
  await standalone();
  expect(screen.getByText('No event: share a link')).toBeTruthy();
  fill('200', '1');
  expect(screen.getByText(/Funded once 1 person has paid you/)).toBeTruthy();
  fireEvent.press(screen.getByText('Ask for $200.00 each'));
  await waitFor(() => expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ eventId: undefined, perPersonCents: 20000, minPeople: 1, maxPeople: null, note: null })));
});

test('COL-H1 the total it needs follows what is typed', async () => {
  await standalone();
  fill('$60', '6');
  expect(screen.getByText(/Funded once 6 people have paid you and you've confirmed it: \$360\./)).toBeTruthy();
});

test('COL-E3 a decimal comma is cents, not thousands', async () => {
  await standalone();
  fill('60,50', '1');
  expect(screen.getByText('Ask for $60.50 each')).toBeTruthy();
  expect(submit()).toBeEnabled();
});

test.each([['0', '2'], ['0.99', '2'], ['200.01', '2'], ['NaN', '2'], ['12', '0'], ['12', '1.5'], ['12', '201']])('COL-E3 amount %s and minimum %s cannot submit', async (amount, minimum) => {
  await standalone();
  fill(amount, minimum);
  fireEvent.press(submit());
  expect(submit()).toBeDisabled();
  expect(mockCreate).not.toHaveBeenCalled();
});

test.each([['1', "Can't be less than the minimum", true], ['201', "Can't be more than 200", true], ['200', null, false]] as const)('COL-E3 / COL-E27 a maximum of %s', async (max, says, blocked) => {
  await standalone();
  fill();
  fireEvent.press(screen.getByText('More options'));
  fireEvent.changeText(screen.getByLabelText('At most'), max);
  if (says) expect(screen.getByText(says)).toBeTruthy();
  if (blocked) expect(submit()).toBeDisabled(); else expect(submit()).toBeEnabled();
});

test('COL-E3 the shared calendar sets the deadline and only offers the next 60 days', async () => {
  await standalone();
  fill();
  fireEvent.press(screen.getByLabelText(/^Due /));
  expect(screen.getByLabelText('Thursday, 10 December 2026')).toBeDisabled();
  fireEvent.press(screen.getByLabelText('Friday, 18 December 2026'));
  fireEvent.press(submit());
  await waitFor(() => expect(mockCreate).toHaveBeenCalled());
  expect(mockCreate.mock.calls[0][0].deadline.getDate()).toBe(18);
});

test('COL-H1 a refused creation preserves the form and explains recovery', async () => {
  mockCreate.mockRejectedValue(new Error('Failed to fetch'));
  const { onClose } = await standalone();
  fill();
  fireEvent.press(submit());
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith("Couldn't start collecting", expect.stringContaining('Check your connection')));
  expect(screen.getByLabelText('For')).toHaveProp('value', '  Synthetic dinner  ');
  expect(onClose).not.toHaveBeenCalled();
});

test('BILL-E18 without the iPhone reader there is no scan: type or paste, with an optional photo', async () => {
  await show({ eventId: 'e1', prefill: { kind: 'after' } });
  expect(await screen.findByText('Receipt scanning is available in the iPhone app. On the web, type or paste your bill instead.')).toBeTruthy();
  expect(screen.getByText('Type it in')).toBeTruthy();
  expect(screen.getByText('Add a receipt photo')).toBeTruthy();
  expect(screen.queryByText('Scan a receipt')).toBeNull();
  expect(screen.queryByText('Use a photo you took')).toBeNull();
});

test('BILL-H4 with the iPhone reader the camera and library scans are offered as before', async () => {
  mockOcr = {};
  await show({ eventId: 'e1', prefill: { kind: 'after' } });
  expect(await screen.findByText('Scan a receipt')).toBeTruthy();
  expect(screen.getByText('Use a photo you took')).toBeTruthy();
  expect(screen.queryByText(/Receipt scanning is available/)).toBeNull();
});

// COL-E28 / ROLE-D16 (decision 18): only the host collects before an event
test('a guest going only gets "after": no deposit on someone else\'s event', async () => {
  mockEvents = [{ ...dinner, host_id: 'u-host' }];
  mockRpc.mockResolvedValue({ data: [guest('me', 'Pat Payer')], error: null });
  await show({ eventId: 'e1' });
  expect(screen.queryByText('Before: a deposit')).toBeNull();
  expect(screen.queryByLabelText('Each')).toBeNull();
  expect(screen.getByText('Type it in')).toBeTruthy();
});

test('someone who is only maybe is told to say they are in', async () => {
  mockEvents = [{ ...dinner, host_id: 'u-host' }];
  mockRpc.mockResolvedValue({ data: [guest('me', 'Pat Payer', 'maybe')], error: null });
  await show({ eventId: 'e1' });
  expect(screen.getByText("Say you're in to add a bill here.")).toBeTruthy();
});

describe('after: split evenly (was "Who\'s in?", #266)', () => {
  const split = () => show({ eventId: 'e1', prefill: { kind: 'after', how: 'split', what: 'Dinner', total: '120.00' } });
  const press = () => fireEvent.press(submit());

  test('opens filled in, with everyone going ticked', async () => {
    await split();
    expect(screen.getByLabelText('For')).toHaveProp('value', 'Dinner');
    expect(screen.getByLabelText('Total you paid')).toHaveProp('value', '120.00');
    expect(screen.getByText('Hannah (you)')).toBeTruthy();
    expect(screen.getByText('Ask 3 people for about $30.00')).toBeTruthy();
    expect(screen.queryByLabelText(/Di Maybe/)).toBeNull();
  });

  test('everyone in sends no list, so the database uses whoever is going', async () => {
    const { onDone } = await split();
    press();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith('create_split', { p_event_id: 'e1', p_description: 'Dinner', p_total_cents: 12000, p_participants: undefined });
  });

  test('unticking someone updates the share and sends the picked people', async () => {
    await split();
    fireEvent.press(screen.getByLabelText('Cy Cole, in'));
    expect(screen.getByText('Ask 2 people for about $40.00')).toBeTruthy();
    press();
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('create_split', expect.objectContaining({ p_participants: ['me', 'a', 'b'] })));
  });

  test('with only the payer left the button is disabled and says so', async () => {
    await split();
    for (const name of ['Ann Able', 'Bo Best', 'Cy Cole']) fireEvent.press(screen.getByLabelText(`${name}, in`));
    expect(screen.getByText('Pick at least one other person')).toBeTruthy();
    fireEvent.press(screen.getByText('Pick at least one other person'));
    expect(mockRpc).not.toHaveBeenCalledWith('create_split', expect.anything());
  });

  test('without a PayID the database says so, and setup is offered', async () => {
    mockRpc.mockImplementation(async (fn: string) => (fn === 'create_split' ? { error: { hint: 'payid_required', message: 'Add a PayID' } } : { data: guests }));
    await split();
    press();
    await waitFor(() => expect(mockPayidSetup).toHaveBeenCalledWith('Add a PayID'));
  });
});

test('after /bill with lines: they are shown, then become a draft to check', async () => {
  const lines = [{ name: 'Pizza', quantity: 1, amount_cents: 2400, kind: 'item' as const }];
  await show({ eventId: 'e1', prefill: { kind: 'after', lines } });
  expect(screen.getByText('Pizza')).toBeTruthy();
  expect(mockRpc).not.toHaveBeenCalledWith('create_bill', expect.anything());
  fireEvent.press(screen.getByText('Check the bill'));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/receipt/new-id'));
  expect(mockRpc).toHaveBeenCalledWith('create_bill', { p_event_id: 'e1', p_items: lines, p_total_cents: 2400, p_description: undefined });
});
