// "Needs you" on Home: order, grouping and the cap of 3 (#266, J7 #321). HOME-E12, HOME-H3.
import NeedsYou, { NEEDS_YOU_MAX, NeedsYouItem } from '@/components/NeedsYou';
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

test('most urgent first: owe, confirm, bill, collect, invite', () => {
  // Only 3 show, so check the order of the first three from a shuffled list
  render(<NeedsYou items={[item('invite', 1), item('collect', 1), item('bill', 1), item('owe', 1), item('confirm', 1)]} />);
  const titles = screen.getAllByText(/title/).map((n) => n.props.children);
  expect(titles).toEqual(['owe title 1', 'confirm title 1', 'bill title 1']);
});

test('the rest of the order: collect, then invite', () => {
  render(<NeedsYou items={[item('invite', 1), item('collect', 1)]} />);
  const titles = screen.getAllByText(/title/).map((n) => n.props.children);
  expect(titles).toEqual(['collect title 1', 'invite title 1']);
});

test(`never more than ${NEEDS_YOU_MAX} rows (HOME-E12)`, () => {
  render(<NeedsYou items={[item('owe', 1), item('owe', 2), item('owe', 3), item('owe', 4)]} />);
  expect(screen.getAllByText(/owe title/).length).toBe(NEEDS_YOU_MAX);
  expect(screen.queryByText('owe title 4')).toBeNull();
});

test('See all shows the rest in place, and Show fewer puts them away (HOME-E12)', () => {
  render(<NeedsYou items={[item('owe', 1), item('owe', 2), item('owe', 3), item('owe', 4), item('owe', 5)]} />);
  fireEvent.press(screen.getByText('See all 5'));
  expect(screen.getAllByText(/owe title/).length).toBe(5);
  fireEvent.press(screen.getByText('Show fewer'));
  expect(screen.getAllByText(/owe title/).length).toBe(NEEDS_YOU_MAX);
});

test('no See all when everything fits, counting a group as one row', () => {
  render(<NeedsYou items={[item('owe', 1), item('owe', 2), item('invite', 1), item('invite', 2)]} />);
  expect(screen.queryByText(/^See all/)).toBeNull();
});

test.each(['owe', 'confirm'] as const)('%s items stay one per row, never grouped', (kind) => {
  render(<NeedsYou items={[item(kind, 1), item(kind, 2)]} />);
  expect(screen.getByText(`${kind} title 1`)).toBeTruthy();
  expect(screen.getByText(`${kind} title 2`)).toBeTruthy();
});

test.each([
  ['invite', 'Are you coming? · 2'],
  ['bill', 'What did you have? · 2'],
] as const)('two %s items become one grouped row', (kind, title) => {
  render(<NeedsYou items={[item(kind, 1, { about: 'Sunday gig' }), item(kind, 2)]} />);
  expect(screen.getByText(title)).toBeTruthy();
  expect(screen.getByText('Sunday gig and 1 more')).toBeTruthy();
});

test('a group falls back to the first subtitle when there is no "about"', () => {
  render(<NeedsYou items={[item('invite', 1), item('invite', 2), item('invite', 3)]} />);
  expect(screen.getByText('invite sub 1 and 2 more')).toBeTruthy();
});

test('collections are not grouped (no group title)', () => {
  render(<NeedsYou items={[item('collect', 1), item('collect', 2)]} />);
  expect(screen.getByText('collect title 1')).toBeTruthy();
  expect(screen.getByText('collect title 2')).toBeTruthy();
});

test('a single item of a groupable kind keeps its own title', () => {
  render(<NeedsYou items={[item('invite', 1)]} />);
  expect(screen.getByText('invite title 1')).toBeTruthy();
});
