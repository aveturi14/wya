// "Needs you" on Home: order and one row per kind (#266, #402). HOME-H3.
import NeedsYou, { NeedsYouItem } from '@/components/NeedsYou';
import { fireEvent, render, screen } from '@testing-library/react-native';

const item = (kind: NeedsYouItem['kind'], n: number, over: Partial<NeedsYouItem> = {}): NeedsYouItem => ({
  key: `${kind}${n}`, kind, title: `${kind} title ${n}`, subtitle: `${kind} sub ${n}`, action: `Act ${kind}`, onPress: jest.fn(), ...over,
});

test('renders nothing when there is nothing to do', () => {
  const { toJSON } = render(<NeedsYou items={[]} heading />);
  expect(toJSON()).toBeNull();
});

test('the heading is optional', () => {
  const { rerender } = render(<NeedsYou items={[item('owe', 1)]} />);
  expect(screen.queryByText('Needs you')).toBeNull();
  rerender(<NeedsYou items={[item('owe', 1)]} heading />);
  expect(screen.getByText('Needs you')).toBeTruthy();
});

test('a row shows title, subtitle and its action, and the action fires onPress', () => {
  const i = item('invite', 1, { title: 'Sunday dinner', subtitle: 'From Hannah', action: 'Answer' });
  render(<NeedsYou items={[i]} />);
  expect(screen.getByText('Sunday dinner')).toBeTruthy();
  expect(screen.getByText('From Hannah')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Answer: Sunday dinner'));
  expect(i.onPress).toHaveBeenCalled();
});

test('one row per kind, most urgent first, and none hidden (HOME-H3)', () => {
  const kinds = ['invite', 'collect', 'bill', 'owe', 'confirm', 'moved'] as const;
  render(<NeedsYou items={kinds.map((k) => item(k, 1))} />);
  const titles = screen.getAllByText(/title/).map((n) => n.props.children);
  expect(titles).toEqual(['moved title 1', 'owe title 1', 'confirm title 1', 'bill title 1', 'collect title 1', 'invite title 1']);
});

test.each(['owe', 'confirm', 'collect'] as const)('%s rows group under the first one, which the row opens', (kind) => {
  const first = item(kind, 1, { about: 'Lantern festival' });
  const second = item(kind, 2);
  render(<NeedsYou items={[first, second, item(kind, 3)]} />);
  expect(screen.getByText(`${kind} title 1`)).toBeTruthy();
  expect(screen.getByText('Lantern festival · and 2 more')).toBeTruthy();
  expect(screen.queryByText(`${kind} title 2`)).toBeNull();
  fireEvent.press(screen.getByLabelText(`Act ${kind}: ${kind} title 1`));
  expect(first.onPress).toHaveBeenCalled();
  expect(second.onPress).not.toHaveBeenCalled();
});

test.each([
  ['invite', 'Are you coming? · 2'],
  ['bill', 'What did you have? · 2'],
] as const)('two %s items become one row that counts them', (kind, title) => {
  render(<NeedsYou items={[item(kind, 1, { about: 'Sunday gig' }), item(kind, 2)]} />);
  expect(screen.getByText(title)).toBeTruthy();
  expect(screen.getByText('Sunday gig and 1 more')).toBeTruthy();
});

test('a group falls back to the first subtitle when there is no "about"', () => {
  render(<NeedsYou items={[item('invite', 1), item('invite', 2), item('invite', 3)]} />);
  expect(screen.getByText('invite sub 1 and 2 more')).toBeTruthy();
});

test('a single item of a kind keeps its own title and subtitle', () => {
  render(<NeedsYou items={[item('invite', 1, { about: 'Sunday gig' })]} />);
  expect(screen.getByText('invite title 1')).toBeTruthy();
  expect(screen.getByText('invite sub 1')).toBeTruthy();
});

test('several new dates are one row that counts them (#581)', () => {
  render(<NeedsYou items={[item('moved', 1, { about: 'Beach day' }), item('moved', 2), item('moved', 3)]} />);
  expect(screen.getByText('Still coming? · 3')).toBeTruthy();
  expect(screen.getByText('Beach day and 2 more changed date')).toBeTruthy();
});
