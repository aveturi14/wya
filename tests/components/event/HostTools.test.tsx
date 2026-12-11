// The host's row under the poster, and the guest-count bar (#266). EVT-H3 (host view), EVT-E30/E31.
import HostTools from '@/components/event/HostTools';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { makeGuest } from '@/tests/components/support/fixtures';

const guests = [
  makeGuest('a', 'Ann', 'yes'), makeGuest('b', 'Bo', 'yes'), makeGuest('c', 'Cy', 'maybe'),
  makeGuest('d', 'Di', 'invited'), makeGuest('e', 'Ed', 'no'), makeGuest('f', 'Flo', 'requested'),
];
const setup = (props: Partial<React.ComponentProps<typeof HostTools>> = {}) => {
  const fns = { onInvite: jest.fn(), onRemind: jest.fn(), onEdit: jest.fn(), onGuests: jest.fn() };
  render(<HostTools guests={guests} maxGuests={null} {...fns} {...props} />);
  return fns;
};

test('Invite, Remind and Edit each call their handler', () => {
  const f = setup();
  fireEvent.press(screen.getByLabelText('Invite'));
  fireEvent.press(screen.getByLabelText('Remind'));
  fireEvent.press(screen.getByLabelText('Edit'));
  expect(f.onInvite).toHaveBeenCalled();
  expect(f.onRemind).toHaveBeenCalled();
  expect(f.onEdit).toHaveBeenCalled();
});

test('"Who came" only appears when the page says the event has started (EVT-E30)', () => {
  setup();
  expect(screen.queryByLabelText('Who came')).toBeNull();
});
test('"Who came" calls its handler when given', () => {
  const onWhoCame = jest.fn();
  setup({ onWhoCame });
  fireEvent.press(screen.getByLabelText('Who came'));
  expect(onWhoCame).toHaveBeenCalled();
});

test('the bar counts people who were invited, not those asking to join', () => {
  setup();
  expect(screen.getByText('5 invited')).toBeTruthy();
  expect(screen.getByText('2 in')).toBeTruthy();
  expect(screen.getByText('1 maybe')).toBeTruthy();
  expect(screen.getByText('1 waiting')).toBeTruthy();
  expect(screen.getByText('1 asking')).toBeTruthy();
});
test('no "asking" legend when nobody is asking', () => {
  setup({ guests: guests.filter((g) => g.status !== 'requested') });
  expect(screen.queryByText(/asking/)).toBeNull();
});
test('"Full at N" shows only with a guest limit', () => {
  setup({ maxGuests: 12 });
  expect(screen.getByText('Full at 12')).toBeTruthy();
});
test('no limit, no "Full at"', () => {
  setup();
  expect(screen.queryByText(/Full at/)).toBeNull();
});
test('an empty guest list reads 0 invited and does not divide by zero (EVT-E31)', () => {
  setup({ guests: [] });
  expect(screen.getByText('0 invited')).toBeTruthy();
  expect(screen.getByText('0 in')).toBeTruthy();
});
test('tapping the bar opens the guest list, and its label says how it stands', () => {
  const f = setup();
  fireEvent.press(screen.getByLabelText('Guests: 2 in, 1 maybe, 1 waiting. Open the guest list'));
  expect(f.onGuests).toHaveBeenCalled();
});
