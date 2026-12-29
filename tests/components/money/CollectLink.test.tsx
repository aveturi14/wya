// The money link page, /c/<code> (M1 and M2, #435): with and without a photo, phone and laptop,
// every state the link can be in, and the safety note on all of the open ones. COL-H3, E13, E14.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import CollectLinkScreen from '@/app/c/[code]';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
let mockWide = false;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide, width: mockWide ? 1280 : 393, height: 852, contentWidth: 1216 }) }));
const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return { supabase: { rpc: (...a: unknown[]) => mockRpc(...a), channel: () => channel, removeChannel: jest.fn(), functions: { invoke: jest.fn() }, auth: { verifyOtp: jest.fn() } } };
});
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn(), confirmAction: jest.fn() }));
const mockPush = jest.fn();
let mockParams: { code: string; go?: string } = { code: 'abc' };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }), useLocalSearchParams: () => mockParams }));
let mockSession: object | null = null;
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: mockSession, loading: false }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));

const PHOTO = 'https://example.test/paint.jpg';
const TERMS = "Costs are set by Hannah. wya doesn't hold or move money, and can't issue refunds or settle disputes. For payments, cancellations and refunds, contact Hannah directly.";
const SAFETY = "When you pay, check your bank shows Hannah Host. If it doesn't, don't send it.";
const PAY_LATER = /You pay Hannah by PayID once they let you in\./;
const preview = (over: object = {}) => ({
  link_status: 'open', id: 'c1', title: 'Paint and sip', merchant_note: null, per_person_cents: 2500, min_people: 4, max_people: 8,
  target_cents: 10000, deadline: '2099-12-30T19:00:00', status: 'open', organiser_name: 'Hannah Host', organiser_avatar: null,
  joined: 3, confirmed: 0, event_image: PHOTO, me: null, ...over,
});
let result: object | null;

beforeEach(() => {
  mockWide = false; mockSession = null; mockParams = { code: 'abc' }; result = preview();
  mockPush.mockReset();
  mockRpc.mockReset().mockImplementation(async (fn: string) => (fn === 'get_collection_preview' ? { data: result, error: null } : { data: { collection_id: 'c1', state: 'requested' }, error: null }));
});

const show = async (over: object = {}) => {
  result = preview(over);
  render(<CollectLinkScreen />);
  await screen.findByText('is collecting money');
};

