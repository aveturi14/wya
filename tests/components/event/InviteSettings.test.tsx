// What the host controls about who can get in (#266). INV-E26, INV-E27 (field side), CRT-E21, CRT-E24.
import InviteSettings, { DEFAULT_INVITE_LIMITS, expiresAtFor, InviteLimits } from '@/components/InviteSettings';
import { fireEvent, render, screen } from '@testing-library/react-native';

const setup = (value: Partial<InviteLimits> = {}, uses?: number) => {
  const onChange = jest.fn();
  render(<InviteSettings value={{ ...DEFAULT_INVITE_LIMITS, ...value }} onChange={onChange} uses={uses} />);
  return onChange;
};

describe('guest limit and link uses', () => {
  test.each([
    ['Guest limit', 'maxGuests', '12', 12],
    ['Link uses', 'maxUses', '30', 30],
    ['Guest limit', 'maxGuests', '', null],
  ])('%s: typing %j sets %s to %j', (label, key, typed, expected) => {
    const onChange = setup({ maxGuests: 5, maxUses: 5 });
    fireEvent.changeText(screen.getByLabelText(label), typed);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ [key]: expected }));
  });

  test.each(['0', '-3', '2.5', 'abc', '501'])('Guest limit ignores %j (out of range or not a whole number)', (typed) => {
    const onChange = setup();
    fireEvent.changeText(screen.getByLabelText('Guest limit'), typed);
    expect(onChange).not.toHaveBeenCalled();
  });

  test('Link uses ignores 10001 but takes 10000', () => {
    const onChange = setup();
    fireEvent.changeText(screen.getByLabelText('Link uses'), '10001');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByLabelText('Link uses'), '10000');
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ maxUses: 10000 }));
  });
});

test('shows how many people have joined with the link, singular and plural', () => {
  setup({}, 1);
  expect(screen.getByText('1 person has joined with the link so far')).toBeTruthy();
});
test('plural uses', () => {
  setup({}, 4);
  expect(screen.getByText('4 people have joined with the link so far')).toBeTruthy();
});
test('no uses line on the create form', () => {
  setup();
  expect(screen.queryByText(/joined with the link/)).toBeNull();
});

describe('expiry', () => {
  test('offers Never, At the start and In 7 days; picking one reports it', () => {
    const onChange = setup();
    expect(screen.getByText('Never')).toBeTruthy();
    fireEvent.press(screen.getByText('At the start'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ expiry: 'start' }));
    fireEvent.press(screen.getByText('In 7 days'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ expiry: 'week' }));
  });
  test('editing a saved expiry adds that date as an option', () => {
    setup({ expiry: 'keep', savedExpiresAt: '2026-12-25T12:00:00' });
    expect(screen.getByText('Dec 25')).toBeTruthy();
  });
  test('no saved expiry, no date option', () => {
    setup();
    expect(screen.queryByText(/^[A-Z][a-z]{2} \d+$/)).toBeNull();
  });
});

describe('expiresAtFor (CRT-E24)', () => {
  const start = new Date('2026-12-20T19:00:00Z');
  test('never is null', () => expect(expiresAtFor(DEFAULT_INVITE_LIMITS, start)).toBeNull());
  test('start is the event start', () => expect(expiresAtFor({ ...DEFAULT_INVITE_LIMITS, expiry: 'start' }, start)).toBe(start.toISOString()));
  test('keep returns the saved value', () => expect(expiresAtFor({ ...DEFAULT_INVITE_LIMITS, expiry: 'keep', savedExpiresAt: 'x' }, start)).toBe('x'));
  test('week is about 7 days from now', () => {
    const t = new Date(expiresAtFor({ ...DEFAULT_INVITE_LIMITS, expiry: 'week' }, start)!).getTime();
    expect(Math.abs(t - (Date.now() + 7 * 24 * 3_600_000))).toBeLessThan(5000);
  });
});

describe('toggles', () => {
  test('approval and guest sharing report their change', () => {
    const onChange = setup();
    const [approve, share] = screen.getAllByRole('switch');
    fireEvent(approve, 'valueChange', true);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ requiresApproval: true }));
    fireEvent(share, 'valueChange', false);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ allowGuestInvites: false }));
  });
  test('the "can still forward it" warning shows only when nothing restricts the link', () => {
    setup({ allowGuestInvites: false });
    expect(screen.getByText('Anyone you send the link to can still forward it.')).toBeTruthy();
  });
  test.each([
    { requiresApproval: true }, { maxUses: 5 }, { expiry: 'week' as const }, { allowGuestInvites: true },
  ])('no warning once the link is restricted: %j', (over) => {
    setup({ allowGuestInvites: false, ...over });
    expect(screen.queryByText(/can still forward/)).toBeNull();
  });
});
