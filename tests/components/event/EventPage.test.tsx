// The event page as one screen: who sees what, answering, chat commands, guest tools (#266).
// EVT-H8, H9, H10, E4, E5, E18, E21, E24, E26, E27, INV-E11, INV-E12, CHAT-E1, E37, H13, H14,
// and the access rules: a declined guest never gets the address or invite sharing.
import EventScreen from '@/app/event/[id]';
import { moneyLine } from '@/components/event/useMoneyRows';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Share } from 'react-native';
import { hour, host, makeEvent, makeGuest, makeMessage, makeRsvp } from '@/tests/components/support/fixtures';
import { query } from '@/tests/components/support/query';

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
jest.mock('@/components/ui/ImageLightbox', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/ui/Confetti', () => ({ __esModule: true, default: () => null }));
const stub = (name: string) => ({ __esModule: true, default: () => { const { Text } = require('react-native'); return <Text>{`[${name}]`}</Text>; } });
jest.mock('@/components/album/AlbumTab', () => stub('album'));
jest.mock('@/components/collect/CollectCard', () => stub('collect card'));
jest.mock('@/components/receipts/BillsTab', () => stub('bills tab'));
jest.mock('@/components/OpenEventSlots', () => stub('find a time'));
jest.mock('@/components/InvitePeople', () => ({ __esModule: true, default: ({ visible }: { visible: boolean }) => { const { Text } = require('react-native'); return visible ? <Text>[invite people sheet]</Text> : null; }, Tick: () => null }));
jest.mock('@/components/chat/PollCard', () => stub('poll card'));
jest.mock('@/components/chat/SplitCard', () => stub('split card'));
jest.mock('@/components/chat/ReceiptCard', () => stub('receipt card'));
jest.mock('@/hooks/useAlbum', () => ({ useAlbum: () => ({ album: null, urls: {}, reload: jest.fn(), error: null }) }));
let mockObligations: object[] = [];
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: mockObligations, loaded: true, reload: jest.fn() }) }));
let mockCollection: object | null = null;
jest.mock('@/lib/collections', () => ({ ...jest.requireActual('@/lib/collections'), useCollection: (id?: string) => ({ collection: id ? mockCollection : null, error: null, loaded: true, reload: jest.fn() }) }));
jest.mock('@/hooks/useUnread', () => ({ useUnread: () => ({ refresh: jest.fn(), chats: 0, activity: 0 }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
// A stable object: the pages refetch when `user` changes identity
const mockUser = { id: 'u-me' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/lib/events', () => ({ ...jest.requireActual('@/lib/events'), withAddresses: async (e: unknown[]) => e }));
jest.mock('@/lib/realtime', () => ({ freshChannel: () => { const c: any = { on: () => c, subscribe: () => c }; return c; } }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/lib/upload', () => ({ uploadFile: jest.fn() }));
jest.mock('@/lib/receipts', () => ({ ...jest.requireActual('@/lib/receipts'), uploadReceiptPhoto: jest.fn() }));
jest.mock('@/components/dues/GetPaidCard', () => ({ __esModule: true, default: () => null, useMyPayid: () => ({ payid: 'me@wya.test', loaded: true, reload: jest.fn() }) }));
jest.mock('@/lib/payidPrompt', () => ({ offerPayidSetup: jest.fn() }));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockTab: string | undefined;
let mockWide = false;
const mockParent = { setOptions: jest.fn() };
const mockNavigation = { setOptions: jest.fn(), getParent: () => mockParent };
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide, width: mockWide ? 1280 : 390 }) }));
jest.mock('expo-router', () => ({
  useNavigation: () => mockNavigation,
  usePathname: () => '/event/e1',
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'e1', tab: mockTab }),
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a), removeChannel: jest.fn(), storage: { from: () => ({ remove: jest.fn(), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } } }));

type State = {
  event: object | null; eventError?: object; rsvp: object | null; guests: object[]; inviteCode: string | null; messages: object[];
  rsvpUpdate: { data?: object; error?: object | null }; insert: { error?: object | null }; muted: boolean; collection: object | null;
  chats?: object[]; photos?: object[]; answers?: object[];
};
let s: State;
let updates: object[];
let inserts: object[];

const wire = () => {
  mockRpc.mockImplementation(async (fn: string) => {
    if (fn === 'get_guest_list') return { data: s.guests };
    if (fn === 'get_invite_code') return { data: s.inviteCode };
    if (fn === 'get_my_chats') return { data: s.chats ?? [] };
    if (fn === 'get_album') return { data: { photos: s.photos ?? [] } };
    return { data: null, error: null };
  });
  mockFrom.mockImplementation((table: string) => {
    if (table === 'events') return { select: () => query({ data: s.eventError ? null : s.event, error: s.eventError ?? null }) };
    if (table === 'profiles') return { select: () => query({ data: host }) };
    if (table === 'rsvps') return { select: (c: string) => query({ data: c === '*' ? s.rsvp : s.answers ?? null }), update: (v: object) => { updates.push(v); return query(s.rsvpUpdate); } };
    if (table === 'chat_messages') return { select: () => query({ data: s.messages }), insert: (v: object) => { inserts.push(v); return query(s.insert); } };
    if (table === 'host_mutes') return { select: () => query({ data: s.muted ? { host_id: 'u-host' } : null }) };
    if (table === 'collections') return { select: () => query({ data: s.collection }) };
    return { select: () => query({ data: null }) };
  });
};

