// The Collect money sheet (docs/flows/collect.md): PayID first, what each field allows, what gets sent (#257, #267).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import CollectForm from '@/components/collect/CollectForm';

const mockCreate = jest.fn(); const mockReload = jest.fn(); const mockAlert = jest.fn();
let mockPayid: string | null = '+61412345678';
jest.mock('@/components/pledges/GetPaidCard', () => ({ __esModule: true, default: () => require('react').createElement(require('react-native').Text, null, 'PayID setup card'), useMyPayid: () => ({ payid: mockPayid, loaded: true, reload: mockReload }) }));
jest.mock('@/lib/collections', () => ({ ...jest.requireActual('@/lib/collections'), createCollection: (...args: unknown[]) => mockCreate(...args) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/alert', () => ({ showAlert: (...args: unknown[]) => mockAlert(...args) }));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: (props: object) => require('react').createElement(require('react-native').View, { ...props, testID: 'deadline-picker' }) }));

beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(new Date('2026-12-11T00:00:00Z')); jest.clearAllMocks(); mockPayid = '+61412345678'; mockCreate.mockResolvedValue('collection-1'); });
afterEach(async () => { await act(async () => {}); jest.useRealTimers(); });
function fill(amount = '12.34', minimum = '2') {
  fireEvent.changeText(screen.getByLabelText("What's it for?"), '  Synthetic dinner  ');
  fireEvent.changeText(screen.getByLabelText('Each person pays'), amount);
  fireEvent.changeText(screen.getByLabelText('Need at least'), minimum);
}

test('COL-E26 missing PayID replaces the form and rechecks when asked', () => {
  mockPayid = null; const view = render(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />);
  expect(screen.getByText("First, add your PayID. That's where everyone sends their share.")).toBeTruthy(); expect(screen.getByText('PayID setup card')).toBeTruthy();
  expect(screen.queryByLabelText("What's it for?")).toBeNull(); expect(screen.queryByText('Start collecting')).toBeNull();
  fireEvent.press(screen.getByText('Done, carry on')); expect(mockReload).toHaveBeenCalledTimes(2);
  mockPayid = '+61412345678'; view.rerender(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />);
  expect(screen.getByLabelText("What's it for?")).toBeTruthy();
});

test('COL-H1 valid event form sends trimmed values, exact cents and optional fields', async () => {
  const onCreated = jest.fn(); render(<CollectForm visible eventId="event-1" eventTitle="Dinner" onClose={jest.fn()} onCreated={onCreated} />);
  expect(screen.getByText('Start collecting')).toBeDisabled(); fill('$12.34');
  fireEvent.changeText(screen.getByLabelText('At most'), '4'); fireEvent.changeText(screen.getByLabelText("Where you'll book"), '  Synthetic venue  ');
  expect(screen.getByText(/Funded once 2 people have paid/)).toBeTruthy(); fireEvent.press(screen.getByText('Collect $12.34 each'));
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith('collection-1'));
  expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ eventId: 'event-1', title: 'Synthetic dinner', perPersonCents: 1234, minPeople: 2, maxPeople: 4, note: 'Synthetic venue', deadline: expect.any(Date) }));
  expect(screen.getByLabelText("What's it for?")).toHaveProp('value', '');
});

test('COL-H1 the event form names the event', () => {
  render(<CollectForm visible eventId="e1" eventTitle="Taco night" onClose={jest.fn()} onCreated={jest.fn()} />);
  expect(screen.getByText('For Taco night. Everyone pays you by PayID before you book.')).toBeTruthy();
});

test('COL-H1 the total it needs and the button follow what is typed', () => {
  render(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />); fill('$60', '6');
  expect(screen.getByText(/Funded once 6 people have paid you and you've confirmed it: \$360\./)).toBeTruthy();
  expect(screen.getByText('Collect $60 each')).toBeEnabled();
});

test('COL-H1 one person reads "1 person has"', () => {
  render(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />); fill('$60', '1');
  expect(screen.getByText(/Funded once 1 person has paid you/)).toBeTruthy();
});

test('COL-H3 standalone form leaves event and optional fields empty', async () => {
  render(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />); fill('200', '1');
  expect(screen.getByText(/No event needed/)).toBeTruthy(); fireEvent.press(screen.getByText('Collect $200 each'));
  await waitFor(() => expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ eventId: undefined, perPersonCents: 20000, minPeople: 1, maxPeople: null, note: null })));
});