test('M1: the organiser, the photo, the title, three boxes, the words, the safety note, then the two ways in', async () => {
  await show();
  expect(screen.getAllByText('Hannah Host').length).toBeGreaterThan(0);
  expect(screen.getByTestId('event-photo').props.source).toEqual([{ uri: PHOTO }]);
  expect(screen.getByRole('header', { name: 'Paint and sip' })).toBeTruthy();
  for (const words of ['Each', '$25', 'Pay by', 'Wed 30 Dec', 'In so far', '3 of 8', SAFETY, "I'm in, $25"]) expect(screen.getByText(words)).toBeTruthy();
  expect(screen.getByText(/^Needs 4 people paid by then, or it closes and anyone who paid sorts it out with Hannah\. You pay Hannah by PayID once they let you in\.$/)).toBeTruthy();
  expect(screen.queryByText(/No password needed/)).toBeNull();
  fireEvent.press(screen.getByText('I already have an account'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/c/abc?go=1' } });
});

test.each([['null', null], ['missing (migration not applied)', undefined]])('no photo, event_image %s: the card and notes, and no picture', async (_, event_image) => {
  await show({ event_image });
  expect(screen.queryByTestId('event-photo')).toBeNull();
  expect(screen.getByText("Needs 4 people paid. If that doesn't happen by the deadline, it closes and anyone who paid sorts it out with Hannah.")).toBeTruthy();
  expect(screen.getByText(/Hannah lets each person in/)).toBeTruthy();
  expect(screen.getByText(SAFETY)).toBeTruthy();
  expect(screen.getByText('I already have an account')).toBeTruthy();
});

test.each([['with', PHOTO], ['without', null]])('M2 %s a photo: Sign in at the top, no second sign-in link', async (_, event_image) => {
  mockWide = true;
  await show({ event_image });
  expect(!!screen.queryByTestId('event-photo')).toBe(!!event_image);
  expect(screen.getByText('Needs 4 people paid by Wed 30 Dec, or it closes and anyone who paid sorts it out with Hannah.')).toBeTruthy();
  expect(screen.getByText(PAY_LATER)).toBeTruthy();
  expect(screen.getByText(SAFETY)).toBeTruthy();
  expect(screen.queryByText('I already have an account')).toBeNull();
  // Only signing in: no go=1, or the page would ask to join for someone who never tapped "I'm in"
  fireEvent.press(screen.getByLabelText('Sign in'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/c/abc' } });
});

test('a deadline today keeps its time, and one person reads as a person', async () => {
  const today = new Date();
  today.setHours(23, 59, 0, 0);
  await show({ deadline: today.toISOString(), min_people: 1 });
  expect(screen.getByText('11:59pm today')).toBeTruthy();
  expect(screen.getByText(/^Needs 1 person paid by then/)).toBeTruthy();
});

test('the Booking line shows when there is one', async () => {
  await show({ merchant_note: 'Studio 5, Friday table' });
  expect(screen.getByText('Booking: Studio 5, Friday table')).toBeTruthy();
});

test("I'm in, signed out, opens the sign-in sheet and asks nothing yet", async () => {
  await show();
  expect(screen.queryByText('Email me a code')).toBeNull();
  fireEvent.press(screen.getByText("I'm in, $25"));
  expect(screen.getByText(/You're nearly/)).toBeTruthy();
  expect(screen.getByText('Email me a code')).toBeTruthy();
  expect(mockRpc).not.toHaveBeenCalledWith('request_to_join', expect.anything());
});

// state: [signed in, preview fields, what shows, whether there is still a way in]
const STATES: [string, boolean, object, string | RegExp, boolean][] = [
  ['signed out', false, {}, "I'm in, $25", true],
  ['signed out, closed', false, { status: 'cancelled' }, "This collection isn't taking people any more.", false],
  ['organiser', true, { me: 'organiser' }, "You're collecting this one.", false],
  ['member', true, { me: 'member' }, 'Open the collection', false],
  ['COL-E30 signed out, full', false, { joined: 8 }, "It's full.", false],
  ['COL-E31 approved, no share any more', true, { me: 'approved' }, "I'm in, $25", true],
  ['COL-E31 approved, closed', true, { me: 'approved', status: 'expired' }, "This collection isn't taking people any more.", false],
  ['COL-E31 approved, full', true, { me: 'approved', joined: 8 }, "It's full.", false],
  ['waiting', true, { me: 'requested' }, "Waiting for Hannah to let you in. You don't owe anything until then.", true],
  ['declined', true, { me: 'declined' }, 'Hannah said no to this one.', false],
  ['closed', true, { me: 'none', deadline: '2020-01-01T00:00:00' }, "This collection isn't taking people any more.", false],
  ['full', true, { me: 'none', joined: 8 }, "It's full.", false],
  ['not in yet', true, { me: 'none' }, "I'm in, $25", true],
  ['on the event', true, { me: 'guest' }, "I'm in, $25", true],
];
const LAYOUTS: [string, boolean, string | null][] = [['phone, photo', false, PHOTO], ['phone, no photo', false, null], ['laptop', true, PHOTO]];

describe.each(LAYOUTS)('%s', (_, wide, event_image) => {
  test.each(STATES)('%s: its words, and the whole safety note', async (__, signedIn, over, words, wayIn) => {
    mockWide = wide;
    if (signedIn) mockSession = { user: { id: 'u-me' } };
    await show({ event_image, ...over });
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.getByText(SAFETY)).toBeTruthy();
    // Once, and not to the person collecting
    expect(screen.queryAllByText(TERMS)).toHaveLength((over as { me?: string }).me === 'organiser' ? 0 : 1);
    // The drawn pages say "once they let you in" only to someone who still has to be let in
    if (wide || event_image) expect(!!screen.queryByText(PAY_LATER)).toBe(wayIn);
    expect(!!screen.queryByText('Report this')).toBe(signedIn && (over as { me?: string }).me !== 'organiser');
  });
});

test('COL-E30 signed out, full: no "I\'m in", and on a phone a member can still sign in without asking', async () => {
  await show({ joined: 8 });
  expect(screen.queryByText("I'm in, $25")).toBeNull();
  fireEvent.press(screen.getByText('I already have an account'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/c/abc' } });
});

test('COL-E30 go=1 on a link that filled up meanwhile asks nothing', async () => {
  mockSession = { user: { id: 'u-me' } };
  mockParams = { code: 'abc', go: '1' };
  await show({ me: 'none', joined: 8 });
  expect(mockRpc).not.toHaveBeenCalledWith('request_to_join', expect.anything());
});

test('COL-E37 a preview that fails to load says so, and Try again loads it', async () => {
  mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' } });
  render(<CollectLinkScreen />);
  expect(await screen.findByRole('header', { name: "Couldn't load this link" })).toBeTruthy();
  expect(screen.getByText("Can't reach wya right now. Check your connection and try again.")).toBeTruthy();
  expect(screen.getByText('Go home')).toBeTruthy();
  expect(screen.queryByText("This link doesn't work")).toBeNull();
  fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('is collecting money')).toBeTruthy();
});

test('signed in, I\'m in asks to join', async () => {
  mockSession = { user: { id: 'u-me' } };
  await show({ me: 'none' });
  fireEvent.press(screen.getByText("I'm in, $25"));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('request_to_join', { p_code: 'abc' }));
});

test('back from signing in with go=1, the tap goes through by itself', async () => {
  mockSession = { user: { id: 'u-me' } };
  mockParams = { code: 'abc', go: '1' };
  await show({ me: 'none' });
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('request_to_join', { p_code: 'abc' }));
});

test.each([
  ['COL-E14 turned off', { link_status: 'off', title: 'Paint and sip', organiser_name: 'Hannah Host' }, 'This link is turned off'],
  ['COL-E13 broken', null, "This link doesn't work"],
])('%s: the words and Go home, nothing about money', async (_, row, heading) => {
  result = row;
  render(<CollectLinkScreen />);
  expect(await screen.findByRole('header', { name: heading })).toBeTruthy();
  expect(screen.getByText('Go home')).toBeTruthy();
  expect(screen.queryByText(/hold or move money/)).toBeNull();
  expect(screen.queryByText(/I'm in/)).toBeNull();
});
