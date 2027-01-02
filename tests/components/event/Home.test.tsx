// The Events tab (#402, docs/redesign/HOME-PAGE.md): Needs you, the next-up card, Coming up, the two doors and empty states.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
// HOME-H2, HOME-H3, HOME-E4..E7, plus the Needs you rows Home builds.
import HomeScreen from '@/app/(tabs)/home';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { hour, makeEvent } from '@/tests/components/support/fixtures';
import { query } from '@/tests/components/support/query';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a) } }));
jest.mock('@/lib/events', () => ({ ...jest.requireActual('@/lib/events'), withAddresses: async (e: unknown[]) => e }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]) }));
// A stable object: the pages refetch when `user` changes identity
const mockUser = { id: 'u-me' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser, profile: { full_name: 'Pat Payer' } }) }));
jest.mock('@/hooks/useUnread', () => ({ useUnread: () => ({ refresh: jest.fn(), chats: 0, activity: 4 }) }));
const mockAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
let mockObligations: object[] = [];
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: mockObligations, reload: jest.fn() }) }));
let mockCollections: object[] = [];
jest.mock('@/lib/collections', () => ({ ...jest.requireActual('@/lib/collections'), useMyCollections: () => ({ collections: mockCollections, reload: jest.fn() }) }));

jest.mock('@/lib/album', () => ({ ...jest.requireActual('@/lib/album'), signPaths: async (paths: string[]) => Object.fromEntries(paths.map((p) => [p, `https://example.test/${p}`])) }));

let saves: unknown[][] = [];
let saved: object = { data: [{ id: 'r' }], error: null };
let hosted: object[] = [];
let rsvps: object[] = [];
let bills: object[] = [];
let albums: object[] = [];
let albumsFail = false;
let readsFail = false;
const wire = () => {
  mockRpc.mockImplementation(async (fn: string) => {
    if (fn === 'get_my_albums') return albumsFail ? { data: null, error: { message: 'down' } } : { data: albums, error: null };
    return fn === 'get_my_open_receipts' ? { data: readsFail ? null : bills } : { data: [] };
  });
  mockFrom.mockImplementation((table: string) => ({
    update: (v: object) => { const call: unknown[] = [v]; saves.push(call); return query(saved, call as unknown[][]); },
    select: (cols: string, opts?: { head?: boolean }) => {
      if (opts?.head) return query({ count: 5 });
      if (readsFail) return query({ data: null, error: { message: 'down' } });
      if (table === 'events') return query({ data: hosted });
      return query({ data: cols.includes('event:events') ? rsvps : [] });
    },
  }));
};

const at = (h: number, over: object = {}) => makeEvent({ date: new Date(Date.now() + h * hour).toISOString(), ...over });
const rsvp = (event: object, status: string) => ({ id: `r-${(event as { id: string }).id}`, user_id: 'u-me', status, event });
let n = 0;
const ev = (over: object = {}) => at(48 + n, { id: `e${++n}`, host_id: 'u-host', title: `Event ${n}`, ...over });

const open = async () => { render(<HomeScreen />); await waitFor(() => expect(screen.queryByText(/^Hey /)).toBeTruthy()); };

beforeEach(() => {
  [mockRpc, mockFrom, mockPush].forEach((m) => m.mockReset());
  saves = []; saved = { data: [{ id: 'r' }], error: null };
  hosted = []; rsvps = []; bills = []; albums = []; albumsFail = false; mockObligations = []; mockCollections = []; readsFail = false; n = 0;
  wire();
});

