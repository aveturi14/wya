// Guest list by status, and "Asking to join" (#266). EVT-H4, EVT-E21/E26, INV-H (approve/decline).
import GuestList from '@/components/GuestList';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { makeGuest } from '@/tests/components/support/fixtures';

const guests = [
  makeGuest('a', 'Ann Able', 'yes', { additional_details: 'Vegan' }),
  makeGuest('b', 'Bo Best', 'maybe'),
  makeGuest('c', 'Cy Cole', 'invited'),
  makeGuest('d', 'Di Dean', 'no'),
  makeGuest('e', 'Ed Eve', 'requested'),
  makeGuest('f', 'Flo Fry', 'requested'),
];

describe('the host', () => {
  const setup = (over: Partial<React.ComponentProps<typeof GuestList>> = {}) => {
    const fns = { onRemove: jest.fn(), onApprove: jest.fn(), onDecline: jest.fn(), onMore: jest.fn() };
    render(<GuestList guests={guests} isHost {...fns} {...over} />);
    return fns;
  };

  test('sees every group with its count, people asking first; "All" leaves them out', () => {
    setup();
    expect(screen.getByText('Asked to join')).toBeTruthy();
    for (const l of ['In · 1', 'Maybe · 1', 'Waiting · 1', "Can't make it · 1"]) expect(screen.getByText(l)).toBeTruthy();
    expect(screen.getByLabelText('All, 4')).toBeTruthy();
    expect(screen.getByLabelText("Can't, 1")).toBeTruthy();
  });

  test('a row is the name and their note, with no track record, pledge or check-in', () => {
    setup();
    expect(screen.getByText('"Vegan"')).toBeTruthy();
    expect(screen.queryByText(/track record|Came to|pledged|here at|New to wya|Owes/)).toBeNull();
  });

  test('a person asking has Let in and Decline, which call the handlers', () => {
    const f = setup();
    fireEvent.press(screen.getAllByText('Let in')[0]);
    expect(f.onApprove).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'e' }));
    fireEvent.press(screen.getByLabelText('Decline Flo Fry'));
    expect(f.onDecline).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'f' }));
  });

  test('each guest has ••• and passes that guest; removing moved inside it', () => {
    const f = setup();
    expect(screen.queryByLabelText('Remove Bo Best')).toBeNull();
    fireEvent.press(screen.getByLabelText('More for Bo Best'));
    expect(f.onMore).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'b' }));
  });

  test('a filter chip narrows the list and hides "Asking to join"', () => {
    setup();
    fireEvent.press(screen.getByText('Maybe'));
    expect(screen.queryByText('Asked to join')).toBeNull();
    expect(screen.queryByText('In · 1')).toBeNull();
    expect(screen.getByText('Maybe · 1')).toBeTruthy();
  });

  test('without handlers there are no Remove, Let in or Decline buttons', () => {
    render(<GuestList guests={guests} isHost />);
    expect(screen.queryByText('Let in')).toBeNull();
    expect(screen.queryByLabelText(/^Remove /)).toBeNull();
    expect(screen.queryByLabelText(/^Decline /)).toBeNull();
  });

  test('empty list tells the host to share the link (EVT-E26)', () => {
    render(<GuestList guests={[]} isHost />);
    expect(screen.getByText('Nobody has opened your invite yet. Share the link to get the party started.')).toBeTruthy();
  });
});

describe('a guest', () => {
  test('sees only the groups they were sent, no filters, no notes, no asking, no remove (access rules)', () => {
    render(<GuestList guests={[makeGuest('a', 'Ann Able', 'yes', { additional_details: 'Vegan' }), makeGuest('b', 'Bo Best', 'maybe')]} isHost={false} onRemove={jest.fn()} />);
    expect(screen.getByText('In · 1')).toBeTruthy();
    expect(screen.getByText('Maybe · 1')).toBeTruthy();
    expect(screen.queryByText('All')).toBeNull();
    expect(screen.queryByLabelText(/^Remove /)).toBeNull();
    expect(screen.queryByText('Asked to join')).toBeNull();
    expect(screen.queryByText(/asking/i)).toBeNull();
  });

  test('a guest never sees people asking to join, even if rows arrive', () => {
    render(<GuestList guests={[makeGuest('a', 'Ann Able', 'yes'), makeGuest('e', 'Ed Eve', 'requested')]} isHost={false} onApprove={jest.fn()} />);
    expect(screen.queryByText('Ed Eve')).toBeNull();
    expect(screen.queryByText('Let in')).toBeNull();
  });

  test('empty list invites them to be first (EVT-E26)', () => {
    render(<GuestList guests={[]} isHost={false} />);
    expect(screen.getByText("Nobody's said they're going yet. Be the first.")).toBeTruthy();
  });
});

describe('no-account declines (J3, H6)', () => {
  const anon = [
    makeGuest('d1', '', 'no', { full_name: null, no_account: true, additional_details: 'Have fun! Next time.' }),
    makeGuest('d2', 'Pat', 'no', { no_account: true }),
  ];

  test('are marked, not hidden: Someone without a name, a "no account" tag, the note in quotes; the host can remove them', () => {
    const onRemove = jest.fn();
    render(<GuestList guests={[...guests, ...anon]} isHost onRemove={onRemove} onMore={jest.fn()} />);
    expect(screen.getByText("Can't make it · 3")).toBeTruthy();
    expect(screen.getByText('Someone')).toBeTruthy();
    expect(screen.getByText('Pat')).toBeTruthy();
    expect(screen.getAllByText('no account')).toHaveLength(2);
    expect(screen.getByText('"Have fun! Next time."')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Remove Someone'));
    expect(onRemove).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'd1', no_account: true }));
    expect(screen.getByLabelText('Remove Pat')).toBeTruthy();
    // Someone with an account has ••• instead
    expect(screen.getByLabelText('More for Di Dean')).toBeTruthy();
  });
});
