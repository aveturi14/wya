// The invite's look (V1 to V9, #434): phone and laptop, with and without a photo.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import InviteView, { InvitePreview } from '@/components/invite/InviteView';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
let mockWide = false;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide, width: mockWide ? 1280 : 393, height: 852, contentWidth: 1216 }) }));

const preview = (over: Partial<InvitePreview> = {}): InvitePreview => ({
  event_id: 'e1', title: 'Dinner party', date: '2026-12-30T19:00:00', host_name: 'Hannah Host', cover_image: null, theme: 'sunset',
  requires_approval: false, link_status: 'open', poster_line: null, stickers: null, venue_name: "Hannah's place", kind: 'fixed',
  invite_note: null, going_count: 4, maybe_count: 1, deposit_mode: 'none', deposit_cents: 0, cutoff_hours: 24,
  collect_cents: null, collect_deadline: null, ...over,
});
const PHOTO = 'https://example.test/p.jpg';
const deposit = { collect_cents: 2000, collect_deadline: '2099-12-28T12:00:00' };
// The page as one string, to check what comes before what
const order = (...words: string[]) => {
  const page = JSON.stringify(screen.toJSON());
  const at = words.map((w) => page.indexOf(w));
  expect(Math.min(...at)).toBeGreaterThan(-1);
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

beforeEach(() => { mockWide = false; });

const TERMS = "Costs are set by the host. wya doesn't hold or move money, and can't issue refunds or settle disputes. For payments, cancellations and refunds, contact your host directly.";

test.each([['phone', false, null], ['phone, photo', false, PHOTO], ['laptop', true, null], ['laptop, photo', true, PHOTO]])('%s: a deposit brings the money terms, once; no deposit, no terms', (_, wide, cover_image) => {
  mockWide = wide;
  const view = render(<InviteView preview={preview({ cover_image, ...deposit })} onAnswer={jest.fn()} />);
  expect(screen.getAllByText(TERMS)).toHaveLength(1);
  view.rerender(<InviteView preview={preview({ cover_image })} onAnswer={jest.fn()} />);
  expect(screen.queryByText(TERMS)).toBeNull();
});

describe('on a phone', () => {
  test("V1: who invited you, one card of rows, then the three answers, the address line and sign-in", () => {
    const onAnswer = jest.fn();
    render(<InviteView preview={preview()} onAnswer={onAnswer} onSignIn={jest.fn()} />);
    expect(screen.getByText('Hannah Host')).toBeTruthy();
    expect(screen.getByText('invited you')).toBeTruthy();
    expect(screen.getByLabelText('wya')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Dinner party' })).toBeTruthy();
    for (const words of ['When', 'Wed 30 Dec, 7pm', 'Where', "Hannah's place", "Who's coming", '4 going, 1 maybe', "The address shows once you're in.", 'I already have an account']) {
      expect(screen.getByText(words)).toBeTruthy();
    }
    expect(screen.queryByText('Deposit')).toBeNull();
    expect(screen.queryByTestId('event-photo')).toBeNull();
    fireEvent.press(screen.getByText("I'm in"));
    fireEvent.press(screen.getByText('Maybe'));
    fireEvent.press(screen.getByText("Can't go"));
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['going', 'maybe', 'not_going']);
  });

  test('a time off the hour keeps its minutes', () => {
    render(<InviteView preview={preview({ date: '2026-12-30T19:30:00' })} onAnswer={jest.fn()} />);
    expect(screen.getByText('Wed 30 Dec, 7:30pm')).toBeTruthy();
  });

  test('each row hides when it has nothing to say', () => {
    render(<InviteView preview={preview({ venue_name: null, going_count: 0, maybe_count: 0 })} onAnswer={jest.fn()} />);
    expect(screen.getByText('When')).toBeTruthy();
    expect(screen.queryByText('Where')).toBeNull();
    expect(screen.queryByText("Who's coming")).toBeNull();
    expect(screen.queryByText('Deposit')).toBeNull();
  });

  test('a zero count is left out', () => {
    render(<InviteView preview={preview({ maybe_count: 0 })} onAnswer={jest.fn()} />);
    expect(screen.getByText('4 going')).toBeTruthy();
    expect(screen.queryByText(/maybe/)).toBeNull();
  });

  test.each([[null], [PHOTO]])('V2: an open event never shows its stored date (photo: %p)', (cover_image) => {
    render(<InviteView preview={preview({ kind: 'open', cover_image })} onAnswer={jest.fn()} />);
    expect(screen.getByText(/(Not set yet|Date not set yet)\. You'll\s+vote once you're in/)).toBeTruthy();
    expect(screen.queryByText(/30 Dec/)).toBeNull();
  });

  test('V3: a deposit is a row in the card', () => {
    render(<InviteView preview={preview(deposit)} onAnswer={jest.fn()} />);
    expect(screen.getByText('Deposit')).toBeTruthy();
    expect(screen.getByText('$20 by Mon 28 Dec')).toBeTruthy();
  });

  test('V6: under a photo the deposit is its own row, and it never names what it is for', () => {
    render(<InviteView preview={preview({ cover_image: PHOTO, ...deposit })} onAnswer={jest.fn()} />);
    expect(screen.getByText('Deposit')).toBeTruthy();
    expect(screen.getByText('$20')).toBeTruthy();
    expect(screen.getByText("Pay Hannah by Mon 28 Dec, once you're in")).toBeTruthy();
    order('Dinner party', '$20', "I'm in");
  });

  test('a deposit due today says so', () => {
    const tonight = new Date(); tonight.setHours(23, 59, 0, 0);
    render(<InviteView preview={preview({ collect_cents: 2050, collect_deadline: tonight.toISOString() })} onAnswer={jest.fn()} />);
    expect(screen.getByText('$20.50 by today')).toBeTruthy();
  });

  test('V4: a photo, the title and two lines, with no card rows and never the address', () => {
    render(<InviteView preview={preview({ cover_image: PHOTO })} onAnswer={jest.fn()} />);
    expect(screen.getByTestId('event-photo')).toBeTruthy();
    expect(screen.getByText('Wed 30 Dec, 7pm')).toBeTruthy();
    expect(screen.getByText(/Hannah's place/)).toBeTruthy();
    expect(screen.getByText(/4 going, 1 maybe/)).toBeTruthy();
    expect(screen.queryByText('When')).toBeNull();
    expect(screen.queryByText(/Crown St/)).toBeNull();
  });

  test('V7: a tall photo is shown whole, no more than 40% of the screen high', () => {
    render(<InviteView preview={preview({ cover_image: PHOTO })} onAnswer={jest.fn()} />);
    let box = screen.getByTestId('event-photo').parent!;
    while (!box.props.onLayout) box = box.parent!;
    fireEvent(box, 'layout', { nativeEvent: { layout: { width: 353 } } });
    const source = { width: 600, height: 800 };
    fireEvent(screen.getByTestId('event-photo'), 'load', { source, nativeEvent: { source } });
    const style = StyleSheet.flatten(screen.getByTestId('event-photo').props.style);
    expect(style.width).toBeCloseTo(852 * 0.4 * 0.75);
    expect(style.aspectRatio).toBeCloseTo(0.75);
  });

  test("the host's italic line stays above the title, and the note is a bubble with no label", () => {
    render(<InviteView preview={preview({ poster_line: 'come hungry', invite_note: '  Bring a dessert!  ' })} onAnswer={jest.fn()} />);
    order('come hungry', 'Dinner party', 'Bring a dessert!');
    expect(screen.getByText('Bring a dessert!', { normalizer: (v) => v })).toBeTruthy();
    expect(screen.queryByText(/From Hannah/)).toBeNull();
  });

  test.each([null, '   '])('an empty note (%p) leaves no bubble', (invite_note) => {
    render(<InviteView preview={preview({ invite_note })} onAnswer={jest.fn()} />);
    expect(screen.queryByTestId('host-note')).toBeNull();
  });

  test('V5: a link that needs approval has its note after the deposit, and the address line stays', () => {
    render(<InviteView preview={preview({ cover_image: PHOTO, requires_approval: true, ...deposit })} onAnswer={jest.fn()} />);
    expect(screen.getByText(/Hannah approves each guest\./)).toBeTruthy();
    expect(screen.getByText("The address shows once you're in.")).toBeTruthy();
    order('$20', 'approves each guest', "I'm in");
  });

  test('"I already have an account" only shows to someone who is signed out', () => {
    const onSignIn = jest.fn();
    const view = render(<InviteView preview={preview()} onAnswer={jest.fn()} onSignIn={onSignIn} />);
    fireEvent.press(screen.getByText('I already have an account'));
    expect(onSignIn).toHaveBeenCalled();
    view.rerender(<InviteView preview={preview()} onAnswer={jest.fn()} />);
    expect(screen.queryByText('I already have an account')).toBeNull();
  });

  test('while an answer is saving the buttons are blocked', () => {
    const onAnswer = jest.fn();
    render(<InviteView preview={preview()} busy onAnswer={onAnswer} />);
    fireEvent.press(screen.getByText("I'm in"));
    expect(onAnswer).not.toHaveBeenCalled();
  });

  test('no pledge or fine wording, even on a legacy pledge event', () => {
    render(<InviteView preview={preview({ deposit_mode: 'pledge', deposit_cents: 2000 })} onAnswer={jest.fn()} />);
    expect(screen.queryByText(/pledge|fine|\$20|Only if you don't show/i)).toBeNull();
  });

  test('W3 and W4: once there is nothing to answer the plan shrinks to the small card', () => {
    render(<InviteView preview={preview({ cover_image: PHOTO })} onAnswer={jest.fn()} line="has your request" after={<Text>after</Text>} />);
    expect(screen.getByText('has your request')).toBeTruthy();
    expect(screen.getByTestId('event-thumb')).toBeTruthy();
    expect(screen.getByText('Wed 30 Dec, 7pm')).toBeTruthy();
    expect(screen.getByText('after')).toBeTruthy();
    expect(screen.queryByTestId('event-photo')).toBeNull();
    expect(screen.queryByText("I'm in")).toBeNull();
  });

  test('the small card without a photo has the title and date, and "Date not set yet" for an open event', () => {
    render(<InviteView preview={preview({ kind: 'open' })} onAnswer={jest.fn()} after={<Text>after</Text>} />);
    expect(screen.queryByTestId('event-thumb')).toBeNull();
    expect(screen.getByRole('header', { name: 'Dinner party' })).toBeTruthy();
    expect(screen.getByText('Date not set yet')).toBeTruthy();
    expect(screen.queryByText('Where')).toBeNull();
  });
});

describe('on a laptop', () => {
  beforeEach(() => { mockWide = true; });

  test('V8: the plan, and a card beside it with "Are you coming?"; "wya." is in the top bar only', () => {
    render(<InviteView preview={preview()} onAnswer={jest.fn()} onSignIn={jest.fn()} />);
    expect(screen.getByText('Are you coming?')).toBeTruthy();
    expect(screen.getByText('invited you')).toBeTruthy();
    expect(screen.getAllByLabelText('wya')).toHaveLength(1);
    expect(screen.queryByText('I already have an account')).toBeNull();
    order('When', 'Are you coming?', "I'm in", 'Maybe', "Can't go", 'The address shows');
  });

  test('V9: with a photo, the deposit comes before the buttons', () => {
    render(<InviteView preview={preview({ cover_image: PHOTO, requires_approval: true, ...deposit })} onAnswer={jest.fn()} />);
    expect(screen.getByText('$20 deposit.')).toBeTruthy();
    expect(screen.queryByText('Deposit')).toBeNull();
    order('Are you coming?', '$20', 'approves each guest', "I'm in");
  });

  test('without a photo the deposit is a row in the card, not a note as well', () => {
    render(<InviteView preview={preview(deposit)} onAnswer={jest.fn()} />);
    expect(screen.getByText('$20 by Mon 28 Dec')).toBeTruthy();
    expect(screen.queryByText(/\$20 deposit/)).toBeNull();
    order('$20 by Mon 28 Dec', "I'm in");
  });

  test('Sign in is a pill in the top bar; it is gone once signed in', () => {
    const onSignIn = jest.fn();
    const view = render(<InviteView preview={preview()} onAnswer={jest.fn()} onSignIn={onSignIn} />);
    fireEvent.press(screen.getByText('Sign in'));
    expect(onSignIn).toHaveBeenCalled();
    view.rerender(<InviteView preview={preview()} onAnswer={jest.fn()} />);
    expect(screen.queryByText('Sign in')).toBeNull();
  });

  test('W3 and W4: the plan stays on the left and the words take the card; a stopped link shows the small card', () => {
    const view = render(<InviteView preview={preview()} onAnswer={jest.fn()} after={<Text>after</Text>} />);
    expect(screen.getByText('When')).toBeTruthy();
    expect(screen.getByText('after')).toBeTruthy();
    expect(screen.queryByText("I'm in")).toBeNull();
    view.rerender(<InviteView preview={preview()} onAnswer={jest.fn()} after={<Text>after</Text>} small />);
    expect(screen.queryByText('When')).toBeNull();
    expect(screen.getByText('Wed 30 Dec, 7pm')).toBeTruthy();
  });
});

test('on a laptop the header is the one wya logo, still read as a heading', () => {
  mockWide = true;
  render(<InviteView preview={preview()} onAnswer={jest.fn()} />);
  expect(screen.getByRole('header', { name: 'wya' })).toHaveTextContent('wya.');
});
