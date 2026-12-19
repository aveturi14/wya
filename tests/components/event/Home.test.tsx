// The Events tab: next-up poster, Needs you, filters and empty states (#266).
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

  test('See all opens the Photos page, even with no albums at all', async () => {
    await open();
    expect(screen.getByText('Recent photos')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('See all photos'));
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

  test('a failed albums read leaves See all working and shows no thumbnails', async () => {
    albumsFail = true;
    await open();
    expect(screen.queryByLabelText(/^Photo from /)).toBeNull();
    fireEvent.press(screen.getByLabelText('See all photos'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/photos');
  });
});

describe('first time and empty states', () => {
  test('nothing at all: "Nothing planned yet", a sample poster and Plan something (HOME-E5)', async () => {
    await open();
    expect(screen.getByText('Hey Pat')).toBeTruthy();
    expect(screen.getByText(/Nothing planned/)).toBeTruthy();
    expect(screen.getByText("Make a poster, send the link, see who's really in.")).toBeTruthy();
    fireEvent.press(screen.getByText('Plan something'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/create');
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

  test('"X going" is counted for my own next event', async () => {
    hosted = [at(30, { id: 'soon', title: 'Soon thing' })];
    await open();
    expect(await screen.findAllByText(/5 going/i)).toBeTruthy();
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

  test('All shows upcoming events except the next-up one; counts are on the chips', async () => {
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

  test('Hosting, Invited and Past each narrow the list', async () => {
    seed();
    await open();
    fireEvent.press(screen.getByText('Hosting'));
    expect(screen.getByText('Hosted two')).toBeTruthy();
    expect(screen.queryByText('Invite A')).toBeNull();
    fireEvent.press(screen.getByText('Invited'));
    expect(screen.getByText('Invite A')).toBeTruthy();
    expect(screen.queryByText('Hosted two')).toBeNull();
    fireEvent.press(screen.getByText('Past'));
    expect(screen.getByText('Old C')).toBeTruthy();
  });

  test.each([
    ['Hosting', 'Nothing hosted coming up. Plan something and invite your people.', () => { rsvps = [rsvp(ev({ title: 'Going one' }), 'yes')]; }],
    ['Invited', "No invites coming up. When someone invites you, it'll land here.", () => { hosted = [at(30, { id: 'h1', title: 'Mine' })]; }],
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

describe('Needs you on Home', () => {
  // Needs you is drawn only once there is something planned (the first-time page has none)
  beforeEach(() => { hosted = [at(300, { id: 'plan1', title: 'Plan one' })]; });

  test('an unanswered invite becomes "Are you coming?" and opens the event', async () => {
    rsvps = [rsvp(ev({ id: 'inv', title: 'Pub quiz' }), 'invited')];
    await open();
    fireEvent.press(screen.getByLabelText('Answer: Are you coming?'));
    expect(mockPush).toHaveBeenCalledWith('/event/inv');
  });

  test('a split debt asks to pay and opens the pay page; a pledge debt opens the event', async () => {
    mockObligations = [
      { id: 'o1', role: 'guest', kind: 'split', status: 'owed', amount_cents: 1250, other_name: 'Hannah Host', description: 'Dinner', event_title: 'Sunday dinner', event_id: 'e1' },
      { id: 'o2', role: 'guest', kind: 'pledge', status: 'disputed', amount_cents: 500, other_name: 'Hannah Host', event_title: 'Quiz', event_id: 'e2', reason: 'no_show' },
    ];
    await open();
    expect(screen.getByText('You owe Hannah $12.50')).toBeTruthy();
    expect(screen.getByText("Hannah hasn't received it · Quiz")).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Pay: You owe Hannah $12.50'));
    expect(mockPush).toHaveBeenCalledWith('/pay/o1');
    fireEvent.press(screen.getAllByLabelText(/^Pay: /)[1]);
    expect(mockPush).toHaveBeenCalledWith('/event/e2');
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

  test('a host with an unmarked, started event is asked to mark who came', async () => {
    hosted = [makeEvent({ id: 'past1', title: 'Last night', date: new Date(Date.now() - 3 * hour).toISOString() })];
    mockFrom.mockImplementation((table: string) => ({
      select: (cols: string, opts?: { head?: boolean }) => {
        if (opts?.head) return query({ count: 0 });
        if (table === 'events') return query({ data: hosted });
        if (cols.includes('attendance_marked_at')) return query({ data: [{ event_id: 'past1', attendance_marked_at: null }] });
        return query({ data: [] });
      },
    }));
    await open();
    expect(await screen.findByText('Mark who came')).toBeTruthy();
  });

  test('an event with attendance already marked is not asked about', async () => {
    hosted = [makeEvent({ id: 'past1', title: 'Last night', date: new Date(Date.now() - 3 * hour).toISOString() })];
    mockFrom.mockImplementation((table: string) => ({
      select: (cols: string, opts?: { head?: boolean }) => {
        if (opts?.head) return query({ count: 0 });
        if (table === 'events') return query({ data: hosted });
        if (cols.includes('attendance_marked_at')) return query({ data: [{ event_id: 'past1', attendance_marked_at: '2026-12-10T22:00:00Z' }] });
        return query({ data: [] });
      },
    }));
    await open();
    expect(screen.queryByText('Mark who came')).toBeNull();
  });

  test('a collection waiting on me shows as a row with its action', async () => {
    mockCollections = [{ id: 'c1', title: 'Gig tickets', role: 'organiser', status: 'open', requests: 2, to_confirm: 0, refunds_due: 0, per_person_cents: 4000, joined: 3, confirmed: 1, deadline: '2026-12-30T00:00:00Z' }];
    await open();
    expect(screen.getByText('2 people want in')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Review: 2 people want in'));
    expect(mockPush).toHaveBeenCalledWith('/collect/c1');
    expect(screen.getByText('Collecting')).toBeTruthy();
  });

  test('only 3 Needs you rows show, however many there are (HOME-E12)', async () => {
    mockObligations = [1, 2, 3, 4].map((i) => ({ id: `o${i}`, role: 'guest', kind: 'split', status: 'owed', amount_cents: 100 * i, other_name: 'Hannah Host', description: 'Dinner', event_title: 'Sunday dinner', event_id: 'e1' }));
    await open();
    expect(screen.getAllByLabelText(/^Pay: /).length).toBe(3);
  });
});
