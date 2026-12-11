// "/split 120 Dinner": who shared it (#266). CHAT split paths.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import SplitWhoSheet from '@/components/event/SplitWhoSheet';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@/components/ui/Sheet', () => require('./sheetMock'));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

const people = [{ id: 'me', name: 'Pat Payer' }, { id: 'a', name: 'Ann Able' }, { id: 'b', name: 'Bo Best' }, { id: 'c', name: 'Cy Cole' }];
const setup = (over: Partial<React.ComponentProps<typeof SplitWhoSheet>> = {}) => {
  const onConfirm = jest.fn();
  const onClose = jest.fn();
  render(<SplitWhoSheet visible onClose={onClose} description="Dinner" totalCents={12000} people={people} payerId="me" busy={false} onConfirm={onConfirm} {...over} />);
  return { onConfirm, onClose };
};

test('opens with everyone ticked and shows the total and share', () => {
  setup();
  expect(screen.getByText("Who's in?")).toBeTruthy();
  expect(screen.getByText('Dinner · $120')).toBeTruthy();
  expect(screen.getByText('Split between 4 · about $30 each')).toBeTruthy();
  expect(screen.getByText('Pat Payer (you)')).toBeTruthy();
});

test('confirming with everyone in sends null so the database uses whoever is going', () => {
  const { onConfirm } = setup();
  fireEvent.press(screen.getByText('Split between 4 · about $30 each'));
  expect(onConfirm).toHaveBeenCalledWith(null);
});

test('unticking someone updates the share and sends the picked people', () => {
  const { onConfirm } = setup();
  fireEvent.press(screen.getByLabelText('Cy Cole, in'));
  expect(screen.getByText('Not in this one')).toBeTruthy();
  expect(screen.getByText('Split between 3 · about $40 each')).toBeTruthy();
  fireEvent.press(screen.getByText('Split between 3 · about $40 each'));
  expect(onConfirm).toHaveBeenCalledWith(expect.arrayContaining(['me', 'a', 'b']));
  expect(onConfirm.mock.calls[0][0]).not.toContain('c');
});

test('the payer is always in: their row cannot be unticked', () => {
  setup();
  expect(screen.getByText('You paid, so you share it')).toBeTruthy();
  fireEvent.press(screen.getByText('Pat Payer (you)'));
  expect(screen.getByText('Split between 4 · about $30 each')).toBeTruthy();
});

test('with only the payer left the button is disabled and says so', () => {
  const { onConfirm } = setup();
  for (const id of ['Ann Able', 'Bo Best']) fireEvent.press(screen.getByLabelText(`${id}, in`));
  fireEvent.press(screen.getByLabelText('Cy Cole, in'));
  const btn = screen.getByText('Pick at least one other person');
  fireEvent.press(btn);
  expect(onConfirm).not.toHaveBeenCalled();
});

test('closed: nothing is drawn', () => {
  setup({ visible: false });
  expect(screen.queryByText("Who's in?")).toBeNull();
});
