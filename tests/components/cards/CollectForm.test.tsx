// The Collect money sheet: PayID first (COL-E26), and when Start collecting is allowed (COL-E27, #257).
import CollectForm from '@/components/collect/CollectForm';
import { fireEvent, render, screen } from '@testing-library/react-native';

// The sheet's drag needs native gesture code; the form inside it is what's under test
jest.mock('@/components/ui/Sheet', () => {
  const { Text, View } = require('react-native');
  return { __esModule: true, default: ({ visible, subtitle, children, footer }: any) => (visible ? <View><Text>{subtitle}</Text>{children}{footer}</View> : null) };
});
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn(), confirmAction: jest.fn(async () => true) }));
let mockPayid: string | null = null;
const mockReload = jest.fn();
jest.mock('@/components/pledges/GetPaidCard', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>PayID setup card</Text>, useMyPayid: () => ({ payid: mockPayid, loaded: true, reload: mockReload }) };
});

const open = () => render(<CollectForm eventId="e1" eventTitle="Taco night" visible onClose={jest.fn()} onCreated={jest.fn()} />);
const fill = (amount: string, min: string, max = '') => {
  fireEvent.changeText(screen.getByPlaceholderText('Karting at Kart World'), 'Karting');
  fireEvent.changeText(screen.getByPlaceholderText('$60'), amount);
  fireEvent.changeText(screen.getByPlaceholderText('6 people'), min);
  if (max) fireEvent.changeText(screen.getByPlaceholderText('No limit'), max);
};
// The primary button is the only one whose label starts with Start or Collect
const startButton = () => screen.getByText(/^(Start collecting|Collect \$)/);
const disabled = () => {
  let node: any = startButton();
  while (node && node.props?.accessibilityState?.disabled === undefined) node = node.parent;
  return node?.props.accessibilityState.disabled === true;
};

beforeEach(() => { mockPayid = null; mockReload.mockReset(); });

// COL-E26
test('with no PayID the form is replaced by "add your PayID first", and there is no Start button', () => {
  open();
  expect(screen.getByText("First, add your PayID. That's where everyone sends their share.")).toBeTruthy();
  expect(screen.getByText('PayID setup card')).toBeTruthy();
  expect(screen.queryByPlaceholderText('Karting at Kart World')).toBeNull();
  expect(screen.queryByText('Start collecting')).toBeNull();
});

test('"Done, carry on" checks for the PayID again', () => {
  open();
  fireEvent.press(screen.getByText('Done, carry on'));
  expect(mockReload).toHaveBeenCalled();
});

describe('with a PayID', () => {
  beforeEach(() => { mockPayid = 'host@wya.test'; });

  test('names the event and starts disabled', () => {
    open();
    expect(screen.getByText('For Taco night. Everyone pays you by PayID before you book.')).toBeTruthy();
    expect(screen.getByText('Start collecting')).toBeTruthy();
    expect(disabled()).toBe(true);
  });

  test('a filled form shows the total it needs and the button says what each person pays', () => {
    open();
    fill('$60', '6');
    expect(screen.getByText(/Funded once 6 people have paid you and you've confirmed it: \$360\./)).toBeTruthy();
    expect(screen.getByText('Collect $60 each')).toBeTruthy();
    expect(disabled()).toBe(false);
  });

  test('one person reads "1 person has"', () => {
    open();
    fill('$60', '1');
    expect(screen.getByText(/Funded once 1 person has paid you/)).toBeTruthy();
  });

  // COL-E27: the form stops what it can; the database is the last word
  test.each([
    ['under $1', '$0.50', '6', ''],
    ['over 200 people needed', '$60', '201', ''],
    ['a maximum below the minimum', '$60', '6', '4'],
  ])('%s keeps the button off', (_name, amount, min, max) => {
    open();
    fill(amount, min, max);
    expect(disabled()).toBe(true);
  });
});