test('COL-E3 a decimal comma is cents, not thousands', () => {
  render(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />); fill('60,50', '1');
  expect(screen.getByText('Collect $60.50 each')).toBeEnabled();
});

test.each([['0', '2'], ['0.99', '2'], ['200.01', '2'], ['NaN', '2'], ['12', '0'], ['12', '1.5'], ['12', '201']])('COL-E3 amount %s and minimum %s cannot submit', (amount, minimum) => {
  render(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />); fill(amount, minimum);
  // Use the labelled submit button rather than duplicating the money formatter.
  const button = screen.getAllByRole('button').find((node) => node.props.accessibilityState?.disabled);
  if (!button) throw new Error('Expected disabled submit button');
  fireEvent.press(button); expect(mockCreate).not.toHaveBeenCalled();
});

test('COL-E3 maximum below minimum shows the rule; cancellation calls onClose', () => {
  const onClose = jest.fn(); render(<CollectForm visible onClose={onClose} onCreated={jest.fn()} />); fill();
  fireEvent.changeText(screen.getByLabelText('At most'), '1'); expect(screen.getByText("Can't be less than the minimum")).toBeTruthy();
  expect(screen.getByText('Collect $12.34 each')).toBeDisabled(); fireEvent.press(screen.getByText('Cancel')); expect(onClose).toHaveBeenCalledTimes(1);
});

test('COL-E3 native deadline picker blocks past and over-60-day dates and accepts a correction', () => {
  render(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />); fill();
  const defaultDate = new Date(); defaultDate.setDate(defaultDate.getDate() + 2); defaultDate.setHours(18, 0, 0, 0);
  fireEvent.press(screen.getByText(defaultDate.toLocaleDateString('en-AU', { weekday: 'short', month: 'short', day: 'numeric' })));
  fireEvent(screen.getByTestId('deadline-picker'), 'valueChange', {}, new Date('2026-12-10T00:00:00Z'));
  expect(screen.getByText('Pick a time in the next 60 days')).toBeTruthy(); expect(screen.getByText('Collect $12.34 each')).toBeDisabled();
  fireEvent(screen.getByTestId('deadline-picker'), 'valueChange', {}, new Date('2027-03-01T00:00:00Z'));
  expect(screen.getByText('Collect $12.34 each')).toBeDisabled();
  fireEvent(screen.getByTestId('deadline-picker'), 'valueChange', {}, new Date('2026-12-12T00:00:00Z'));
  expect(screen.queryByText('Pick a time in the next 60 days')).toBeNull(); expect(screen.getByText('Collect $12.34 each')).toBeEnabled();
  fireEvent.press(screen.getByText('Done')); expect(screen.queryByTestId('deadline-picker')).toBeNull();
});

test('COL-H1 a refused creation preserves the form and explains recovery', async () => {
  mockCreate.mockRejectedValue(new Error('Failed to fetch')); const onCreated = jest.fn();
  render(<CollectForm visible onClose={jest.fn()} onCreated={onCreated} />); fill(); fireEvent.press(screen.getByText('Collect $12.34 each'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith("Couldn't start collecting", expect.stringContaining('Check your connection')));
  expect(screen.getByLabelText("What's it for?")).toHaveProp('value', '  Synthetic dinner  '); expect(onCreated).not.toHaveBeenCalled();
});

// COL-E27: the database caps the maximum at 200 too.
test('COL-E27 a maximum above 200 is blocked and says the limit', () => {
  render(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />); fill();
  fireEvent.changeText(screen.getByLabelText('At most'), '201');
  expect(screen.getByText('Collect $12.34 each')).toBeDisabled();
  expect(screen.getByText("Can't be more than 200")).toBeTruthy();
});

test('COL-E27 a maximum of exactly 200 is allowed', () => {
  render(<CollectForm visible onClose={jest.fn()} onCreated={jest.fn()} />); fill();
  fireEvent.changeText(screen.getByLabelText('At most'), '200');
  expect(screen.getByText('Collect $12.34 each')).not.toBeDisabled();
});
