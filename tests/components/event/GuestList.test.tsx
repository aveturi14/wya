// Guest list by status, and "Asking to join" (#266). EVT-H4, EVT-E21/E26, INV-H (approve/decline).
import GuestList from '@/components/GuestList';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { makeGuest } from '@/tests/components/support/fixtures';

const guests = [
  makeGuest('a', 'Ann Able', 'yes', { additional_details: 'Vegan', pledge_cents: 500, reliability: { counted: 4, attended: 3, open_debts: 0 } as never }),
  makeGuest('b', 'Bo Best', 'maybe'),
  makeGuest('c', 'Cy Cole', 'invited'),
  makeGuest('d', 'Di Dean', 'no'),
  makeGuest('e', 'Ed Eve', 'requested', { reliability: { counted: 5, attended: 5, open_debts: 0 } as never }),
  makeGuest('f', 'Flo Fry', 'requested'),
];

describe('the host', () => {
  const setup = (over: Partial<React.ComponentProps<typeof GuestList>> = {}) => {
    const fns = { onRemove: jest.fn(), onApprove: jest.fn(), onDecline: jest.fn() };
    render(<GuestList guests={guests} isHost {...fns} {...over} />);
    return fns;
  };

  test('sees every group with its count, people asking first', () => {
    setup();
    expect(screen.getByText('Asking to join')).toBeTruthy();
    for (const l of ['In · 1', 'Maybe · 1', 'Waiting · 1', "Can't go · 1"]) expect(screen.getByText(l)).toBeTruthy();
  });

  test('each guest row says track record, pledge and their note', () => {
    setup();
    expect(screen.getByText('Came to 3 of 4 · pledged $5 · Vegan')).toBeTruthy();
    expect(screen.getAllByText('No track record yet').length).toBe(3);
  });

  test('a person asking shows their record or "New to wya"; Let in and Decline call the handlers', () => {
    const f = setup();
    expect(screen.getByText('Came to 5 of 5')).toBeTruthy();
    expect(screen.getByText('New to wya')).toBeTruthy();
    fireEvent.press(screen.getAllByText('Let in')[0]);
    expect(f.onApprove).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'e' }));
    fireEvent.press(screen.getByLabelText('Decline Flo Fry'));
    expect(f.onDecline).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'f' }));
  });

  test('Remove has a button per guest and passes that guest (EVT-E21)', () => {
    const f = setup();
    fireEvent.press(screen.getByLabelText('Remove Bo Best'));
    expect(f.onRemove).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'b' }));
  });

  test('a debtor gets an "Owes" chip, nobody else does', () => {
    setup({ guests: [makeGuest('x', 'Xi Xu', 'yes', { reliability: { counted: 1, attended: 0, open_debts: 1 } as never }), makeGuest('y', 'Yan Yu', 'yes')] });
    expect(screen.getAllByText('Owes').length).toBe(1);
  });

  test('check-in time shows on the row', () => {
    setup({ guests: [makeGuest('x', 'Xi Xu', 'yes', { checked_in_at: '2026-12-10T19:30:00' })] });
    expect(screen.getByText(/here at 7:30 PM/)).toBeTruthy();
  });

  test('a filter chip narrows the list and hides "Asking to join"', () => {
    setup();
    fireEvent.press(screen.getByText('Maybe'));
    expect(screen.queryByText('Asking to join')).toBeNull();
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
    expect(screen.queryByText('Asking to join')).toBeNull();
    expect(screen.queryByText(/track record/)).toBeNull();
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

  test('are marked, not hidden: Someone without a name, a "no account" tag, the note in quotes, and nothing to remove', () => {
    const onRemove = jest.fn();
    render(<GuestList guests={[...guests, ...anon]} isHost onRemove={onRemove} />);
    expect(screen.getByText("Can't go · 3")).toBeTruthy();
    expect(screen.getByText('Someone')).toBeTruthy();
    expect(screen.getByText('Pat')).toBeTruthy();
    expect(screen.getAllByText('no account')).toHaveLength(2);
    expect(screen.getByText('"Have fun! Next time."')).toBeTruthy();
    expect(screen.queryByLabelText('Remove Someone')).toBeNull();
    expect(screen.queryByLabelText('Remove Pat')).toBeNull();
    expect(screen.getByLabelText('Remove Di Dean')).toBeTruthy();
  });
});
