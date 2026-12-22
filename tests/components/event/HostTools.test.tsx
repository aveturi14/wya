// The host's tools and request cards (H5, D4). EVT-H3 (host view).
import HostTools, { JoinRequests } from '@/components/event/HostTools';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { makeGuest } from '@/tests/components/support/fixtures';

let mockWide = false;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide, width: mockWide ? 1280 : 390 }) }));
beforeEach(() => { mockWide = false; });

const guests = [
  makeGuest('a', 'Ann', 'yes'), makeGuest('b', 'Bo', 'yes'), makeGuest('c', 'Cy', 'maybe'),
  makeGuest('d', 'Di', 'invited'), makeGuest('e', 'Ed', 'no'), makeGuest('f', 'Flo', 'requested'),
];
const setup = (props: Partial<React.ComponentProps<typeof HostTools>> = {}) => {
  const fns = { onInvite: jest.fn(), onRemind: jest.fn(), onManage: jest.fn(), onGuests: jest.fn() };
  render(<HostTools guests={guests} maxGuests={null} {...fns} {...props} />);
  return fns;
};
const card = /^Who's coming:.*Open the guest list$/;

test('Invite, Remind and Manage each call their handler', () => {
  const f = setup();
  fireEvent.press(screen.getByLabelText('Invite'));
  fireEvent.press(screen.getByLabelText('Remind'));
  fireEvent.press(screen.getByLabelText('Manage'));
  expect(f.onInvite).toHaveBeenCalled();
  expect(f.onRemind).toHaveBeenCalled();
  expect(f.onManage).toHaveBeenCalled();
});

test('the four counts leave out people asking to join, and tapping them opens the list', () => {
  const f = setup();
  fireEvent.press(screen.getByLabelText("Who's coming: 2 in, 1 maybe, 1 waiting, 1 can't. Open the guest list"));
  expect(f.onGuests).toHaveBeenCalled();
});

test('"Full at N" shows only with a guest limit', () => {
  setup({ maxGuests: 12 });
  expect(screen.getByText('Full at 12')).toBeTruthy();
});
test('no limit, no "Full at"', () => {
  setup();
  expect(screen.queryByText(/Full at/)).toBeNull();
});
test('an empty guest list reads zero everywhere', () => {
  setup({ guests: [] });
  expect(screen.getByLabelText("Who's coming: 0 in, 0 maybe, 0 waiting, 0 can't. Open the guest list")).toBeTruthy();
});

test('the laptop rail shows five faces and counts the rest; a phone shows none (D4)', () => {
  const many = Array.from({ length: 50 }, (_, i) => makeGuest(`g${i}`, `Guest ${i}`, 'yes'));
  mockWide = true;
  setup({ guests: many });
  expect(screen.getByText('and 45 more in')).toBeTruthy();
  expect(screen.getByText('See all')).toBeTruthy();
  expect(screen.getByLabelText(card)).toBeTruthy();
});
test('no faces or "See all" on a phone', () => {
  setup({ guests: Array.from({ length: 8 }, (_, i) => makeGuest(`g${i}`, `Guest ${i}`, 'yes')) });
  expect(screen.queryByText('See all')).toBeNull();
  expect(screen.queryByText(/more in/)).toBeNull();
});

describe('requests to join', () => {
  const asking = (n: number) => Array.from({ length: n }, (_, i) => makeGuest(`r${i}`, `Rita ${i}`, 'requested'));
  const cards = (list = asking(1)) => {
    const fns = { onApprove: jest.fn(), onDecline: jest.fn(), onMore: jest.fn() };
    render(<JoinRequests guests={[...guests.slice(0, 5), ...list]} {...fns} />);
    return fns;
  };

  test('each has Let in and Decline for that person', () => {
    const f = cards(asking(2));
    fireEvent.press(screen.getByLabelText('Let in Rita 1'));
    fireEvent.press(screen.getByLabelText('Decline Rita 0'));
    expect(f.onApprove).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'r1' }));
    expect(f.onDecline).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'r0' }));
  });

  test('at most three cards, then the rest open the list', () => {
    const f = cards(asking(5));
    expect(screen.getAllByText('Let in')).toHaveLength(3);
    fireEvent.press(screen.getByText('2 more asking to join'));
    expect(f.onMore).toHaveBeenCalled();
  });

  test('nobody asking, nothing shown', () => {
    cards([]);
    expect(screen.queryByText(/asked to join/)).toBeNull();
  });
});
