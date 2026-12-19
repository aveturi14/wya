// "Invite your people" (H4): past people, circles, one-call invites, WhatsApp / Text / Copy link (#266, #320). INV-E20..E25, INV-E31 (screen).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import InvitePeople, { inviteLabel } from '@/components/InvitePeople';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
const mockUser = { id: 'u-me' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
const mockRpc = jest.fn();
let mockCircles: object[] = [];
let mockMembers: object[] = [];
const one = (data: object) => ({ eq: () => ({ maybeSingle: async () => ({ data }) }) });
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    from: (table: string) => ({
      select: () => {
        if (table === 'circles') return { order: async () => ({ data: mockCircles }) };
        if (table === 'events') return one({ title: 'Sunday dinner' });
        if (table === 'profiles') return one({ full_name: 'Hana Host' });
        return Promise.resolve({ data: mockMembers });
      },
    }),
  },
}));
const mockShowAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a) }));
const mockCopy = jest.fn();
jest.mock('expo-clipboard', () => ({ setStringAsync: (...a: unknown[]) => mockCopy(...a) }));
const mockOpenURL = jest.fn();
jest.mock('expo-linking', () => ({ openURL: (...a: unknown[]) => mockOpenURL(...a), createURL: (p: string) => `wya://${p}` }));

const people = [
  { user_id: 'a', full_name: 'Ann Able', avatar_url: null, events_together: 1 },
  { user_id: 'b', full_name: 'Bo Best', avatar_url: null, events_together: 4 },
  { user_id: 'c', full_name: 'Cy Cole', avatar_url: null, events_together: 2 },
];
let rpcResults: Record<string, { data?: unknown; error?: { message: string } | null }>;

const setup = async (over: Partial<React.ComponentProps<typeof InvitePeople>> = {}, rows = people) => {
  rpcResults = {
    get_recent_people: { data: rows },
    invite_people: { data: { invited: ['a'], skipped: [] } },
    get_invite_code: { data: 'abc123' },
    create_circle: { data: 'ci1' },
  };
  mockRpc.mockImplementation(async (fn: string) => rpcResults[fn] ?? { data: null, error: null });
  const onClose = jest.fn();
  render(<InvitePeople eventId="e1" existing={['c']} visible onClose={onClose} {...over} />);
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_recent_people', { p_limit: 60 }));
  await screen.findByText('Ann Able');
  return onClose;
};

beforeEach(() => {
  mockRpc.mockReset(); mockShowAlert.mockReset(); mockOpenURL.mockReset(); mockCopy.mockReset(); mockCircles = []; mockMembers = [];
  process.env.EXPO_PUBLIC_WEB_URL = 'https://wya.example';
});

test('lists past people with how many events together, minus people already on the event', async () => {
  await setup();
  expect(screen.getByText('1 event together')).toBeTruthy();
  expect(screen.getByText('4 events together')).toBeTruthy();
  expect(screen.queryByText('Cy Cole')).toBeNull();
});