// Photos left the phone bar (J1, #315): Home's Albums row is one way back to albums, You's Albums the other
describe('Albums row (PHO-H2)', () => {
  const album = (over: object = {}) => ({ event_id: 'e-pics', title: 'Lucio dinner', theme: 'sunset', cover_image: null, starts_at: new Date().toISOString(), photo_count: 2, thumb_paths: ['a/1.jpg', 'a/2.jpg'], is_open: true, ...over });
  const thumbs = () => screen.queryAllByTestId('album-thumb', { includeHiddenElements: true }).map((t) => t.props.source);

  test('no row at all without albums', async () => {
    await open();
    expect(screen.queryByText('Albums')).toBeNull();
  });

  test('it counts the albums and opens the Albums page', async () => {
    albums = [album(), album({ event_id: 'e2' })];
    await open();
    expect(await screen.findByText('2 albums')).toBeTruthy();
    fireEvent.press(screen.getByText('Albums'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/photos');
  });

  test('the stack is one picture per album, three at most, the cover while there are no photos', async () => {
    albums = [
      album({ event_id: 'e1', thumb_paths: ['1/a', '1/b'] }),
      album({ event_id: 'e2', thumb_paths: [], photo_count: 0, cover_image: 'https://example.test/cover.jpg' }),
      album({ event_id: 'e3', thumb_paths: ['3/a'] }),
      album({ event_id: 'e4', thumb_paths: ['4/a'] }),
    ];
    await open();
    await screen.findByText('4 albums');
    await waitFor(() => expect(thumbs()).toHaveLength(3));
    expect(JSON.stringify(thumbs())).toMatch(/1\/a.*cover\.jpg.*3\/a/);
  });

  test('an album with nothing to show is still counted', async () => {
    albums = [album({ thumb_paths: [], photo_count: 0 })];
    await open();
    expect(await screen.findByText('1 album')).toBeTruthy();
    expect(thumbs()).toHaveLength(0);
  });

  test('a failed albums read just leaves the row out', async () => {
    albumsFail = true;
    await open();
    expect(screen.queryByText('Albums')).toBeNull();
  });
});

describe('first time and empty states', () => {
  test('empty Home: "nothing planned", Plans that actually happen and Plan something (K2, HOME-E5)', async () => {
    await open();
    expect(screen.getByText(/^Hey Pat,/)).toBeTruthy();
    expect(screen.getByText('nothing planned')).toBeTruthy();
    expect(screen.getByText(/Plans that\s+actually happen/)).toBeTruthy();
    expect(screen.getByText("Make an event, send the link, and see who's in.")).toBeTruthy();
    expect(screen.queryByText('Past events')).toBeNull();
    expect(screen.queryByText('All events')).toBeNull();
    fireEvent.press(screen.getByText('Plan something'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/create');
  });

  test('only an open event or a maybe coming up: they show as rows, not the empty page (HOME-E6)', async () => {
    hosted = [at(10, { id: 'o1', title: 'Pick a day', kind: 'open' })];
    rsvps = [rsvp(ev({ title: 'Maybe thing' }), 'maybe')];
    await open();
    expect(screen.queryByText('nothing planned')).toBeNull();
    expect(screen.getByText('your week')).toBeTruthy();
    expect(screen.queryByTestId('next-up')).toBeNull();
    expect(screen.getByLabelText('Pick a day, Time TBD, Hosting')).toBeTruthy();
    expect(screen.getByText('Maybe thing')).toBeTruthy();
  });

  test('nothing coming up but past events: a Past events row opens All events on Past (K2)', async () => {
    hosted = [makeEvent({ id: 'old', title: 'Board games night', date: new Date(Date.now() - 72 * hour).toISOString() })];
    await open();
    expect(screen.getByText('nothing planned')).toBeTruthy();
    expect(screen.queryByText('Board games night')).toBeNull();
    expect(screen.getByText('1 event')).toBeTruthy();
    fireEvent.press(screen.getByText('Past events'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/events', params: { show: 'past' } });
  });

  test('failed reads say so with Try again, not "Nothing planned yet" (HOME-E4)', async () => {
    readsFail = true;
    await open();
    expect(await screen.findByText("Couldn't load your events")).toBeTruthy();
    expect(screen.queryByText(/Nothing planned/)).toBeNull();
    expect(screen.queryByText('Plan something')).toBeNull();
  });

  test('Try again reloads and shows the events (HOME-E4)', async () => {
    readsFail = true;
    hosted = [at(30, { id: 'soon', title: 'Soon thing' })];
    await open();
    await screen.findByText("Couldn't load your events");
    readsFail = false;
    fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByLabelText(/^Next up: Soon thing, /)).toBeTruthy();
    expect(screen.queryByText("Couldn't load your events")).toBeNull();
  });

  test('the bell opens Activity', async () => {
    await open();
    fireEvent.press(screen.getByLabelText('Activity, 4 unread'));
    expect(mockPush).toHaveBeenCalledWith('/activity');
  });
});

describe('asked to join (HOME-E10)', () => {
  // The database hides the event from someone still waiting, so the row comes back without it
  const waiting = (id: string) => ({ id: `r-${id}`, event_id: id, user_id: 'u-me', status: 'requested', event: null });

  test('a request shows on Home and opens the waiting page', async () => {
    rsvps = [waiting('w1')];
    await open();
    fireEvent.press(screen.getByText('Waiting to be let in'));
    expect(screen.getByText('You asked to join. The host will let you know.')).toBeTruthy();
    expect(mockPush).toHaveBeenCalledWith('/event/w1');
  });

  test('beside other plans, several requests share one row', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing' })];
    rsvps = [waiting('w1'), waiting('w2')];
    await open();
    expect(screen.getByText('2 requests waiting')).toBeTruthy();
  });

  test('no request, no row', async () => {
    await open();
    expect(screen.queryByText('Asked to join')).toBeNull();
  });
});

describe('next up (HOME-H2, HOME-E6, HOME-E7)', () => {
  test('the soonest fixed event I host is the card, with a countdown, and it opens', async () => {
    hosted = [at(72, { id: 'late', title: 'Later thing' }), at(30, { id: 'soon', title: 'Soon thing' })];
    await open();
    fireEvent.press(screen.getByLabelText(/^Next up: Soon thing, /));
    expect(mockPush).toHaveBeenCalledWith('/event/soon');
    expect(screen.getByText('Later thing')).toBeTruthy();
  });

  test('the card has the countdown above it, the host\'s line and where I stand', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing', poster_line: 'Bring your appetite' })];
    await open();
    expect(screen.getByText('Next up')).toBeTruthy();
    expect(screen.getByText(/^(tomorrow|in \d+ (hours?|days?))$/)).toBeTruthy();
    expect(screen.getByText('Bring your appetite')).toBeTruthy();
    expect(screen.getByText(/· Hosting$/)).toBeTruthy();
    expect(screen.queryByTestId('next-up-photo')).toBeNull();
  });

  test('a photo event is the same card with the photo beside the words', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing', cover_image: 'https://example.test/cover.jpg' })];
    await open();
    expect(screen.getByTestId('next-up')).toBeTruthy();
    expect(screen.getByTestId('next-up-photo')).toBeTruthy();
  });

  test('one card per page: the other events are rows', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing' }), at(60, { id: 'later', title: 'Later thing' })];
    await open();
    expect(screen.getAllByTestId('next-up')).toHaveLength(1);
    expect(screen.getByLabelText(/^Later thing, .* · .*, Hosting$/)).toBeTruthy();
  });

  test('an event I am Going to counts; one I am only invited to does not', async () => {
    rsvps = [rsvp(ev({ title: 'Invited only' }), 'invited'), rsvp(ev({ title: 'Going one', date: at(100).date }), 'yes')];
    await open();
    expect(screen.getByLabelText(/^Next up: Going one/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Next up: Invited only/)).toBeNull();
  });

  test('an open event is never next up and shows Time TBD (HOME-E7)', async () => {
    hosted = [at(10, { id: 'o1', title: 'Pick a day', kind: 'open' })];
    await open();
    expect(screen.queryByLabelText(/^Next up/)).toBeNull();
    expect(screen.getByLabelText('Pick a day, Time TBD, Hosting')).toBeTruthy();
    expect(screen.getByText('Time TBD · Hosting')).toBeTruthy();
  });

  test('no fixed event I host or go to: no card (HOME-E6)', async () => {
    rsvps = [rsvp(ev({ title: 'Maybe thing' }), 'maybe')];
    await open();
    expect(screen.queryByLabelText(/^Next up/)).toBeNull();
    expect(screen.getByText('Maybe thing')).toBeTruthy();
  });
});

describe('Coming up and All events (#392)', () => {
  const past = () => at(-48, { id: 'old', title: 'Old C' });

  test('a phone shows the next two after next up, and counts the rest', async () => {
    hosted = [...[1, 2, 3, 4, 5].map((i) => at(30 * i, { id: `h${i}`, title: `Hosted ${i}` })), past()];
    await open();
    expect(screen.getByText('Coming up')).toBeTruthy();
    expect(screen.getByText('Hosted 3')).toBeTruthy();
    expect(screen.queryByText('Hosted 4')).toBeNull();
    expect(screen.queryByText('Old C')).toBeNull();
    expect(screen.getByText('2 more coming · 1 past')).toBeTruthy();
    fireEvent.press(screen.getByText('All events'));
    expect(mockPush).toHaveBeenCalledWith('/events');
  });

  test('with nothing else to show there is no All events row', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing' })];
    await open();
    expect(screen.queryByText('Coming up')).toBeNull();
    expect(screen.queryByText('All events')).toBeNull();
  });

  test('an invited row has a quiet Answer button that opens the event', async () => {
    rsvps = [rsvp(ev({ id: 'inv', title: 'Invite A' }), 'invited')];
    await open();
    fireEvent.press(screen.getByLabelText('Answer: Invite A'));
    expect(mockPush).toHaveBeenCalledWith('/event/inv');
  });

  test('a row shows the photo, or else the day and weekday', async () => {
    const date = new Date(2031, 0, 9, 20).toISOString();
    rsvps = [rsvp(makeEvent({ id: 'm', title: 'Maybe thing', host_id: 'u-host', date }), 'maybe')];
    await open();
    expect(screen.getByText('09', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('THU', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('Needs you on Home', () => {
  // Needs you is drawn only once there is something planned (the first-time page has none)
  beforeEach(() => { hosted = [at(300, { id: 'plan1', title: 'Plan one' })]; });

  test('an unanswered invite becomes "Are you coming?" and opens the event', async () => {
    rsvps = [rsvp(ev({ id: 'inv', title: 'Pub quiz' }), 'invited')];
    await open();
    fireEvent.press(screen.getByLabelText('Answer: Are you coming?'));
    expect(mockPush).toHaveBeenCalledWith('/event/inv');
  });

  const debt = (over: object = {}) => ({ id: 'o1', role: 'guest', kind: 'split', status: 'owed', amount_cents: 1250, other_name: 'Hannah Host', description: 'Dinner', event_title: 'Sunday dinner', event_id: 'e1', ...over });

  test('a split debt asks to pay and opens the pay page', async () => {
    mockObligations = [debt()];
    await open();
    expect(screen.getByText('Dinner · Sunday dinner')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Pay: You owe Hannah $12.50'));
    expect(mockPush).toHaveBeenCalledWith('/pay/o1');
  });

  test('a disputed collection share says it wasn\'t received', async () => {
    mockObligations = [debt({ id: 'o3', kind: 'collect', status: 'disputed', amount_cents: 2000, other_name: 'Gus Guest', description: 'Deposit', event_title: 'Quiz' })];
    await open();
    expect(screen.getByText("Gus hasn't received it · Quiz")).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Pay: Pay Gus $20'));
    expect(mockPush).toHaveBeenCalledWith('/pay/o3');
  });

  test('pledge debts and excuses are gone from Home (pledges are off)', async () => {
    mockObligations = [
      { id: 'o2', role: 'guest', kind: 'pledge', status: 'owed', amount_cents: 500, other_name: 'Hannah Host', event_title: 'Quiz', event_id: 'e2', reason: 'no_show' },
      { id: 'o4', role: 'host', kind: 'pledge', status: 'excuse_pending', amount_cents: 500, other_name: 'Gus Guest', excuse: 'Sick', event_title: 'Quiz', event_id: 'e2' },
    ];
    await open();
    expect(screen.queryByText(/You owe Hannah/)).toBeNull();
    expect(screen.queryByText(/excuse/i)).toBeNull();
  });

  test('someone says they paid my split: Check opens Money, where only I can confirm it', async () => {
    mockObligations = [{ id: 'o5', role: 'host', kind: 'split', status: 'paid', paid_via: 'payid', confirmed_at: null, amount_cents: 1500, other_name: 'Gus Guest', description: 'Pizza', event_title: 'Board games night', event_id: 'e1' }];
    await open();
    expect(screen.getByText('Gus says they paid $15')).toBeTruthy();
    expect(screen.getByText('Pizza · Board games night')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Check: Gus says they paid $15'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/money');
  });

  test('Needs you comes before the next-up card, most urgent first (K1)', async () => {
    rsvps = [rsvp(ev({ id: 'inv', title: 'Pub quiz' }), 'invited')];
    mockObligations = [{ id: 'o1', role: 'guest', kind: 'split', status: 'owed', amount_cents: 2000, other_name: 'Hannah Host', description: 'Deposit', event_title: 'Friday dinner', event_id: 'e1' }];
    await open();
    const order = screen.getAllByText(/^(You owe Hannah \$20|Are you coming\?|Next up)$/).map((n) => n.props.children);
    expect(order).toEqual(['You owe Hannah $20', 'Are you coming?', 'Next up']);
  });

  test('an open bill asks "What did you have?" and opens the receipt', async () => {
    bills = [{ receipt_id: 'r1', event_id: 'e1', event_title: 'Sunday dinner', description: 'Dinner', payer_name: 'Hannah Host', total_cents: 9000, share_cents: null, claimed: false }];
    await open();
    expect(screen.getByText("Sunday dinner · Hannah's bill")).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Pick: What did you have?'));
    expect(mockPush).toHaveBeenCalledWith('/receipt/r1');
  });

  test('a claimed bill asks me to confirm my share', async () => {
    bills = [{ receipt_id: 'r1', event_id: 'e1', event_title: 'Sunday dinner', description: 'Dinner', payer_name: null, total_cents: 9000, share_cents: 3000, claimed: true }];
    await open();
    expect(screen.getByText('Confirm your $30 share')).toBeTruthy();
    expect(screen.getByText("Sunday dinner · Someone's bill")).toBeTruthy();
  });

  test('a started event I host never asks who came (decision 15)', async () => {
    hosted.push(makeEvent({ id: 'past1', title: 'Last night', date: new Date(Date.now() - 3 * hour).toISOString() }));
    await open();
    expect(screen.queryByText(/who came/i)).toBeNull();
    expect(mockFrom).not.toHaveBeenCalledWith('rsvps', expect.anything());
    expect(screen.queryByLabelText(/^Mark: /)).toBeNull();
  });

  test('a collection waiting on me shows as a row with its action', async () => {
    mockCollections = [{ id: 'c1', title: 'Gig tickets', role: 'organiser', status: 'open', requests: 2, to_confirm: 0, refunds_due: 0, per_person_cents: 4000, joined: 3, confirmed: 1, deadline: '2026-12-30T00:00:00Z' }];
    await open();
    expect(screen.getByText('2 people want in')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Review: 2 people want in'));
    expect(mockPush).toHaveBeenCalledWith('/collect/c1');
    // The Collecting section moved to Money (J8): Home only keeps what needs doing
    expect(screen.queryByText('Collecting')).toBeNull();
  });

  test.each([
    [1, 'Gus asked for $40 back'],
    [3, '3 people asked for money back'],
  ])('COL-H14 %i refund request(s): one row that opens the answer, ahead of payments to confirm', async (n, title) => {
    mockCollections = [{ id: 'c1', title: 'Gig tickets', role: 'organiser', status: 'open', requests: 0, to_confirm: 1, refunds_due: n, refund_requests: n, refund_requester_name: 'Gus Grey', per_person_cents: 4000 }];
    await open();
    fireEvent.press(screen.getByLabelText(`Answer: ${title}`));
    expect(mockPush).toHaveBeenCalledWith('/collect/c1?answer=1');
    expect(screen.queryByText('1 payment to confirm')).toBeNull();
  });

  test('a refund due after a cancel still says Refund, not Answer', async () => {
    mockCollections = [{ id: 'c1', title: 'Gig tickets', role: 'organiser', status: 'cancelled', requests: 0, to_confirm: 0, refunds_due: 1, refund_requests: 0, refund_requester_name: null, per_person_cents: 4000 }];
    await open();
    expect(screen.getByLabelText('Refund: Refund 1 person')).toBeTruthy();
  });

  test('debts share one row, so an invite is not hidden behind them (HOME-H3)', async () => {
    mockObligations = [1, 2, 3, 4].map((i) => debt({ id: `o${i}`, amount_cents: 100 * i }));
    rsvps = [rsvp(ev({ id: 'inv', title: 'Pub quiz' }), 'invited')];
    await open();
    expect(screen.getAllByLabelText(/^Pay: /)).toHaveLength(1);
    expect(screen.getByText('Sunday dinner · and 3 more')).toBeTruthy();
    expect(screen.getByLabelText('Answer: Are you coming?')).toBeTruthy();
    expect(screen.queryByText(/^See all/)).toBeNull();
  });
});

describe('a new date to answer (HOME-H13, #581)', () => {
  const moved = (title: string, date: string, was: string, status = 'yes') =>
    ({ ...rsvp(ev({ id: title, title, date }), status), answered_for: was });
  const beach = () => moved('Beach day', '2099-02-21T10:00:00', '2099-02-13T10:00:00');
  const rooftop = () => moved('Rooftop dinner', '2099-02-20T19:00:00', '2099-02-12T19:00:00', 'maybe');

  test('one event: both dates, and Answer opens it', async () => {
    rsvps = [rooftop()];
    await open();
    expect(screen.getByText('Rooftop dinner moved to Fri 20 Feb')).toBeTruthy();
    expect(screen.getByText('7:00 PM · Was Thu 12 Feb')).toBeTruthy();
    expect(screen.getByText(/· New date$/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Answer: Rooftop dinner moved to Fri 20 Feb'));
    expect(mockPush).toHaveBeenCalledWith('/event/Rooftop dinner');
  });

  test('only the time moved', async () => {
    rsvps = [moved('Rooftop dinner', '2099-02-20T21:30:00', '2099-02-20T19:00:00')];
    await open();
    expect(screen.getByText('Rooftop dinner moved to 9:30 PM')).toBeTruthy();
    expect(screen.getByText('Fri 20 Feb · Was 7:00 PM')).toBeTruthy();
  });

  test('several: one row, then one list to answer them in, soonest first', async () => {
    rsvps = [beach(), rooftop()];
    await open();
    fireEvent.press(screen.getByLabelText('Answer: Still coming? · 2'));
    expect(await screen.findByText('2 events changed date. You keep your answer until you change it.')).toBeTruthy();
    expect(screen.getByText('Sat 21 Feb · 10:00 AM', { exact: false })).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Still in: Beach day'));
    await waitFor(() => expect(screen.getByLabelText("Change your answer: You're in")).toBeTruthy());
    expect(saves).toEqual([[{ status: 'yes' }, ['eq', 'event_id', 'Beach day'], ['eq', 'user_id', 'u-me'], ['select', 'id']]]);
    expect(screen.getByLabelText('Still maybe: Rooftop dinner')).toBeTruthy(); // the rest wait
    fireEvent.press(screen.getByLabelText('Open Rooftop dinner'));
    expect(mockPush).toHaveBeenCalledWith('/event/Rooftop dinner');
  });

  test.each([
    [{ data: null, error: { hint: 'event_full', message: 'This event is full.' } }, 'This event is full'],
    [{ data: null, error: { message: 'offline' } }, 'Could not update RSVP'],
    [{ data: [], error: null }, 'Could not update RSVP'],
  ])('an answer that is not saved says so and keeps the buttons', async (result, title) => {
    saved = result;
    rsvps = [beach(), rooftop()];
    await open();
    fireEvent.press(screen.getByLabelText('Answer: Still coming? · 2'));
    fireEvent.press(await screen.findByLabelText("I'm in: Rooftop dinner"));
    await waitFor(() => expect(mockAlert).toHaveBeenCalledWith(title, expect.any(String)));
    expect(screen.getByLabelText("I'm in: Rooftop dinner")).toBeTruthy();
  });
});
