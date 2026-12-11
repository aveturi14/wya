// "Invite your people": past people, circles, WhatsApp and text hand-offs (#266). INV-E20..E25, INV-E31 (screen).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import InvitePeople from '@/components/InvitePeople';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
const mockRpc = jest.fn();
let mockCircles: object[] = [];
let mockMembers: object[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    from: (table: string) => ({
      select: () => (table === 'circles' ? { order: async () => ({ data: mockCircles }) } : Promise.resolve({ data: mockMembers })),
    }),
  },
}));
const mockShowAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a) }));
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
    propose_action: { data: 'act1' },
    approve_action: { data: { invited: ['a'], skipped: [] } },
    create_circle: { data: 'ci1' },
  };
  mockRpc.mockImplementation(async (fn: string) => rpcResults[fn] ?? { data: null, error: null });
  const onClose = jest.fn();
  render(<InvitePeople eventId="e1" existing={['c']} visible onClose={onClose} {...over} />);
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_recent_people', { p_limit: 60 }));
  await screen.findByText('Ann Able');
  return onClose;
};

beforeEach(() => { mockRpc.mockReset(); mockShowAlert.mockReset(); mockOpenURL.mockReset(); mockCircles = []; mockMembers = []; });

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

test('Invite is disabled until someone is ticked, then counts them (INV-E25)', async () => {
  await setup();
  fireEvent.press(screen.getByText('Pick people to invite'));
  expect(mockRpc).not.toHaveBeenCalledWith('propose_action', expect.anything());
  fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
  expect(screen.getByText('Invite 1 person')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Bo Best, not picked'));
  expect(screen.getByText('Invite 2 people')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Bo Best, picked'));
  expect(screen.getByText('Invite 1 person')).toBeTruthy();
});

test('Invite proposes then approves the action and says who was invited', async () => {
  const onClose = await setup();
  fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
  fireEvent.press(screen.getByText('Invite 1 person'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('1 person invited', "They'll see it in Activity."));
  expect(mockRpc).toHaveBeenCalledWith('propose_action', { p_kind: 'invite_people', p_event_id: 'e1', p_payload: { user_ids: ['a'] }, p_ttl_seconds: 600 });
  expect(mockRpc).toHaveBeenCalledWith('approve_action', { p_action_id: 'act1' });
  expect(onClose).toHaveBeenCalled();
});

test('skipped people are named with the reason, and several invited is plural (INV-E31 screen)', async () => {
  const onClose = await setup();
  rpcResults.approve_action = { data: { invited: ['a', 'b'], skipped: [{ user_id: 'a', reason: 'unavailable' }, { user_id: 'b', reason: 'removed' }, { user_id: 'zz', reason: 'odd' }] } };
  fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
  fireEvent.press(screen.getByText('Invite 1 person'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
  expect(mockShowAlert).toHaveBeenCalledWith('2 people invited', "Ann: can't be invited right now\nBo: removed from this event\nSomeone: odd");
  expect(onClose).toHaveBeenCalled();
});

test('a refused invite shows "Could not invite" and keeps the sheet open (INV-E20)', async () => {
  const onClose = await setup();
  rpcResults.approve_action = { error: { message: 'rate_limited' } };
  fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
  fireEvent.press(screen.getByText('Invite 1 person'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not invite', 'rate_limited'));
  expect(onClose).not.toHaveBeenCalled();
});

test('a failed proposal never calls approve', async () => {
  await setup();
  rpcResults.propose_action = { error: { message: 'not_host' } };
  fireEvent.press(screen.getByLabelText('Ann Able, not picked'));
  fireEvent.press(screen.getByText('Invite 1 person'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not invite', 'not_host'));
  expect(mockRpc).not.toHaveBeenCalledWith('approve_action', expect.anything());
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

describe('hand-offs to WhatsApp and Text', () => {
  const link = { text: 'Join Sunday dinner', url: 'invite/abc123' };
  test('WhatsApp proposes, approves, opens wa.me with the message, then marks it executed (INV-E22/E23)', async () => {
    await setup();
    rpcResults.approve_action = { data: link };
    fireEvent.press(screen.getByText('WhatsApp'));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('mark_action_executed', { p_action_id: 'act1' }));
    expect(mockRpc).toHaveBeenCalledWith('propose_action', { p_kind: 'share_link', p_event_id: 'e1', p_payload: { channel: 'whatsapp' } });
    const opened = mockOpenURL.mock.calls[0][0] as string;
    expect(opened).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(decodeURIComponent(opened)).toContain('Join Sunday dinner: ');
    expect(decodeURIComponent(opened)).toContain('invite/abc123');
  });
  test('Text opens the messages app', async () => {
    await setup();
    rpcResults.approve_action = { data: link };
    fireEvent.press(screen.getByText('Text'));
    await waitFor(() => expect(mockOpenURL).toHaveBeenCalled());
    expect(mockOpenURL.mock.calls[0][0]).toMatch(/^sms:/);
  });
  test('refused without the right to share shows "Could not share" and opens nothing (INV-E22)', async () => {
    await setup();
    rpcResults.approve_action = { error: { message: 'not_allowed' } };
    fireEvent.press(screen.getByText('WhatsApp'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not share', 'not_allowed'));
    expect(mockOpenURL).not.toHaveBeenCalled();
  });
  test('WhatsApp that will not open says so, and the action is not marked executed (INV-E23)', async () => {
    await setup();
    rpcResults.approve_action = { data: link };
    mockOpenURL.mockRejectedValue(new Error('no app'));
    fireEvent.press(screen.getByText('WhatsApp'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not open it', 'Is WhatsApp installed?'));
    expect(mockRpc).not.toHaveBeenCalledWith('mark_action_executed', expect.anything());
  });
  test('Text with no messages app says so (INV-E23)', async () => {
    await setup();
    rpcResults.approve_action = { data: link };
    mockOpenURL.mockRejectedValue(new Error('no app'));
    fireEvent.press(screen.getByText('Text'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not open it', 'This device has no messages app.'));
  });
});

test('the Link button shows only when the page gives a share handler', async () => {
  const onShareLink = jest.fn();
  await setup({ onShareLink });
  fireEvent.press(screen.getByText('Link'));
  expect(onShareLink).toHaveBeenCalled();
});
test('no Link button without a handler', async () => {
  await setup();
  expect(screen.queryByText('Link')).toBeNull();
});

test('closed: nothing is loaded or drawn', () => {
  render(<InvitePeople eventId="e1" existing={[]} visible={false} onClose={jest.fn()} />);
  expect(mockRpc).not.toHaveBeenCalled();
  expect(screen.queryByText('WhatsApp')).toBeNull();
});
