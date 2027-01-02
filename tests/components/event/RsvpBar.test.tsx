// A guest's answer: three buttons, then one status line with Change (#318). EVT-H2..H8, EVT-E1..E3.
import RsvpBar from '@/components/event/RsvpBar';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { inHours, makeEvent, makeRsvp } from '@/tests/components/support/fixtures';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

type Props = Partial<React.ComponentProps<typeof RsvpBar>>;
const setup = (props: Props = {}) => {
  const onAnswer = jest.fn(async () => true);
  render(<RsvpBar event={makeEvent()} rsvp={makeRsvp({ status: 'invited' })} spotsLeft={null} onAnswer={onAnswer} {...props} />);
  return onAnswer;
};

test("an unanswered guest sees I'm in, Maybe and Can't go, and each answers", () => {
  const onAnswer = setup();
  fireEvent.press(screen.getByText("I'm in"));
  fireEvent.press(screen.getByText('Maybe'));
  fireEvent.press(screen.getByText("Can't go"));
  expect(onAnswer.mock.calls.map((c: unknown[]) => c[0])).toEqual(['yes', 'maybe', 'no']);
  expect(screen.queryByText('Change')).toBeNull();
});

test.each([
  ['yes', "You're in"],
  ['maybe', "You're a maybe"],
  ['no', "You can't make it"],
])('after answering %s, one status line says so and the buttons are gone (EVT-H2)', (status, words) => {
  setup({ rsvp: makeRsvp({ status: status as 'yes' }) });
  expect(screen.getByText(words)).toBeTruthy();
  expect(screen.queryByText('Maybe')).toBeNull();
  expect(screen.queryByText("I'm in")).toBeNull();
});

test('Change brings the buttons back, and a saved answer collapses them again', async () => {
  const onAnswer = setup({ rsvp: makeRsvp({ status: 'yes' }) });
  fireEvent.press(screen.getByText('Change'));
  fireEvent.press(screen.getByText('Maybe'));
  expect(onAnswer).toHaveBeenCalledWith('maybe');
  await waitFor(() => expect(screen.getByText('Change')).toBeTruthy());
});

test('a refused answer leaves the buttons up to try again', async () => {
  const onAnswer = jest.fn(async () => false);
  setup({ rsvp: makeRsvp({ status: 'maybe' }), onAnswer });
  fireEvent.press(screen.getByText('Change'));
  fireEvent.press(screen.getByText("I'm in"));
  await waitFor(() => expect(onAnswer).toHaveBeenCalled());
  expect(screen.queryByText('Change')).toBeNull();
});

describe('once the event is over (EVT-E24, #519)', () => {
  const over = makeEvent({ date: inHours(-48) });
  test.each([['yes', "You're in"], ['maybe', "You're a maybe"], ['no', "You can't make it"]])('an answer of %s stays, with no Change', (status, words) => {
    setup({ event: over, rsvp: makeRsvp({ status: status as 'yes' }), spotsLeft: 0 });
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.queryByText('Change')).toBeNull();
    expect(screen.queryByText(/You can still say Maybe/)).toBeNull();
  });
  test('someone who never answered still can', () => {
    const onAnswer = setup({ event: over });
    fireEvent.press(screen.getByText("I'm in"));
    expect(onAnswer).toHaveBeenCalledWith('yes');
  });
  test('an open event with no time set can still be changed', () => {
    setup({ event: makeEvent({ date: inHours(-48), kind: 'open' }), rsvp: makeRsvp({ status: 'yes' }) });
    expect(screen.getByText('Change')).toBeTruthy();
  });
});

describe('once the event has started (EVT-E24, #519)', () => {
  const on = makeEvent({ date: inHours(-1) });
  test("someone Going can't change it, so they can't back out of sharing the cost", () => {
    setup({ event: on, rsvp: makeRsvp({ status: 'yes' }) });
    expect(screen.getByText("You're in")).toBeTruthy();
    expect(screen.queryByText('Change')).toBeNull();
  });
  test.each(['maybe', 'no'] as const)('someone who said %s can still say they came', (status) => {
    const onAnswer = setup({ event: on, rsvp: makeRsvp({ status }) });
    fireEvent.press(screen.getByText('Change'));
    fireEvent.press(screen.getByText("I'm in"));
    expect(onAnswer).toHaveBeenCalledWith('yes');
  });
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

describe('after a date change (EVT-H16, #581)', () => {
  const moved = (status: 'yes' | 'maybe' | 'no', date = '2099-02-20T19:00:00') =>
    ({ event: makeEvent({ date }), rsvp: makeRsvp({ status, answered_for: '2099-02-12T19:00:00' }) });

  test('the question takes the place of "You\'re in", with both dates', () => {
    const onAnswer = setup(moved('yes'));
    expect(screen.getByText('The date changed')).toBeTruthy();
    expect(screen.getByText("You said you're in. Still coming?")).toBeTruthy();
    expect(screen.getByText('Now Fri 20 Feb · 7:00 PM')).toBeTruthy();
    expect(screen.getByText('Was Thu 12 Feb · 7:00 PM')).toBeTruthy();
    expect(screen.getByText('You stay in until you answer.')).toBeTruthy();
    expect(screen.queryByText('Change')).toBeNull();
    ['Still in', 'Maybe', "Can't go"].forEach((b) => fireEvent.press(screen.getByText(b)));
    expect(onAnswer.mock.calls.map((c: unknown[]) => c[0])).toEqual(['yes', 'maybe', 'no']);
  });

  test('someone who said maybe is asked in those words', () => {
    setup(moved('maybe'));
    expect(screen.getByText('You said maybe. Can you come on the new date?')).toBeTruthy();
    expect(screen.getByText("I'm in")).toBeTruthy();
    expect(screen.getByText('Still maybe')).toBeTruthy();
  });

  test("a small change, or someone who can't go: the usual line", () => {
    setup(moved('yes', '2099-02-12T19:15:00'));
    expect(screen.getByText("You're in")).toBeTruthy();
    setup(moved('no'));
    expect(screen.getByText("You can't make it")).toBeTruthy();
    expect(screen.queryByText('The date changed')).toBeNull();
  });
});
