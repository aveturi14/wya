// The Events tab (J7 #321, K1 K2 D5): Needs you, the next-up poster, filters, rows and empty states.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
// HOME-H2, HOME-E4..E9, HOME-E11, HOME-E12, plus the Needs you rows Home builds.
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
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
let mockObligations: object[] = [];
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: mockObligations, reload: jest.fn() }) }));
let mockCollections: object[] = [];
jest.mock('@/lib/collections', () => ({ ...jest.requireActual('@/lib/collections'), useMyCollections: () => ({ collections: mockCollections, reload: jest.fn() }) }));

jest.mock('@/lib/album', () => ({ ...jest.requireActual('@/lib/album'), signPaths: async (paths: string[]) => Object.fromEntries(paths.map((p) => [p, `https://example.test/${p}`])) }));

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
  hosted = []; rsvps = []; bills = []; albums = []; albumsFail = false; mockObligations = []; mockCollections = []; readsFail = false; n = 0;
  wire();
});

// Photos left the phone bar (J1, #315): Home's Recent photos is one way back to albums, You's Albums the other
describe('Recent photos (PHO-H2)', () => {
  const album = (over: object = {}) => ({ event_id: 'e-pics', title: 'Lucio dinner', theme: 'sunset', cover_image: null, starts_at: new Date().toISOString(), photo_count: 2, thumb_paths: ['a/1.jpg', 'a/2.jpg'], is_open: true, ...over });

  test('no strip at all without photos (K1: only when there are photos)', async () => {
    albums = [album({ thumb_paths: [], photo_count: 0 })];
    await open();
    expect(screen.queryByText('Recent photos')).toBeNull();
    expect(screen.queryByLabelText('See all photos')).toBeNull();
  });

  test('See all opens the Photos page', async () => {
    albums = [album()];
    await open();
    fireEvent.press(await screen.findByLabelText('See all photos'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/photos');
  });

  test('the newest thumbnails show, and one opens that event\'s Photos tab', async () => {
    albums = [album()];
    await open();
    const shot = await screen.findAllByLabelText('Photo from Lucio dinner');
    expect(shot).toHaveLength(2);
    fireEvent.press(shot[0]);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/event/[id]', params: { id: 'e-pics', tab: 'photos' } });
  });

  test('at most four thumbnails, taken across albums newest first', async () => {
    albums = [album({ event_id: 'e1', title: 'One', thumb_paths: ['1/a', '1/b', '1/c'] }), album({ event_id: 'e2', title: 'Two', thumb_paths: ['2/a', '2/b'] })];
    await open();
    await screen.findAllByLabelText('Photo from One');
    expect(screen.getAllByLabelText('Photo from One')).toHaveLength(3);
    expect(screen.getAllByLabelText('Photo from Two')).toHaveLength(1);
  });

  test('a failed albums read just leaves the strip out', async () => {
    albumsFail = true;
    await open();
    expect(screen.queryByLabelText(/^Photo from /)).toBeNull();
    expect(screen.queryByText('Recent photos')).toBeNull();
  });
});

describe('first time and empty states', () => {
  test('empty Home: "nothing planned", Plans that actually happen and Plan something (K2, HOME-E5)', async () => {
    await open();
    expect(screen.getByText(/^Hey Pat,/)).toBeTruthy();
    expect(screen.getByText('nothing planned')).toBeTruthy();
    expect(screen.getByText(/Plans that\s+actually happen/)).toBeTruthy();
    expect(screen.getByText("Make an event, send the link, and see who's in.")).toBeTruthy();
    expect(screen.queryByText('Past')).toBeNull();
    expect(screen.queryByText('Upcoming')).toBeNull();
    fireEvent.press(screen.getByText('Plan something'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/create');
  });

  test('only an open event or a maybe coming up: they show as rows, not the empty page (HOME-E6)', async () => {
    hosted = [at(10, { id: 'o1', title: 'Pick a day', kind: 'open' })];
    rsvps = [rsvp(ev({ title: 'Maybe thing' }), 'maybe')];
    await open();
    expect(screen.queryByText('nothing planned')).toBeNull();
    expect(screen.getByText('your week')).toBeTruthy();
    expect(screen.queryByTestId(/^next-up-/)).toBeNull();
    expect(screen.getByLabelText('Pick a day, Time TBD, Hosting')).toBeTruthy();
    expect(screen.getByText('Maybe thing')).toBeTruthy();
  });

  test('nothing coming up but past events: they show under Past so the page is never blank (K2)', async () => {
    hosted = [makeEvent({ id: 'old', title: 'Board games night', date: new Date(Date.now() - 72 * hour).toISOString() })];
    await open();
    expect(screen.getByText('nothing planned')).toBeTruthy();
    expect(screen.getByText('Past')).toBeTruthy();
    fireEvent.press(screen.getByLabelText(/^Board games night, /));
    expect(mockPush).toHaveBeenCalledWith('/event/old');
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

describe('next up (HOME-H2, HOME-E6, HOME-E7)', () => {
  test('the soonest fixed event I host is the poster, with a countdown, and it opens', async () => {
    hosted = [at(72, { id: 'late', title: 'Later thing' }), at(30, { id: 'soon', title: 'Soon thing' })];
    await open();
    fireEvent.press(screen.getByLabelText(/^Next up: Soon thing, /));
    expect(mockPush).toHaveBeenCalledWith('/event/soon');
    expect(screen.getByText('Later thing')).toBeTruthy();
  });

  test('the poster says the day and countdown above it, and where I stand on it', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing', poster_line: 'Bring your appetite' })];
    await open();
    expect(screen.getByText('Next up')).toBeTruthy();
    expect(screen.getByText(/ · (tomorrow|in \d+ (hours?|days?))$/)).toBeTruthy();
    expect(screen.getByText('Bring your appetite')).toBeTruthy();
    expect(screen.getByText(/· Hosting$/)).toBeTruthy();
    expect(screen.getByTestId('next-up-colour')).toBeTruthy();
  });

  test('a photo event is the compact photo card, not a colour poster (P4)', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing', cover_image: 'https://example.test/cover.jpg' })];
    await open();
    expect(screen.getByTestId('next-up-photo')).toBeTruthy();
    expect(screen.queryByTestId('next-up-colour')).toBeNull();
  });

  test('one poster per page: the other events are rows (rule 7)', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing' }), at(60, { id: 'later', title: 'Later thing' })];
    await open();
    expect(screen.getAllByTestId(/^next-up-/)).toHaveLength(1);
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

  test('no fixed event I host or go to: no poster (HOME-E6)', async () => {
    rsvps = [rsvp(ev({ title: 'Maybe thing' }), 'maybe')];
    await open();
    expect(screen.queryByLabelText(/^Next up/)).toBeNull();
    expect(screen.getByText('Maybe thing')).toBeTruthy();
  });
});

describe('filters (HOME-E9, HOME-E11)', () => {
  const seed = () => {
    hosted = [at(30, { id: 'h1', title: 'Hosted one' }), at(60, { id: 'h2', title: 'Hosted two' })];
    rsvps = [
      rsvp(ev({ title: 'Invite A' }), 'invited'),
      rsvp(ev({ title: 'Declined B' }), 'no'),
      rsvp(ev({ title: 'Old C', date: new Date(Date.now() - 48 * hour).toISOString() }), 'yes'),
    ];
  };

  test('Upcoming shows upcoming events except the next-up one', async () => {
    seed();
    await open();
    expect(screen.getByText('Hosted two')).toBeTruthy();
    expect(screen.getByText('Invite A')).toBeTruthy();
    expect(screen.queryByText('Old C')).toBeNull();
  });

  test('a declined event stays on the list as "Can\'t go" (HOME-E9)', async () => {
    seed();
    await open();
    expect(screen.getByText(/Can't go/)).toBeTruthy();
  });

  test('Hosting, Invites and Past each narrow the list; Invites counts unanswered ones', async () => {
    seed();
    await open();
    expect(screen.getByLabelText('Invites, 1')).toBeTruthy();
    fireEvent.press(screen.getByText('Hosting'));
    expect(screen.getByText('Hosted two')).toBeTruthy();
    expect(screen.queryByText('Invite A')).toBeNull();
    fireEvent.press(screen.getByText('Invites'));
    expect(screen.getByText('Invite A')).toBeTruthy();
    expect(screen.queryByText('Hosted two')).toBeNull();
    expect(screen.queryByText('Declined B')).toBeNull();
    fireEvent.press(screen.getByText('Past'));
    expect(screen.getByText('Old C')).toBeTruthy();
  });

  test('an invited row has a quiet Answer button that opens the event', async () => {
    seed();
    await open();
    fireEvent.press(screen.getByLabelText('Answer: Invite A'));
    expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/event\/e\d+$/));
  });

  test.each([
    ['Hosting', 'Nothing hosted coming up. Plan something and invite your people.', () => { rsvps = [rsvp(ev({ title: 'Going one' }), 'yes')]; }],
    ['Invites', "No invites waiting. When someone invites you, it'll land here.", () => { hosted = [at(30, { id: 'h1', title: 'Mine' })]; }],
    ['Past', 'Events you host or go to show up here afterwards.', () => { hosted = [at(30, { id: 'h1', title: 'Mine' })]; }],
  ])('%s with nothing in it has its own line (HOME-E11)', async (chip, line, seed) => {
    seed();
    await open();
    fireEvent.press(screen.getByText(chip));
    expect(screen.getByText(line)).toBeTruthy();
  });

  test('an open event whose earliest time has passed is listed under Past, still Time TBD (HOME-E8)', async () => {
    hosted = [makeEvent({ id: 'o1', title: 'Stale open', kind: 'open', date: new Date(Date.now() - 24 * hour).toISOString() })];
    await open();
    fireEvent.press(screen.getByText('Past'));
    expect(screen.getByText('Time TBD · Hosting')).toBeTruthy();
  });
});

describe('the poster\'s event and the chips', () => {
  test('Hosting leaves the next-up event out, like Upcoming, and says where it went', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing' })];
    await open();
    expect(screen.getByText('Nothing else coming up. Your next one is above.')).toBeTruthy();
    fireEvent.press(screen.getByText('Hosting'));
    expect(screen.queryByLabelText(/^Soon thing, /)).toBeNull();
    expect(screen.getByText("Nothing else you're hosting. Your next one is above.")).toBeTruthy();
  });

  test('other hosted events still list under Hosting', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing' }), at(60, { id: 'later', title: 'Later thing' })];
    await open();
    fireEvent.press(screen.getByText('Hosting'));
    expect(screen.getByLabelText(/^Later thing, /)).toBeTruthy();
    expect(screen.queryByLabelText(/^Soon thing, /)).toBeNull();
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

  test('a split debt asks to pay and opens the pay page; a disputed one says it wasn\'t received', async () => {
    mockObligations = [
      { id: 'o1', role: 'guest', kind: 'split', status: 'owed', amount_cents: 1250, other_name: 'Hannah Host', description: 'Dinner', event_title: 'Sunday dinner', event_id: 'e1' },
      { id: 'o3', role: 'guest', kind: 'collect', status: 'disputed', amount_cents: 2000, other_name: 'Gus Guest', description: 'Deposit', event_title: 'Quiz', event_id: 'e2' },
    ];
    await open();
    expect(screen.getByText('You owe Hannah $12.50')).toBeTruthy();
    expect(screen.getByText('Dinner · Sunday dinner')).toBeTruthy();
    expect(screen.getByText("Gus hasn't received it · Quiz")).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Pay: You owe Hannah $12.50'));
    expect(mockPush).toHaveBeenCalledWith('/pay/o1');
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

  test('Needs you comes before the next-up poster, most urgent first (K1)', async () => {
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

  test('only 3 Needs you rows show, however many there are (HOME-E12)', async () => {
    mockObligations = [1, 2, 3, 4].map((i) => ({ id: `o${i}`, role: 'guest', kind: 'split', status: 'owed', amount_cents: 100 * i, other_name: 'Hannah Host', description: 'Dinner', event_title: 'Sunday dinner', event_id: 'e1' }));
    await open();
    expect(screen.getAllByLabelText(/^Pay: /).length).toBe(3);
    fireEvent.press(screen.getByText('See all 4'));
    expect(screen.getAllByLabelText(/^Pay: /).length).toBe(4);
  });
});