const asGuest = (status: string, event = makeEvent(), extra: object = {}) => {
  s.event = event;
  s.rsvp = makeRsvp({ status: status as 'yes', ...extra });
};
const asHost = (event = makeEvent({ host_id: 'u-me' })) => { s.event = event; s.rsvp = null; s.inviteCode = 'code1'; };
const open = async (title = 'Sunday dinner') => { render(<EventScreen />); await screen.findAllByText(title); };
const openChat = async () => { mockTab = 'chat'; await open(); };
const menu = (row: string) => { fireEvent.press(screen.getByLabelText('More')); return screen.findByText(row); };

beforeEach(() => {
  [mockRpc, mockFrom, mockPush, mockReplace, mockShowAlert, mockConfirm].forEach((m) => m.mockReset());
  mockTab = undefined; mockWide = false; updates = []; inserts = []; mockObligations = []; mockCollection = null;
  s = { event: makeEvent(), rsvp: makeRsvp(), guests: [], inviteCode: null, messages: [], rsvpUpdate: { data: makeRsvp({ status: 'yes' }) }, insert: { error: null }, muted: false, collection: null };
  wire();
});

describe('opening the page', () => {
  test('an event nobody can read is "Event not found" with a way home (EVT-E18)', async () => {
    s.event = null;
    render(<EventScreen />);
    expect(await screen.findByText('Event not found')).toBeTruthy();
    fireEvent.press(screen.getByText('Go home'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
  });

  test('a failed read says so with Try again, not "Event not found" (EVT-E18)', async () => {
    s.eventError = { message: 'Failed to fetch' };
    render(<EventScreen />);
    expect(await screen.findByText("Couldn't load this event")).toBeTruthy();
    expect(screen.getByText(/Check your connection/)).toBeTruthy();
    expect(screen.queryByText('Event not found')).toBeNull();
    s.eventError = undefined;
    fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findAllByText('Sunday dinner')).toBeTruthy();
  });

  test('a mistyped link is "Event not found", with no Try again', async () => {
    s.event = null;
    s.eventError = { code: '22P02', message: 'invalid input syntax for type uuid: "notanid"' };
    render(<EventScreen />);
    expect(await screen.findByText('Event not found')).toBeTruthy();
    expect(screen.getByText('Go home')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('a guest sees the poster, the answer buttons, the address and who is going', async () => {
    asGuest('invited', makeEvent({ date: '2026-12-20T19:00:00' }));
    s.guests = [makeGuest('a', 'Ann Able', 'yes'), makeGuest('b', 'Bo Best', 'maybe')];
    await open();
    expect(screen.getByText("I'm in")).toBeTruthy();
    expect(screen.getByText('1 Test St')).toBeTruthy();
    expect(screen.getByText('The Corner Pub')).toBeTruthy();
    expect(screen.getByText(/Sun 20 Dec · 7:00 PM.* · by Hannah/)).toBeTruthy();
    expect(screen.getByLabelText("See who's going: 1 going, 1 maybe")).toBeTruthy();
    expect(screen.queryByLabelText('Manage')).toBeNull();
  });

  test('the host sees their tools instead of the answer buttons', async () => {
    asHost();
    await open();
    expect(screen.getByLabelText('Invite')).toBeTruthy();
    expect(screen.getByLabelText('Manage')).toBeTruthy();
    expect(screen.queryByText("I'm in")).toBeNull();
    expect(screen.queryByLabelText(/^See who's going/)).toBeNull();
    expect(screen.queryByLabelText('Who came')).toBeNull();
  });

  test('Manage opens the Manage page', async () => {
    asHost();
    await open();
    fireEvent.press(screen.getByLabelText('Manage'));
    expect(mockPush).toHaveBeenCalledWith('/event/manage/e1');
  });

  test('an open event shows Find a time to the host and to a guest with an RSVP (8.7)', async () => {
    asGuest('invited', makeEvent({ kind: 'open' }));
    await open();
    expect(screen.getByText('[find a time]')).toBeTruthy();
    expect(screen.getByText(/Time TBD/)).toBeTruthy();
  });

  test('someone waiting to be let in sees that, not "Event not found" (INV-E28)', async () => {
    s.event = null; // the database hides the event from them; their own RSVP it shows
    s.rsvp = makeRsvp({ status: 'requested' });
    render(<EventScreen />);
    expect(await screen.findByText('Waiting to be let in')).toBeTruthy();
    expect(screen.queryByText('Event not found')).toBeNull();
    expect(screen.queryByText("I'm in")).toBeNull();
    fireEvent.press(screen.getByText('Go home'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
  });
});

describe('access rules', () => {
  test('a declined guest gets no address, no Directions, no Photos tab and nothing to share', async () => {
    asGuest('no', makeEvent({ address: null }));
    await open();
    expect(screen.getByText("You can't make it")).toBeTruthy();
    expect(screen.getByText('Address is for people who are coming')).toBeTruthy();
    expect(screen.queryByText(/after you RSVP/)).toBeNull();
    expect(screen.queryByText('Directions')).toBeNull();
    expect(screen.queryByText('1 Test St')).toBeNull();
    expect(screen.queryByText('Photos')).toBeNull();
    await menu('Stop direct invites from Hannah');
    expect(screen.queryByText('Invite people')).toBeNull();
    expect(screen.queryByText('Share invite')).toBeNull();
  });

  test('a ?tab=photos link does not open the album for a declined guest', async () => {
    mockTab = 'photos';
    asGuest('no', makeEvent({ address: null }));
    await open();
    expect(screen.queryByText('[album]')).toBeNull();
    expect(screen.queryByText('Photos')).toBeNull();
  });

  test('a guest invited, going or maybe can invite people from •••', async () => {
    asGuest('yes');
    await open();
    fireEvent.press(await menu('Invite people'));
    expect(await screen.findByText('[invite people sheet]')).toBeTruthy();
  });

  test('no Invite people when the host turned guest sharing off', async () => {
    asGuest('yes', makeEvent({ allow_guest_invites: false }));
    await open();
    await menu('Stop direct invites from Hannah');
    expect(screen.queryByText('Invite people')).toBeNull();
  });

  test('a Going guest has Money (once Bills) and Photos pages (EVT-H10)', async () => {
    asGuest('yes');
    await open();
    expect(screen.getByText('Money')).toBeTruthy();
    expect(screen.queryByText('Bills')).toBeNull();
    fireEvent.press(screen.getByText('Money'));
    expect(screen.getByText('[bills tab]')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Back to Sunday dinner'));
    fireEvent.press(screen.getByText('Photos'));
    expect(screen.getByText('[album]')).toBeTruthy();
  });

  test.each(['bills', 'money'])('a ?tab=%s link opens the Money tab (old links keep working, EVT-H10)', async (tab) => {
    mockTab = tab;
    asGuest('yes');
    await open();
    expect(screen.getByText('[bills tab]')).toBeTruthy();
  });

  test('a Going guest gets the status line, the address and Directions', async () => {
    asGuest('yes');
    await open();
    expect(screen.getByText("You're in")).toBeTruthy();
    expect(screen.getByText('1 Test St')).toBeTruthy();
    expect(screen.getByText('Directions')).toBeTruthy();
  });
});

describe('answering (EVT-E4, EVT-E24, EVT-H8)', () => {
  test("I'm in saves the answer and keeps the note", async () => {
    asGuest('invited', makeEvent(), { additional_details: 'No nuts' });
    await open();
    fireEvent.press(screen.getByText("I'm in"));
    await waitFor(() => expect(updates).toContainEqual({ status: 'yes', additional_details: 'No nuts' }));
  });

  test('Save note re-sends the same answer, so the host is not told a new answer (EVT-H8)', async () => {
    asGuest('maybe', makeEvent(), { additional_details: 'Late' });
    await open();
    fireEvent.press(screen.getByText('Edit your note for Hannah'));
    fireEvent.changeText(screen.getByPlaceholderText(/Dietary needs/), 'Very late');
    fireEvent.press(screen.getByText('Save note'));
    await waitFor(() => expect(updates).toContainEqual({ status: 'maybe', additional_details: 'Very late' }));
  });

  test('after the start someone who said Maybe can still say they came (EVT-E24)', async () => {
    asGuest('maybe', makeEvent({ date: new Date(Date.now() - 3 * hour).toISOString() }));
    await open();
    fireEvent.press(screen.getByText('Change'));
    fireEvent.press(screen.getByText("I'm in"));
    await waitFor(() => expect(updates).toContainEqual(expect.objectContaining({ status: 'yes' })));
    expect(mockShowAlert).not.toHaveBeenCalled();
  });

  test('a full event says so and keeps Maybe available', async () => {
    asGuest('invited', makeEvent({ max_guests: 2 }));
    s.rsvpUpdate = { error: { hint: 'event_full', message: 'full' } };
    await open();
    fireEvent.press(screen.getByText("I'm in"));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('This event is full', "Hannah has a guest limit, and it's been reached. You can still say Maybe."));
  });

  test('any other failure says "Could not update RSVP" (EVT-E4)', async () => {
    asGuest('invited');
    s.rsvpUpdate = { error: { message: 'something odd' } };
    await open();
    fireEvent.press(screen.getByText("Can't go"));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not update RSVP', 'something odd'));
  });
});

describe('muting the host, from ••• (EVT-E5, EVT-E27)', () => {
  const press = async (row = 'Stop direct invites from Hannah') => { asGuest('yes'); await open(); fireEvent.press(await menu(row)); };
  test('asks first; no is a no-op', async () => {
    mockConfirm.mockResolvedValue(false);
    await press();
    await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
    expect(mockRpc).not.toHaveBeenCalledWith('mute_host', expect.anything());
  });
  test('yes mutes and says how to undo it', async () => {
    mockConfirm.mockResolvedValue(true);
    await press();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Done', 'You can undo this from the ••• menu on their events.'));
    expect(mockRpc).toHaveBeenCalledWith('mute_host', { p_host_id: 'u-host' });
  });
  test('a muted host can be let back in, without a confirm (EVT-E27)', async () => {
    s.muted = true;
    await press('Let Hannah invite me again');
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('unmute_host', { p_host_id: 'u-host' }));
    expect(mockConfirm).not.toHaveBeenCalled();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Done', 'Hannah can invite you straight from wya again.'));
  });
  test('a failure says "Could not save"', async () => {
    mockConfirm.mockResolvedValue(true);
    mockRpc.mockImplementation(async (fn: string) => (fn === 'mute_host' ? { error: { message: 'nope' } } : { data: fn === 'get_guest_list' ? [] : null }));
    await press();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not save', 'nope'));
  });
});

describe('money on the event (B4)', () => {
  const owing = () => ({ id: 'c1', status: 'open', title: 'Deposit for the table', per_person_cents: 2000, deadline: '2026-12-20T19:00:00', organiser_name: 'Hannah Host', is_organiser: false, can_join: false, my_state: 'in', my_obligation_id: 'o1' });
  test('a guest sees a Pay row for their share of a collection', async () => {
    asGuest('yes');
    s.collection = { id: 'c1', status: 'open' };
    mockCollection = owing();
    await open();
    expect(await screen.findByText('Deposit for the table')).toBeTruthy();
    fireEvent.press(screen.getByText('Pay $20'));
    expect(mockPush).toHaveBeenCalledWith('/pay/o1');
  });
  test('paying a collection you have not joined joins it first: there is no second "I\'m in"', async () => {
    asGuest('yes');
    s.collection = { id: 'c1', status: 'open' };
    mockCollection = { ...owing(), can_join: true, my_state: null, my_obligation_id: null };
    mockRpc.mockImplementation(async (fn: string) => ({ data: fn === 'join_collection' ? 'o-new' : fn === 'get_guest_list' ? [] : null, error: null }));
    await open();
    expect(screen.queryByText(/I'm in,/)).toBeNull();
    fireEvent.press(await screen.findByText('Pay $20'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/pay/o-new'));
    expect(mockRpc).toHaveBeenCalledWith('join_collection', { p_id: 'c1' });
  });
  test.each(['says_paid', 'confirmed'])("can't go after paying (%s) says it doesn't ask for the money back (#581)", async (state) => {
    asGuest('no');
    s.collection = { id: 'c1', status: 'open' };
    mockCollection = { ...owing(), id: 'c1', my_state: state };
    await open();
    fireEvent.press(await screen.findByText('You paid Hannah $20'));
    expect(screen.getByText("Deposit for the table. Saying you can't go doesn't ask for it back.")).toBeTruthy();
    expect(mockPush).toHaveBeenCalledWith('/collect/c1');
  });
  test('no such line while Going, or with nothing paid', async () => {
    s.collection = { id: 'c1', status: 'open' };
    mockCollection = { ...owing(), my_state: 'confirmed' };
    asGuest('yes');
    await open();
    expect(screen.queryByText(/You paid/)).toBeNull();
    mockCollection = owing();
    asGuest('no');
    await open();
    expect(screen.queryByText(/You paid/)).toBeNull();
  });
  test('a share of a bill on this event is summed into the Money row; a pledge debt and other events are not', async () => {
    const o = { id: 'o2', event_id: 'e1', role: 'guest', kind: 'split', status: 'owed', amount_cents: 1250, description: 'Taxi', other_user_id: 'mia', other_name: 'Mia Moss' };
    mockObligations = [o, { ...o, id: 'o3', kind: 'pledge' }, { ...o, id: 'o4', event_id: 'e2' }];
    asGuest('yes');
    await open();
    expect(screen.getByText('You owe Mia $12.50')).toBeTruthy();
    expect(screen.queryByText('Taxi')).toBeNull();
  });
  test('the organiser keeps the collection card', async () => {
    asHost();
    s.collection = { id: 'c1', status: 'open' };
    mockCollection = { ...owing(), is_organiser: true };
    await open();
    expect(await screen.findByText('[collect card]')).toBeTruthy();
  });
});

describe('the guest list sheet', () => {
  const guests = [makeGuest('a', 'Ann Able', 'yes'), makeGuest('e', 'Ed Eve', 'requested'), makeGuest('b', 'Bo Best', 'maybe')];
  const openList = () => fireEvent.press(screen.getByLabelText(/Open the guest list/));

  test('opens from the host\'s counts, with Remove, Let in and Decline for the host', async () => {
    asHost(); s.guests = guests;
    await open();
    openList();
    expect(await screen.findByLabelText('More for Ann Able')).toBeTruthy();
    expect(screen.getByText('Asked to join')).toBeTruthy();
  });

  test('Remind in the list counts Waiting and Maybe, and sends', async () => {
    asHost(); s.guests = [...guests, makeGuest('c', 'Cy Cole', 'invited')];
    await open();
    openList();
    fireEvent.press(await screen.findByText('Remind 2'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('remind_unanswered', { p_event_id: 'e1' }));
  });

  test('Remove asks first, then removes (EVT-E21)', async () => {
    asHost(); s.guests = guests; mockConfirm.mockResolvedValue(true);
    await open();
    openList();
    fireEvent.press(await screen.findByLabelText('More for Ann Able'));
    fireEvent.press(screen.getByLabelText(/^Remove from event/));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('remove_guest', { p_event_id: 'e1', p_user_id: 'a' }));
  });

  test('removing a no-account answer deletes the decline, not a guest (H6)', async () => {
    asHost(); s.guests = [makeGuest('d1', 'Pat', 'no', { no_account: true })]; mockConfirm.mockResolvedValue(true);
    const eq = jest.fn(async () => ({ error: null }));
    const from = mockFrom.getMockImplementation()!;
    mockFrom.mockImplementation((table: string) => (table === 'link_declines' ? { delete: () => ({ eq }) } : from(table)));
    await open();
    openList();
    fireEvent.press(await screen.findByLabelText('Remove Pat'));
    await waitFor(() => expect(eq).toHaveBeenCalledWith('id', 'd1'));
    expect(mockRpc).not.toHaveBeenCalledWith('remove_guest', expect.anything());
  });

  test('a refused removal says "Could not remove guest" (EVT-E21)', async () => {
    asHost(); s.guests = guests; mockConfirm.mockResolvedValue(true);
    mockRpc.mockImplementation(async (fn: string) => (fn === 'remove_guest' ? { error: { message: 'not_host' } } : { data: fn === 'get_guest_list' ? guests : 'code1' }));
    await open();
    openList();
    fireEvent.press(await screen.findByLabelText('More for Ann Able'));
    fireEvent.press(screen.getByLabelText(/^Remove from event/));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not remove guest', 'not_host'));
  });

  test('Let in on the request card approves; a request that is no longer there says so (INV-E11)', async () => {
    asHost(); s.guests = guests;
    mockRpc.mockImplementation(async (fn: string) => (fn === 'approve_join' ? { error: { message: "That person isn't asking to join" } } : { data: fn === 'get_guest_list' ? guests : 'code1' }));
    await open();
    fireEvent.press(screen.getByLabelText('Let in Ed Eve'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not let them in', "That person isn't asking to join"));
    expect(mockRpc).toHaveBeenCalledWith('approve_join', { p_event_id: 'e1', p_user_id: 'e' });
  });

  test('Decline asks, then declines; a failure says "Could not decline"', async () => {
    asHost(); s.guests = guests; mockConfirm.mockResolvedValue(true);
    mockRpc.mockImplementation(async (fn: string) => (fn === 'decline_join' ? { error: { message: 'gone' } } : { data: fn === 'get_guest_list' ? guests : 'code1' }));
    await open();
    fireEvent.press(screen.getByLabelText('Decline Ed Eve'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not decline', 'gone'));
  });

  test('a guest opens "Who\'s going" and gets no remove or approve buttons', async () => {
    asGuest('yes'); s.guests = [makeGuest('a', 'Ann Able', 'yes')];
    await open();
    fireEvent.press(screen.getByLabelText(/^See who's going/));
    expect(await screen.findByText('In · 1')).toBeTruthy();
    expect(screen.queryByLabelText(/^Remove /)).toBeNull();
  });

  test('an empty list shows the host the empty text (EVT-E26)', async () => {
    asHost();
    await open();
    fireEvent.press(screen.getByLabelText(/Open the guest list/));
    expect(await screen.findByText(/Nobody has opened your invite yet/)).toBeTruthy();
  });
});

describe('sharing the invite (INV-E12)', () => {
  // The link is built from the web address; without one expo-linking needs the app manifest
  beforeAll(() => { process.env.EXPO_PUBLIC_WEB_URL = 'https://wya.test'; });
  afterAll(() => { delete process.env.EXPO_PUBLIC_WEB_URL; });
  const mayShare = () => { asGuest('yes'); s.inviteCode = 'code1'; };
  test('the host has one way to invite: no ••• or Share invite beside the Invite tool', async () => {
    asHost();
    await open();
    expect(screen.queryByLabelText('More')).toBeNull();
    expect(screen.queryByText('Share invite')).toBeNull();
  });

  test('Share invite in ••• opens the share sheet with the invite link', async () => {
    mayShare();
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await open();
    fireEvent.press(await menu('Share invite'));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share.mock.calls[0][0].message).toMatch(/^Hannah Host invited you to Sunday dinner on \w{3}, \w{3} \d+: https:\/\/wya.test\/invite\/code1$/);
    share.mockRestore();
  });

  test('an open event with no time set is shared without a date (#514)', async () => {
    asGuest('yes', makeEvent({ kind: 'open' }));
    s.inviteCode = 'code1';
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await open();
    fireEvent.press(await menu('Share invite'));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share.mock.calls[0][0].message).toBe('Hannah Host invited you to Sunday dinner: https://wya.test/invite/code1');
    share.mockRestore();
  });

  test('a failure says "Share failed"', async () => {
    mayShare();
    const share = jest.spyOn(Share, 'share').mockRejectedValue(new Error('no share'));
    await open();
    fireEvent.press(await menu('Share invite'));
    await waitFor(() => expect(mockShowAlert.mock.calls[0]?.[0]).toBe('Share failed'));
    share.mockRestore();
  });

  test('no Share invite when the guest may not share (no invite code)', async () => {
    asGuest('yes');
    s.inviteCode = null;
    await open();
    await menu('Stop direct invites from Hannah');
    expect(screen.queryByText('Share invite')).toBeNull();
  });

  test('the host\'s Invite tool opens the invite sheet', async () => {
    asHost();
    await open();
    fireEvent.press(screen.getByLabelText('Invite'));
    expect(screen.getByText('[invite people sheet]')).toBeTruthy();
  });
});

describe('the host reminds people (CHAT-E37)', () => {
  const remind = async (result: object) => {
    asHost();
    mockRpc.mockImplementation(async (fn: string) => (fn === 'remind_unanswered' ? result : { data: fn === 'get_invite_code' ? 'code1' : [] }));
    await open();
    fireEvent.press(screen.getByLabelText('Remind'));
  };
  test('says there was nobody to remind, not that 0 people got one', async () => {
    await remind({ data: 0 });
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('No one to remind', 'Nobody is waiting to answer or on Maybe.'));
  });
  test('one person is singular', async () => {
    await remind({ data: 1 });
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Reminder sent', '1 person got a nudge in Activity.'));
  });
  test('once every 12 hours', async () => {
    await remind({ error: { hint: 'rate_limited', message: 'x' } });
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Already reminded', 'You can nudge people once every 12 hours.'));
  });
  test('a new date: Remind goes to those who still have to answer it (EVT-H17, #581)', async () => {
    asHost(makeEvent({ host_id: 'u-me', date: '2099-02-20T19:00:00' }));
    const row = (user_id: string, was: string | null, now: string | null) => ({ user_id, status: 'yes', answered_for: was, reanswered_for: now });
    s.answers = [row('a', '2099-02-12T19:00:00', null), row('b', null, '2099-02-20T19:00:00')];
    const reply = mockRpc.getMockImplementation()!;
    mockRpc.mockImplementation(async (fn: string) => (fn === 'remind_new_date' ? { data: 1 } : reply(fn)));
    await open();
    expect(await screen.findByText('1 of 2 has')).toBeTruthy();
    fireEvent.press(screen.getByText('Remind 1'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Reminder sent', '1 person got a nudge in Activity.'));
    expect(mockRpc).toHaveBeenCalledWith('remind_new_date', { p_event_id: 'e1', p_user_ids: ['a'] });
    mockRpc.mockImplementation(async (fn: string) => (fn === 'remind_new_date' ? { data: 0 } : reply(fn)));
    fireEvent.press(screen.getByText('Remind 1'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenLastCalledWith('No one to remind', 'Nobody is left to ask about the new date.'));
  });
  test('another failure says "Could not send reminders"', async () => {
    await remind({ error: { message: 'down' } });
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not send reminders', 'down'));
  });
});

describe('chat commands', () => {
  const type = (text: string) => fireEvent.changeText(screen.getByLabelText('Message'), text);
  const send = () => fireEvent.press(screen.getByLabelText('Send message'));
  const member = () => asGuest('yes');

  test('the chat opens from ?tab=chat and the lock screen shows for a guest who has not answered (EVT-H10, CHAT-E24)', async () => {
    asGuest('invited');
    await openChat();
    expect(await screen.findByText('Chat is for people who are coming')).toBeTruthy();
  });

  test('a declined guest also gets the lock screen (CHAT-E24)', async () => {
    asGuest('no');
    await openChat();
    expect(await screen.findByText('Chat is for people who are coming')).toBeTruthy();
  });

  test('a message is sent as text and the draft clears', async () => {
    member(); s.messages = [makeMessage()];
    await openChat();
    expect(await screen.findByText('See you there')).toBeTruthy();
    type('hello all'); send();
    await waitFor(() => expect(inserts).toContainEqual({ event_id: 'e1', user_id: 'u-me', kind: 'text', content: 'hello all' }));
    await waitFor(() => expect(screen.getByLabelText('Message').props.value).toBe(''));
  });

  test('a refused send keeps the draft and says "Could not send" (CHAT-E1)', async () => {
    member(); s.insert = { error: { message: 'TypeError: Failed to fetch' } };
    await openChat();
    type('hello all'); send();
    await waitFor(() => expect(mockShowAlert.mock.calls[0]?.[0]).toBe('Could not send'));
    expect(mockShowAlert.mock.calls[0][1]).not.toMatch(/TypeError/);
    expect(screen.getByLabelText('Message').props.value).toBe('hello all');
  });

  test('/help lists poll, split and bill (CHAT-H13)', async () => {
    member();
    await openChat();
    type('/help'); send();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][0]).toBe('Things you can type');
    expect(mockShowAlert.mock.calls[0][1]).toContain('/poll');
    expect(mockShowAlert.mock.calls[0][1]).not.toMatch(/\/(remind|here|plan)/);
  });

  test.each(['remind', 'here', 'plan'])('/%s is gone: it says so and calls nothing', async (name) => {
    asHost();
    await openChat();
    type(`/${name}`); send();
    await waitFor(() => expect(mockShowAlert.mock.calls[0]?.[0]).toBe(`There's no /${name}`));
    expect(mockRpc).not.toHaveBeenCalledWith(expect.stringMatching(/remind|check_in|post_plan/), expect.anything());
  });

  test('an unknown command suggests the nearest one', async () => {
    member();
    await openChat();
    type('/pol'); send();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][0]).toBe("There's no /pol");
  });

  const meGoing = () => { member(); s.guests = [makeGuest('u-me', 'Pat Payer', 'yes'), makeGuest('a', 'Ann Able', 'yes')]; };

  test.each(['/split', '/bill'])('%s on its own opens "Ask for money" (CHAT-H14)', async (command) => {
    meGoing();
    await openChat();
    type(command); send();
    expect(await screen.findByText('Type it in')).toBeTruthy();
    expect(screen.getByLabelText('Message').props.value).toBe('');
  });

  test('/split 30 Dinner opens the sheet filled in; nothing is sent yet', async () => {
    meGoing();
    await openChat();
    type('/split 30 Dinner'); send();
    expect(await screen.findByText('Ask 2 people for about $10.00')).toBeTruthy();
    expect(screen.getByLabelText('Total you paid').props.value).toBe('30.00');
    expect(mockRpc).not.toHaveBeenCalledWith('create_split', expect.anything());
  });

  test('confirming the split sends it; a refusal says "Could not split the bill"', async () => {
    meGoing();
    mockRpc.mockImplementation(async (fn: string) => (fn === 'create_split' ? { error: { message: 'not allowed' } } : { data: fn === 'get_guest_list' ? s.guests : null }));
    await openChat();
    type('/split 30 Dinner'); send();
    fireEvent.press(await screen.findByText(/^Ask 2 people/));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not split the bill', 'not allowed'));
    expect(screen.getByLabelText('Message').props.value).toBe('/split 30 Dinner');
  });

  test('the + menu offers "Ask for money" to someone going, not to a maybe', async () => {
    meGoing();
    await openChat();
    fireEvent.press(screen.getByLabelText('Add to the chat'));
    fireEvent.press(screen.getByLabelText('Ask for money'));
    expect(await screen.findByText('Type it in')).toBeTruthy();
  });

  test('no "Ask for money" in the + menu for a maybe', async () => {
    asGuest('maybe');
    await openChat();
    fireEvent.press(screen.getByLabelText('Add to the chat'));
    expect(screen.queryByLabelText('Ask for money')).toBeNull();
  });

  test('/poll with a problem says "Could not start the poll"', async () => {
    member();
    mockRpc.mockImplementation(async (fn: string) => (fn === 'create_poll' ? { error: { message: 'slow down' } } : { data: fn === 'get_guest_list' ? [] : null }));
    await openChat();
    type('/poll Where? Thai / Pizza'); send();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not start the poll', 'slow down'));
  });

  test('picking a suggestion fills the composer with the command', async () => {
    member();
    await openChat();
    type('/');
    fireEvent.press(await screen.findByLabelText('Use /poll'));
    expect(screen.getByLabelText('Message').props.value).toBe('/poll ');
  });
});

describe('the new event page (#394)', () => {
  const debt = (over: object) => ({ id: 'o', event_id: 'e1', role: 'host', kind: 'split', status: 'owed', amount_cents: 4200, other_user_id: 'gus', other_name: 'Gus Grey', confirmed_at: null, ...over }) as never;

  test.each([
    [[], 'Nothing owed'],
    [[debt({})], 'Gus owes you $42'],
    [[debt({ role: 'guest', other_name: 'Hana Hill' })], 'You owe Hana $42'],
    [[debt({}), debt({ other_user_id: 'b' }), debt({ other_user_id: 'c' })], '3 people owe you $126'],
    [[debt({ status: 'paid' })], '1 payment to confirm'],
    [[debt({ status: 'paid', role: 'guest', other_name: 'Hana Hill' })], 'Waiting for Hana to confirm'],
    [[debt({ role: 'guest', other_name: 'Hana Hill' }), debt({ other_user_id: 'b' })], 'You owe Hana $42 · Gus owes you $42'],
    [[debt({ status: 'paid', confirmed_at: '2026-12-01' })], 'Nothing owed'],
  ])('the Money line says who owes whom (%#)', (list, line) => {
    expect(moneyLine(list, 'e1')).toBe(line);
  });

  test('each row says what is inside', async () => {
    asGuest('yes');
    s.chats = [{ event_id: 'e1', last_message: 'See you there', last_sender_id: 'u-host', last_sender_name: 'Hana Hill' }];
    s.photos = Array.from({ length: 9 }, (_, i) => ({ id: `${i}` }));
    await open();
    expect(await screen.findByText('Hana: See you there')).toBeTruthy();
    expect(await screen.findByText('9 photos')).toBeTruthy();
    expect(screen.getByText('Nothing owed')).toBeTruthy();
  });

  test('a locked chat says who it is for', async () => {
    asGuest('invited');
    await open();
    expect(screen.getByText('For people who are coming')).toBeTruthy();
  });

  test('a photo sits on the page only when the event has one', async () => {
    asGuest('yes', makeEvent({ cover_image: 'https://wya.test/cover.jpg' }));
    await open();
    expect(screen.getByTestId('event-photo')).toBeTruthy();
    expect(screen.queryByTestId('poster-field')).toBeNull();
    screen.unmount();
    asGuest('yes');
    await open();
    expect(screen.queryByTestId('event-photo')).toBeNull();
  });

  test('the Money page has one button, "Ask for money", for the host or someone going', async () => {
    mockTab = 'money';
    asGuest('yes');
    await open();
    expect(screen.getByText('Ask for money')).toBeTruthy();
    expect(screen.queryByText('Scan a receipt')).toBeNull();
    screen.unmount();
    asGuest('maybe');
    await open();
    expect(screen.queryByText('Ask for money')).toBeNull();
    expect(screen.getByLabelText('Back')).toBeTruthy();
  });

  test('swipe-back is off while a page is open, on the stack around the event too', async () => {
    asGuest('yes');
    await open();
    fireEvent.press(screen.getByText('Chat'));
    expect(mockParent.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
    fireEvent.press(screen.getByLabelText('Back to Sunday dinner'));
    expect(mockParent.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
  });

  test('the back arrow on a page closes it, not the event', async () => {
    mockTab = 'photos';
    asGuest('yes');
    await open();
    fireEvent.press(screen.getByLabelText('Back'));
    expect(screen.queryByText('[album]')).toBeNull();
    expect(screen.getByText('Photos')).toBeTruthy();
  });

  test('a laptop has one menu: the event tabs in the top bar, and no rows or floating arrow', async () => {
    mockWide = true;
    asGuest('yes');
    await open();
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual(['Details', 'Chat', 'Money', 'Photos', 'You']);
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByLabelText('More')).toBeTruthy();
    expect(screen.queryByLabelText('Back')).toBeNull();
    fireEvent.press(screen.getByText('Money'));
    expect(screen.getByText('[bills tab]')).toBeTruthy();
    // The event itself stays on the left
    expect(screen.getByText('Sunday dinner')).toBeTruthy();
  });

  const scrollPage = (y: number) => fireEvent.scroll(screen.getByText('Chat'), {
    nativeEvent: { contentOffset: { y }, contentSize: { height: 2000 }, layoutMeasurement: { height: 800 } },
  });

  test('the floating arrow and ••• leave on the way down and come back on the way up', async () => {
    asGuest('yes');
    await open();
    scrollPage(300);
    expect(screen.getByTestId('floating-left-away')).toBeTruthy();
    expect(screen.getByTestId('floating-right-away')).toBeTruthy();
    scrollPage(250);
    expect(screen.getByTestId('floating-left')).toBeTruthy();
  });

  test('closing a page brings the arrow back, even if it had left', async () => {
    asGuest('yes');
    await open();
    scrollPage(300);
    fireEvent.press(screen.getByText('Chat'));
    fireEvent.press(screen.getByLabelText('Back to Sunday dinner'));
    expect(screen.getByTestId('floating-left')).toBeTruthy();
  });

  test('under VoiceOver the arrow never leaves', async () => {
    const on = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    asGuest('yes');
    await open();
    await act(async () => {});
    scrollPage(300);
    expect(screen.getByTestId('floating-left')).toBeTruthy();
    on.mockRestore();
  });
});
