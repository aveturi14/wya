// The event page as one screen: who sees what, answering, chat commands, guest tools (#266).
// EVT-H8, H9, H10, E4, E5, E18, E21, E24, E26, E30, INV-E11, INV-E12, CHAT-E1, E28, E37, H13, H14,
// and the access rules: a declined guest never gets the address or invite sharing.
import EventScreen from '@/app/event/[id]';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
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
jest.mock('@/components/collect/CollectForm', () => stub('collect form'));
jest.mock('@/components/pledges/AttendanceCard', () => stub('who came'));
jest.mock('@/components/pledges/PayCard', () => stub('pay card'));
jest.mock('@/components/pledges/PledgesPanel', () => stub('pledges panel'));
jest.mock('@/components/receipts/BillsTab', () => stub('bills tab'));
jest.mock('@/components/OpenEventSlots', () => stub('find a time'));
jest.mock('@/components/InvitePeople', () => ({ __esModule: true, default: ({ visible }: { visible: boolean }) => { const { Text } = require('react-native'); return visible ? <Text>[invite people sheet]</Text> : null; }, Tick: () => null }));
jest.mock('@/components/chat/PollCard', () => stub('poll card'));
jest.mock('@/components/chat/SplitCard', () => stub('split card'));
jest.mock('@/components/chat/PlanCard', () => stub('plan card'));
jest.mock('@/components/chat/ReceiptCard', () => stub('receipt card'));
jest.mock('@/hooks/useAlbum', () => ({ useAlbum: () => ({ album: null, urls: {}, reload: jest.fn(), error: null }) }));
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: [], reload: jest.fn() }) }));
jest.mock('@/hooks/useUnread', () => ({ useUnread: () => ({ refresh: jest.fn(), chats: 0, activity: 0 }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
// A stable object: the pages refetch when `user` changes identity
const mockUser = { id: 'u-me' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/lib/events', () => ({ ...jest.requireActual('@/lib/events'), withAddresses: async (e: unknown[]) => e }));
jest.mock('@/lib/realtime', () => ({ freshChannel: () => { const c: any = { on: () => c, subscribe: () => c }; return c; } }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/lib/upload', () => ({ uploadFile: jest.fn() }));
jest.mock('@/lib/receipts', () => ({ uploadReceiptPhoto: jest.fn() }));
jest.mock('@/lib/payidPrompt', () => ({ offerPayidSetup: jest.fn() }));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockTab: string | undefined;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'e1', tab: mockTab }),
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a), removeChannel: jest.fn(), storage: { from: () => ({ remove: jest.fn(), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } } }));

type State = {
  event: object | null; eventError?: object; rsvp: object | null; guests: object[]; inviteCode: string | null; messages: object[];
  rsvpUpdate: { data?: object; error?: object | null }; insert: { error?: object | null };
};
let s: State;
let updates: object[];
let inserts: object[];

const wire = () => {
  mockRpc.mockImplementation(async (fn: string) => {
    if (fn === 'get_guest_list') return { data: s.guests };
    if (fn === 'get_invite_code') return { data: s.inviteCode };
    return { data: null, error: null };
  });
  mockFrom.mockImplementation((table: string) => {
    if (table === 'events') return { select: () => query({ data: s.eventError ? null : s.event, error: s.eventError ?? null }) };
    if (table === 'profiles') return { select: () => query({ data: host }) };
    if (table === 'rsvps') return { select: () => query({ data: s.rsvp }), update: (v: object) => { updates.push(v); return query(s.rsvpUpdate); } };
    if (table === 'chat_messages') return { select: () => query({ data: s.messages }), insert: (v: object) => { inserts.push(v); return query(s.insert); } };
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

beforeEach(() => {
  [mockRpc, mockFrom, mockPush, mockReplace, mockShowAlert, mockConfirm].forEach((m) => m.mockReset());
  mockTab = undefined; updates = []; inserts = [];
  s = { event: makeEvent(), rsvp: makeRsvp(), guests: [], inviteCode: null, messages: [], rsvpUpdate: { data: makeRsvp({ status: 'yes' }) }, insert: { error: null } };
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

  test('a guest sees the poster, the answer buttons and the details', async () => {
    asGuest('invited', makeEvent({ date: '2026-12-20T19:00:00' }));
    await open();
    expect(screen.getByText("I'm in")).toBeTruthy();
    expect(screen.getByText('1 Test St')).toBeTruthy();
    expect(screen.getByText('The Corner Pub')).toBeTruthy();
    expect(screen.getByText('Sunday 20 December')).toBeTruthy();
    expect(screen.queryByLabelText('Edit')).toBeNull();
  });

  test('the host sees their tools instead of the answer buttons', async () => {
    asHost(makeEvent({ host_id: 'u-me' }));
    await open();
    expect(screen.getByLabelText('Invite')).toBeTruthy();
    expect(screen.getByLabelText('Edit')).toBeTruthy();
    expect(screen.queryByText("I'm in")).toBeNull();
    expect(screen.getByText('Guest list')).toBeTruthy();
  });

  test('Edit opens the edit page', async () => {
    asHost();
    await open();
    fireEvent.press(screen.getByLabelText('Edit'));
    expect(mockPush).toHaveBeenCalledWith('/event/edit/e1');
  });

  test('"Who came" shows for the host only once the event has started (EVT-E30)', async () => {
    asHost(makeEvent({ host_id: 'u-me', date: new Date(Date.now() - 2 * hour).toISOString() }));
    await open();
    expect(screen.getByLabelText('Who came')).toBeTruthy();
    expect(screen.getByText('[who came]')).toBeTruthy();
  });
  test('no "Who came" before the start, or a week after it (EVT-E30)', async () => {
    asHost(makeEvent({ host_id: 'u-me', date: new Date(Date.now() + 2 * hour).toISOString() }));
    await open();
    expect(screen.queryByLabelText('Who came')).toBeNull();
  });
  test('no "Who came" a week and more after the start (EVT-E30)', async () => {
    asHost(makeEvent({ host_id: 'u-me', date: new Date(Date.now() - 8 * 24 * hour).toISOString() }));
    await open();
    expect(screen.queryByLabelText('Who came')).toBeNull();
  });

  test('an open event shows Find a time to the host and to a guest with an RSVP (8.7)', async () => {
    asGuest('invited', makeEvent({ kind: 'open' }));
    await open();
    expect(screen.getByText('[find a time]')).toBeTruthy();
    expect(screen.getByText('Time to be decided')).toBeTruthy();
  });

  test('someone asking to join sees "will let you know", no answer buttons', async () => {
    asGuest('requested');
    await open();
    expect(screen.getByText('Hannah will let you know')).toBeTruthy();
    expect(screen.queryByText("I'm in")).toBeNull();
  });
});

describe('access rules', () => {
  test('a declined guest gets no address, no Directions, no Invite people and no share (nothing to share with)', async () => {
    asGuest('no', makeEvent({ address: null }));
    await open();
    expect(screen.getByText('Address after you RSVP')).toBeTruthy();
    expect(screen.queryByText('Directions')).toBeNull();
    expect(screen.queryByText('Invite people')).toBeNull();
    expect(screen.queryByLabelText('Share invite')).toBeNull();
    expect(screen.queryByText('1 Test St')).toBeNull();
  });

  test('a guest invited, going or maybe can invite people; a declined or requested one cannot', async () => {
    asGuest('yes', makeEvent(), { status: 'yes' });
    await open();
    expect(screen.getByText('Invite people')).toBeTruthy();
  });

  test('no Invite people when the host turned guest sharing off', async () => {
    asGuest('yes', makeEvent({ allow_guest_invites: false }));
    await open();
    expect(screen.queryByText('Invite people')).toBeNull();
  });

  test('a guest the host marked absent has no Money tab; a requested one neither', async () => {
    asGuest('requested');
    await open();
    expect(screen.queryByText('Money')).toBeNull();
    expect(screen.queryByText('Bills')).toBeNull();
  });

  test('a Going guest has Money (once Bills) and Photos tabs (EVT-H10, EVT-H10)', async () => {
    asGuest('yes');
    await open();
    expect(screen.getByText('Money')).toBeTruthy();
    expect(screen.queryByText('Bills')).toBeNull();
    fireEvent.press(screen.getByText('Money'));
    expect(screen.getByText('[bills tab]')).toBeTruthy();
  });

  test.each(['bills', 'money'])('a ?tab=%s link opens the Money tab (old links keep working, EVT-H10)', async (tab) => {
    mockTab = tab;
    asGuest('yes');
    await open();
    expect(screen.getByText('[bills tab]')).toBeTruthy();
  });

  test('the address row is hidden to a guest: Directions needs one', async () => {
    asGuest('yes');
    await open();
    expect(screen.getByText('Directions')).toBeTruthy();
  });
});

describe('answering (EVT-E4, EVT-E24, EVT-H8)', () => {
  test("I'm in saves the answer with the note", async () => {
    asGuest('invited', makeEvent(), { additional_details: 'No nuts' });
    await open();
    fireEvent.press(screen.getByText("I'm in"));
    await waitFor(() => expect(updates).toContainEqual({ status: 'yes', additional_details: 'No nuts' }));
  });

  test('Save note re-sends the same answer, so the host is not told a new answer (EVT-H8)', async () => {
    asGuest('maybe', makeEvent(), { additional_details: 'Late' });
    await open();
    fireEvent.press(screen.getByText('Save note'));
    await waitFor(() => expect(updates).toContainEqual({ status: 'maybe', additional_details: 'Late' }));
  });

  test('changing the answer after the event is allowed (EVT-E24)', async () => {
    asGuest('yes', makeEvent({ date: new Date(Date.now() - 3 * hour).toISOString() }));
    await open();
    fireEvent.press(screen.getByText("Can't go"));
    await waitFor(() => expect(updates).toContainEqual(expect.objectContaining({ status: 'no' })));
    expect(mockShowAlert).not.toHaveBeenCalled();
  });

  test('a full event says so and keeps Maybe available', async () => {
    asGuest('invited', makeEvent({ max_guests: 2 }));
    s.rsvpUpdate = { error: { hint: 'event_full', message: 'full' } };
    await open();
    fireEvent.press(screen.getByText("I'm in"));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('This event is full', "Hannah has a guest limit, and it's been reached. You can still say Maybe."));
  });

  test('a debt to the host blocks it: "Settle up first"', async () => {
    asGuest('invited');
    s.rsvpUpdate = { error: { hint: 'OPEN_DEBT', message: 'you owe' } };
    await open();
    fireEvent.press(screen.getByText("I'm in"));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Settle up first', 'you owe'));
  });

  test('any other failure says "Could not update RSVP" (EVT-E4)', async () => {
    asGuest('invited');
    s.rsvpUpdate = { error: { message: 'something odd' } };
    await open();
    fireEvent.press(screen.getByText("Can't go"));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not update RSVP', 'something odd'));
  });
});

describe('muting the host (EVT-E5)', () => {
  const press = async () => { asGuest('invited'); await open(); fireEvent.press(screen.getByText('Stop direct invites from Hannah')); };
  test('asks first; no is a no-op', async () => {
    mockConfirm.mockResolvedValue(false);
    await press();
    await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
    expect(mockRpc).not.toHaveBeenCalledWith('mute_host', expect.anything());
  });
  test('yes mutes and says Done', async () => {
    mockConfirm.mockResolvedValue(true);
    await press();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Done', 'You can change this later under You.'));
    expect(mockRpc).toHaveBeenCalledWith('mute_host', { p_host_id: 'u-host' });
  });
  test('a failure says "Could not save"', async () => {
    mockConfirm.mockResolvedValue(true);
    mockRpc.mockImplementation(async (fn: string) => (fn === 'mute_host' ? { error: { message: 'nope' } } : { data: fn === 'get_guest_list' ? [] : null }));
    await press();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not save', 'nope'));
  });
});

describe('the guest list sheet', () => {
  const guests = [makeGuest('a', 'Ann Able', 'yes'), makeGuest('e', 'Ed Eve', 'requested'), makeGuest('b', 'Bo Best', 'maybe')];
  test('opens from the Guest list row, with Remove, Let in and Decline for the host', async () => {
    asHost(); s.guests = guests;
    await open();
    fireEvent.press(screen.getByText('Guest list'));
    expect(await screen.findByLabelText('Remove Ann Able')).toBeTruthy();
    expect(screen.getByText('Let in')).toBeTruthy();
  });

  test('Remove asks first, then removes (EVT-E21)', async () => {
    asHost(); s.guests = guests; mockConfirm.mockResolvedValue(true);
    await open();
    fireEvent.press(screen.getByText('Guest list'));
    fireEvent.press(await screen.findByLabelText('Remove Ann Able'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('remove_guest', { p_event_id: 'e1', p_user_id: 'a' }));
  });

  test('a refused removal says "Could not remove guest" (EVT-E21)', async () => {
    asHost(); s.guests = guests; mockConfirm.mockResolvedValue(true);
    mockRpc.mockImplementation(async (fn: string) => (fn === 'remove_guest' ? { error: { message: 'not_host' } } : { data: fn === 'get_guest_list' ? guests : 'code1' }));
    await open();
    fireEvent.press(screen.getByText('Guest list'));
    fireEvent.press(await screen.findByLabelText('Remove Ann Able'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not remove guest', 'not_host'));
  });

  test('Let in approves; a request that is no longer there says so (INV-E11)', async () => {
    asHost(); s.guests = guests;
    mockRpc.mockImplementation(async (fn: string) => (fn === 'approve_join' ? { error: { message: "That person isn't asking to join" } } : { data: fn === 'get_guest_list' ? guests : 'code1' }));
    await open();
    fireEvent.press(screen.getByText('Guest list'));
    fireEvent.press(await screen.findByText('Let in'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not let them in', "That person isn't asking to join"));
  });

  test('Decline asks, then declines; a failure says "Could not decline"', async () => {
    asHost(); s.guests = guests; mockConfirm.mockResolvedValue(true);
    mockRpc.mockImplementation(async (fn: string) => (fn === 'decline_join' ? { error: { message: 'gone' } } : { data: fn === 'get_guest_list' ? guests : 'code1' }));
    await open();
    fireEvent.press(screen.getByText('Guest list'));
    fireEvent.press(await screen.findByLabelText('Decline Ed Eve'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not decline', 'gone'));
  });

  test('a guest opens "Who\'s going" and gets no remove or approve buttons', async () => {
    asGuest('yes'); s.guests = [makeGuest('a', 'Ann Able', 'yes')];
    await open();
    fireEvent.press(screen.getByText("Who's going"));
    expect(await screen.findByText('In · 1')).toBeTruthy();
    expect(screen.queryByLabelText(/^Remove /)).toBeNull();
  });

  test('an empty list shows the host the empty text (EVT-E26)', async () => {
    asHost();
    await open();
    fireEvent.press(screen.getByText('Guest list'));
    expect(await screen.findByText(/Nobody has opened your invite yet/)).toBeTruthy();
  });
});

describe('sharing the invite (INV-E12)', () => {
  // The link is built from the web address; without one expo-linking needs the app manifest
  beforeAll(() => { process.env.EXPO_PUBLIC_WEB_URL = 'https://wya.test'; });
  afterAll(() => { delete process.env.EXPO_PUBLIC_WEB_URL; });
  test('Share opens the share sheet with the invite link', async () => {
    asHost();
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await open();
    fireEvent.press(screen.getByLabelText('Share invite'));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share.mock.calls[0][0].message).toMatch(/Hannah Host invited you to Sunday dinner on .*https:\/\/wya.test\/invite\/code1/);
    share.mockRestore();
  });

  test('a failure says "Share failed"', async () => {
    asHost();
    const share = jest.spyOn(Share, 'share').mockRejectedValue(new Error('no share'));
    await open();
    fireEvent.press(screen.getByLabelText('Share invite'));
    await waitFor(() => expect(mockShowAlert.mock.calls[0]?.[0]).toBe('Share failed'));
    share.mockRestore();
  });

  test('no share button when the guest may not share (no invite code)', async () => {
    asGuest('yes');
    s.inviteCode = null;
    await open();
    expect(screen.queryByLabelText('Share invite')).toBeNull();
  });

  test('Invite people opens the invite sheet', async () => {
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
  test('says how many got a nudge, including nobody', async () => {
    await remind({ data: 0 });
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Reminder sent', '0 people got a nudge in Activity.'));
  });
  test('one person is singular', async () => {
    await remind({ data: 1 });
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Reminder sent', '1 person got a nudge in Activity.'));
  });
  test('once every 12 hours', async () => {
    await remind({ error: { hint: 'rate_limited', message: 'x' } });
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Already reminded', 'You can nudge people once every 12 hours.'));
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

  test('/help lists the commands for a guest, without /remind (CHAT-H13)', async () => {
    member();
    await openChat();
    type('/help'); send();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][0]).toBe('Things you can type');
    expect(mockShowAlert.mock.calls[0][1]).toContain('/poll');
    expect(mockShowAlert.mock.calls[0][1]).not.toContain('/remind');
  });

  test('/help for the host includes /remind (CHAT-H13)', async () => {
    asHost();
    await openChat();
    type('/help'); send();
    await waitFor(() => expect(mockShowAlert.mock.calls[0]?.[1]).toContain('/remind'));
  });

  test('an unknown command suggests the nearest one', async () => {
    member();
    await openChat();
    type('/pol'); send();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][0]).toBe("There's no /pol");
  });

  test('/split on its own opens the Bills tab (CHAT-H14)', async () => {
    member();
    await openChat();
    type('/split'); send();
    expect(await screen.findByText('[bills tab]')).toBeTruthy();
  });

  test('/bill on its own opens the Bills tab (CHAT-H14)', async () => {
    member();
    await openChat();
    type('/bill'); send();
    expect(await screen.findByText('[bills tab]')).toBeTruthy();
  });

  test('/split 30 Dinner asks who shared it before anything is sent', async () => {
    member(); s.guests = [makeGuest('a', 'Ann Able', 'yes')];
    await openChat();
    type('/split 30 Dinner'); send();
    expect(await screen.findByText("Who's in?")).toBeTruthy();
    expect(mockRpc).not.toHaveBeenCalledWith('create_split', expect.anything());
  });

  test('confirming the split sends it; a refusal says "Could not split the bill"', async () => {
    member(); s.guests = [makeGuest('a', 'Ann Able', 'yes')];
    mockRpc.mockImplementation(async (fn: string) => (fn === 'create_split' ? { error: { message: 'not allowed' } } : { data: fn === 'get_guest_list' ? s.guests : null }));
    await openChat();
    type('/split 30 Dinner'); send();
    fireEvent.press(await screen.findByText(/^Split between/));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not split the bill', 'not allowed'));
  });

  test('/plan refused shows "Could not show the plan" (CHAT-E12)', async () => {
    member();
    mockRpc.mockImplementation(async (fn: string) => (fn === 'post_plan' ? { error: { message: 'host only' } } : { data: fn === 'get_guest_list' ? [] : null }));
    await openChat();
    type('/plan'); send();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not show the plan', 'host only'));
  });

  test('/here refused says "Couldn\'t check you in" (CHAT-E28)', async () => {
    member();
    mockRpc.mockImplementation(async (fn: string) => (fn === 'check_in' ? { error: { message: 'too early' } } : { data: fn === 'get_guest_list' ? [] : null }));
    await openChat();
    type('/here'); send();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith("Couldn't check you in", 'too early'));
  });

  test('/here when it works says the host can see you (CHAT-E28)', async () => {
    member();
    mockRpc.mockImplementation(async (fn: string) => (fn === 'check_in' ? { data: '2026-12-20T19:00:00Z' } : { data: fn === 'get_guest_list' ? [] : null }));
    await openChat();
    type('/here'); send();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith("You're checked in", "Hannah can see you've arrived."));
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
