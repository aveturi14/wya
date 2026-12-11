// A guest's answer row: copy and buttons per state (#266). EVT-H2..H8, EVT-E1..E3, EVT-E7 (app half).
import RsvpBar from '@/components/event/RsvpBar';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { hour, inHours, makeEvent, makeRsvp } from '@/tests/components/support/fixtures';

type Props = Partial<React.ComponentProps<typeof RsvpBar>>;
const setup = (props: Props = {}) => {
  const fns = { onAnswer: jest.fn(), onCheckIn: jest.fn(), onNoteChange: jest.fn(), onMuteHost: jest.fn() };
  render(<RsvpBar event={makeEvent()} rsvp={makeRsvp()} hostName="Hannah" blockedByDebt={false} spotsLeft={null} note="" {...fns} {...props} />);
  return fns;
};

test("an unanswered guest sees I'm in, Maybe and Can't go, and each answers", () => {
  const { onAnswer } = setup();
  fireEvent.press(screen.getByText("I'm in"));
  fireEvent.press(screen.getByText('Maybe'));
  fireEvent.press(screen.getByText("Can't go"));
  expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['yes', 'maybe', 'no']);
});

test('the chosen answer is announced: "You\'re in" and ", your answer"', () => {
  setup({ rsvp: makeRsvp({ status: 'yes' }) });
  expect(screen.getByText("You're in")).toBeTruthy();
  expect(screen.getByLabelText("You're in, your answer")).toBeTruthy();
  expect(screen.getByLabelText('Maybe')).toBeTruthy();
});

test('"I\'m here" shows for a Going guest inside the check-in window and calls onCheckIn', () => {
  const { onCheckIn } = setup({ event: makeEvent({ date: inHours(1) }), rsvp: makeRsvp({ status: 'yes' }) });
  fireEvent.press(screen.getByText("I'm here"));
  expect(onCheckIn).toHaveBeenCalled();
  expect(screen.getByText(/Lets Hannah know you've arrived/)).toBeTruthy();
});

test.each([
  ['more than 2 hours before the start', { date: inHours(5) }, 'yes'],
  ['a Maybe guest', { date: inHours(1) }, 'maybe'],
  ['a guest who said no', { date: inHours(1) }, 'no'],
])("no \"I'm here\" for %s (EVT-E7)", (_, ev, status) => {
  setup({ event: makeEvent(ev), rsvp: makeRsvp({ status: status as 'yes' }) });
  expect(screen.queryByText("I'm here")).toBeNull();
});

test('no "I\'m here" long after the event has ended', () => {
  setup({ event: makeEvent({ date: new Date(Date.now() - 12 * hour).toISOString() }), rsvp: makeRsvp({ status: 'yes' }) });
  expect(screen.queryByText("I'm here")).toBeNull();
});

test('once checked in, the guest sees when instead of the button', () => {
  setup({ event: makeEvent({ date: inHours(1) }), rsvp: makeRsvp({ status: 'yes', checked_in_at: new Date().toISOString() }) });
  expect(screen.queryByText("I'm here")).toBeNull();
  expect(screen.getByText(/You checked in at .*Hannah can see you're here/)).toBeTruthy();
});

describe('seats', () => {
  test.each([
    [0, "It's full. You can still say Maybe."],
    [1, '1 spot left'],
    [4, '4 spots left'],
  ])('%s spots left', (n, text) => {
    setup({ spotsLeft: n });
    expect(screen.getByText(text)).toBeTruthy();
  });
  test('no line for an unlimited event', () => {
    setup({ spotsLeft: null });
    expect(screen.queryByText(/spot/)).toBeNull();
  });
  test('a Going guest is not told it is full', () => {
    setup({ spotsLeft: 0, rsvp: makeRsvp({ status: 'yes' }) });
    expect(screen.queryByText(/full/)).toBeNull();
  });
});

test('a guest who owes the host is told to settle up', () => {
  setup({ blockedByDebt: true });
  expect(screen.getByText('Settle up with Hannah above to RSVP.')).toBeTruthy();
});
test('a Going guest with a debt sees no settle-up line', () => {
  setup({ blockedByDebt: true, rsvp: makeRsvp({ status: 'yes' }) });
  expect(screen.queryByText(/Settle up/)).toBeNull();
});

describe('the note for the host (EVT-H8)', () => {
  test('starts closed; opening it shows the field', () => {
    setup();
    expect(screen.queryByPlaceholderText(/Dietary needs/)).toBeNull();
    fireEvent.press(screen.getByText('Add a note for the host'));
    expect(screen.getByPlaceholderText(/Dietary needs/)).toBeTruthy();
  });
  test('open already when a note exists; Save note re-sends the same answer', () => {
    const { onAnswer } = setup({ rsvp: makeRsvp({ status: 'maybe', additional_details: 'Late' }), note: 'Late' });
    fireEvent.press(screen.getByText('Save note'));
    expect(onAnswer).toHaveBeenCalledWith('maybe');
  });
  test('an unanswered guest has no Save note until they answer', () => {
    setup({ rsvp: makeRsvp({ status: 'invited', additional_details: 'Hi' }), note: 'Hi' });
    expect(screen.queryByText('Save note')).toBeNull();
  });
  test('typing calls onNoteChange', () => {
    const { onNoteChange } = setup({ rsvp: makeRsvp({ additional_details: 'x' }), note: 'x' });
    fireEvent.changeText(screen.getByPlaceholderText(/Dietary needs/), 'No nuts');
    expect(onNoteChange).toHaveBeenCalledWith('No nuts');
  });
});

describe('muting the host (8.8)', () => {
  test('offered to an unanswered guest, and calls onMuteHost', () => {
    const { onMuteHost } = setup();
    fireEvent.press(screen.getByText('Stop direct invites from Hannah'));
    expect(onMuteHost).toHaveBeenCalled();
  });
  test('not offered once the guest has answered', () => {
    setup({ rsvp: makeRsvp({ status: 'yes' }) });
    expect(screen.queryByText(/Stop direct invites/)).toBeNull();
  });
  test('not offered when no handler is given', () => {
    setup({ onMuteHost: undefined });
    expect(screen.queryByText(/Stop direct invites/)).toBeNull();
  });
});
