// The invite's look (G1, D1, P1, P5): phone and laptop, with and without a photo. J2 #316.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import InviteView, { InvitePreview } from '@/components/invite/InviteView';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
let mockWide = false;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide, width: mockWide ? 1280 : 390, height: 800, contentWidth: 1216 }) }));

const preview = (over: Partial<InvitePreview> = {}): InvitePreview => ({
  event_id: 'e1', title: "Friday dinner at Lucio's", date: '2026-12-19T19:30:00', host_name: 'Hana Host', cover_image: null, theme: 'sunset',
  requires_approval: false, link_status: 'open', poster_line: 'Bring your appetite', stickers: null, venue_name: "Lucio's, Darlinghurst", kind: 'fixed',
  invite_note: null, going_count: 6, maybe_count: 2, deposit_mode: 'none', deposit_cents: 0, cutoff_hours: 24, ...over,
});

beforeEach(() => { mockWide = false; });

describe('on a phone (G1, P1)', () => {
  test('the event, one sticker saying who invited you, the counts, the three answers and the locked address', () => {
    const onAnswer = jest.fn();
    render(<InviteView preview={preview()} onAnswer={onAnswer} onSignIn={jest.fn()} />);
    // Plain page: no colour header or photo backdrop behind the words
    expect(screen.queryByTestId('poster-field')).toBeNull();
    expect(screen.queryByTestId('event-photo')).toBeNull();
    expect(screen.getByText('Bring your appetite')).toBeTruthy();
    expect(screen.getByText('Hana invited you')).toBeTruthy();
    expect(screen.getByText(/by Hana Host/)).toBeTruthy();
    expect(screen.getByText('6 going')).toBeTruthy();
    expect(screen.getByText("The address shows once you're in.")).toBeTruthy();
    fireEvent.press(screen.getByText("I'm in"));
    fireEvent.press(screen.getByText('Maybe'));
    fireEvent.press(screen.getByText("Can't go"));
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['going', 'maybe', 'not_going']);
  });

  test.each([null, '   '])('an empty invite note (%p) leaves no card', (invite_note) => {
    render(<InviteView preview={preview({ invite_note })} onAnswer={jest.fn()} />);
    expect(screen.queryByText('From Hana')).toBeNull();
  });

  test('an open event says Time TBD, and nobody answered yet means no counts line', () => {
    render(<InviteView preview={preview({ kind: 'open', going_count: 0, maybe_count: 0 })} onAnswer={jest.fn()} />);
    expect(screen.getByText(/Time TBD/)).toBeTruthy();
    expect(screen.queryByText(/going/)).toBeNull();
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

  test('a link that needs approval says so under the answers', () => {
    render(<InviteView preview={preview({ requires_approval: true })} onAnswer={jest.fn()} />);
    expect(screen.getByText("Hana approves new guests. The address shows once you're in.")).toBeTruthy();
  });

  test('no pledge or fine wording, even on a legacy pledge event', () => {
    render(<InviteView preview={preview({ deposit_mode: 'pledge', deposit_cents: 2000 })} onAnswer={jest.fn()} />);
    expect(screen.queryByText(/pledge|fine|Only if you don't show/i)).toBeNull();
  });

  test('a photo is framed on the plain page, with no backdrop, and never the address', () => {
    render(<InviteView preview={preview({ cover_image: 'https://example.test/p.jpg' })} onAnswer={jest.fn()} />);
    expect(screen.getByTestId('event-photo')).toBeTruthy();
    expect(screen.queryByTestId('poster-field')).toBeNull();
    expect(screen.queryByText(/Crown St/)).toBeNull();
  });
});

describe('on a laptop (D1, P5)', () => {
  beforeEach(() => { mockWide = true; });

  test('the answer card sits beside the title with "Are you coming?", and names who invited you', () => {
    render(<InviteView preview={preview()} onAnswer={jest.fn()} onSignIn={jest.fn()} />);
    expect(screen.getByText('Are you coming?')).toBeTruthy();
    expect(screen.getByText('Hana')).toBeTruthy();
    expect(screen.getAllByText(/ invited you/)).toHaveLength(1); // in the card; the sticker is only for phones
    expect(screen.getByText("I'm in")).toBeTruthy();
    expect(screen.getByText("The address shows once you're in.")).toBeTruthy();
  });

  test('Sign in is a pill in the top bar; it is gone once signed in', () => {
    const onSignIn = jest.fn();
    const view = render(<InviteView preview={preview()} onAnswer={jest.fn()} onSignIn={onSignIn} />);
    fireEvent.press(screen.getByText('Sign in'));
    expect(onSignIn).toHaveBeenCalled();
    view.rerender(<InviteView preview={preview()} onAnswer={jest.fn()} />);
    expect(screen.queryByText('Sign in')).toBeNull();
  });

  test('a photo and a note sit beside the answer card', () => {
    render(<InviteView preview={preview({ cover_image: 'https://example.test/p.jpg', invite_note: 'Bring a dessert.' })} onAnswer={jest.fn()} />);
    expect(screen.getByTestId('event-photo')).toBeTruthy();
    expect(screen.getByText('Are you coming?')).toBeTruthy();
    expect(screen.getByText('Bring a dessert.')).toBeTruthy();
  });
});

test('on a laptop the header is the one wya logo, still read as a heading', () => {
  mockWide = true;
  render(<InviteView preview={preview()} onAnswer={jest.fn()} />);
  expect(screen.getByRole('header', { name: 'wya' })).toHaveTextContent('wya.');
});