test('no past people: the empty text points to the link (INV-E25)', async () => {
  mockRpc.mockResolvedValue({ data: [] });
  render(<InvitePeople eventId="e1" existing={[]} visible onClose={jest.fn()} />);
  expect(await screen.findByText(/Once you've been to events with people/)).toBeTruthy();
});

test('Invite is disabled until someone is ticked, then names them (INV-E25, H4)', async () => {
  await setup();
  fireEvent.press(screen.getByText('Pick people to invite'));
  expect(mockRpc).not.toHaveBeenCalledWith('invite_people', expect.anything());
  fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
  expect(screen.getByText('Invite Ann')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Bo Best, not picked'));
  expect(screen.getByText('Invite Ann and Bo')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Bo Best, picked'));
  expect(screen.getByText('Invite Ann')).toBeTruthy();
});

test('the button names up to three people, then counts the rest (H4)', () => {
  expect(inviteLabel([])).toBe('Pick people to invite');
  expect(inviteLabel(['Gus', 'Mia', 'Priya'])).toBe('Invite Gus, Mia and Priya');
  expect(inviteLabel(['Gus', 'Mia', 'Priya', 'Noah'])).toBe('Invite Gus, Mia and 2 others');
});

test('the sheet opens with the three ways to send it, then people you have been out with (H4)', async () => {
  await setup();
  expect(screen.getByLabelText('WhatsApp')).toBeTruthy();
  expect(screen.getByLabelText('Text')).toBeTruthy();
  expect(screen.getByLabelText('Copy link')).toBeTruthy();
  expect(screen.getByText("People you've been out with")).toBeTruthy();
});

test('Invite is one call with the people picked, and says who was invited', async () => {
  const onClose = await setup();
  fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
  fireEvent.press(screen.getByText('Invite Ann'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('1 person invited', "They'll see it in Activity."));
  expect(mockRpc).toHaveBeenCalledWith('invite_people', { p_event_id: 'e1', p_user_ids: ['a'] });
  expect(mockRpc).not.toHaveBeenCalledWith('propose_action', expect.anything());
  expect(mockRpc).not.toHaveBeenCalledWith('approve_action', expect.anything());
  expect(onClose).toHaveBeenCalled();
});

test('skipped people are named with the reason, and several invited is plural (INV-E31 screen)', async () => {
  const onClose = await setup();
  rpcResults.invite_people = { data: { invited: ['a', 'b'], skipped: [{ user_id: 'a', reason: 'unavailable' }, { user_id: 'b', reason: 'removed' }, { user_id: 'zz', reason: 'odd' }] } };
  fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
  fireEvent.press(screen.getByText('Invite Ann'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
  expect(mockShowAlert).toHaveBeenCalledWith('2 people invited', "Ann: can't be invited right now\nBo: removed from this event\nSomeone: odd");
  expect(onClose).toHaveBeenCalled();
});

test('a refused invite shows "Could not invite" and keeps the sheet open (INV-E20)', async () => {
  const onClose = await setup();
  rpcResults.invite_people = { error: { message: 'rate_limited' } };
  fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
  fireEvent.press(screen.getByText('Invite Ann'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not invite', 'rate_limited'));
  expect(onClose).not.toHaveBeenCalled();
});

describe('circles', () => {
  test('a circle chip ticks its members, skipping anyone already on the event', async () => {
    mockCircles = [{ id: 'ci1', name: 'Uni friends' }];
    mockMembers = [{ circle_id: 'ci1', user_id: 'a' }, { circle_id: 'ci1', user_id: 'c' }, { circle_id: 'other', user_id: 'b' }];
    await setup();
    fireEvent.press(await screen.findByText('Uni friends'));
    expect(screen.getByLabelText('Ann Able, picked')).toBeTruthy();
    expect(screen.getByLabelText('Bo Best, not picked')).toBeTruthy();
  });

  test('saving a circle needs two or more picked and a name, then adds each member (INV-E24)', async () => {
    await setup();
    fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
    expect(screen.queryByPlaceholderText(/Save as a circle/)).toBeNull();
    fireEvent.press(screen.getByLabelText('Bo Best, not picked'));
    fireEvent.changeText(screen.getByPlaceholderText(/Save as a circle/), 'Pub crew');
    fireEvent.press(screen.getByText('Save'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('add_circle_member', { p_circle_id: 'ci1', p_user_id: 'b' }));
    expect(mockRpc).toHaveBeenCalledWith('create_circle', { p_name: 'Pub crew' });
    expect(mockRpc).toHaveBeenCalledWith('add_circle_member', { p_circle_id: 'ci1', p_user_id: 'a' });
  });

  test('a refused circle name shows "Could not save" and adds nobody (INV-E24)', async () => {
    await setup();
    rpcResults.create_circle = { error: { message: 'name too long' } };
    fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
    fireEvent.press(screen.getByLabelText('Bo Best, not picked'));
    fireEvent.changeText(screen.getByPlaceholderText(/Save as a circle/), 'x'.repeat(41));
    fireEvent.press(screen.getByText('Save'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not save', 'name too long'));
    expect(mockRpc).not.toHaveBeenCalledWith('add_circle_member', expect.anything());
  });
});

describe('hand-offs to WhatsApp, Text and Copy link', () => {
  test('WhatsApp reads the invite link, then opens wa.me with the host, event and link (INV-E22/E23)', async () => {
    await setup();
    fireEvent.press(screen.getByText('WhatsApp'));
    await waitFor(() => expect(mockOpenURL).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith('get_invite_code', { p_event_id: 'e1' });
    expect(mockRpc).not.toHaveBeenCalledWith('propose_action', expect.anything());
    const opened = decodeURIComponent(mockOpenURL.mock.calls[0][0] as string);
    expect(opened).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(opened).toContain('Hana invited you to Sunday dinner: https://wya.example/invite/abc123');
  });
  test('Text opens the messages app', async () => {
    await setup();
    fireEvent.press(screen.getByText('Text'));
    await waitFor(() => expect(mockOpenURL).toHaveBeenCalled());
    expect(mockOpenURL.mock.calls[0][0]).toMatch(/^sms:/);
  });
  test('refused without the right to share (no code) shows "Could not share" and opens nothing (INV-E22)', async () => {
    await setup();
    rpcResults.get_invite_code = { data: null };
    fireEvent.press(screen.getByText('WhatsApp'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not share', expect.stringContaining("can't share")));
    expect(mockOpenURL).not.toHaveBeenCalled();
  });
  test('an error reading the link shows its message', async () => {
    await setup();
    rpcResults.get_invite_code = { error: { message: 'offline' } };
    fireEvent.press(screen.getByText('WhatsApp'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not share', 'offline'));
  });
  test('WhatsApp that will not open says so (INV-E23)', async () => {
    await setup();
    mockOpenURL.mockRejectedValue(new Error('no app'));
    fireEvent.press(screen.getByText('WhatsApp'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not open it', 'Is WhatsApp installed?'));
  });
  test('Text with no messages app says so (INV-E23)', async () => {
    await setup();
    mockOpenURL.mockRejectedValue(new Error('no app'));
    fireEvent.press(screen.getByText('Text'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not open it', 'This device has no messages app.'));
  });
  test('Copy link copies the message, then the tile says Copied (H4)', async () => {
    await setup();
    fireEvent.press(screen.getByLabelText('Copy link'));
    await waitFor(() => expect(mockCopy).toHaveBeenCalledWith(expect.stringContaining('https://wya.example/invite/abc123')));
    expect(await screen.findByLabelText('Copied')).toBeTruthy();
  });
  test('a clipboard that refuses says so', async () => {
    await setup();
    mockCopy.mockRejectedValue(new Error('denied'));
    fireEvent.press(screen.getByLabelText('Copy link'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not copy it', expect.any(String)));
  });
});

test('closed: nothing is loaded or drawn', () => {
  render(<InvitePeople eventId="e1" existing={[]} visible={false} onClose={jest.fn()} />);
  expect(mockRpc).not.toHaveBeenCalled();
  expect(screen.queryByText('WhatsApp')).toBeNull();
});
