// The invite link's states (docs/flows/invite.md): preview, stopped links, joining, waiting, offline.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import InviteScreen from '@/app/invite/[code]';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
let mockMyRsvp: { status: string } | null = null;
// rsvps lookup after joining: from('rsvps').select().eq().eq().maybeSingle()
const mockUpdate = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    from: () => ({
      select: () => require('@/tests/components/support/query').query({ data: mockMyRsvp, error: null }),
      update: (v: unknown) => { mockUpdate(v); return require('@/tests/components/support/query').query({ error: null }); },
    }),
    functions: { invoke: jest.fn() },
    auth: { verifyOtp: jest.fn() },
  },
}));
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ code: 'seedinvite' }), useFocusEffect: jest.fn() }));
let mockSession: object | null = null;
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: mockSession, loading: false }) }));

// What get_invite_preview returns: never the address or who's going
const preview = {
  event_id: 'e1', title: 'Seed Dinner Party', date: '2027-01-15T08:00:00Z', host_name: 'Hannah Host', cover_image: null, theme: 'sunset',
  requires_approval: false, link_status: 'open', poster_line: 'come hungry', stickers: null, venue_name: null, kind: 'fixed',
  invite_note: null, going_count: 3, maybe_count: 1, deposit_mode: 'none', deposit_cents: 0, cutoff_hours: 24,
};
// rpc answers by function name
const answer = (p: object | null, accept: object = { data: 'e1', error: null }, previewError: object | null = null) => {
  mockRpc.mockImplementation(async (fn: string) => fn === 'get_invite_preview_v3' ? { data: p ? [p] : [], error: previewError } : accept);
};

beforeEach(() => {
  mockRpc.mockReset(); mockRouter.push.mockReset(); mockRouter.replace.mockReset();
  mockSession = null; mockMyRsvp = null;
});

describe('signed out', () => {
  test('INV-H1: a good link shows the host, counts and the three answers, never the address, and joins nothing', async () => {
    answer(preview);
    render(<InviteScreen />);
    expect(await screen.findByText("I'm in")).toBeTruthy();
    expect(screen.getByText('Hannah Host')).toBeTruthy();
    expect(screen.getByText('invited you')).toBeTruthy();
    expect(screen.getByText('3 going, 1 maybe')).toBeTruthy();
    expect(screen.getByText("The address shows once you're in.")).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith('get_invite_preview_v3', { p_code: 'seedinvite' });
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
  });

  test('the signed-out preview shows only the trimmed public note', async () => {
    answer({
      ...preview, invite_note: '  Bring a dessert.  ', description: 'Private description',
      address: 'Private street address', guest_notes: 'Private guest notes',
    });
    render(<InviteScreen />);
    expect(await screen.findByText('Bring a dessert.', { normalizer: (value) => value })).toBeTruthy();
    expect(screen.queryByText(/Private/)).toBeNull();
  });

  test('a database without v3 is asked for v2, and shows its note', async () => {
    mockRpc.mockImplementation(async (fn: string) => fn === 'get_invite_preview_v3'
      ? { data: null, error: { code: 'PGRST202' } }
      : { data: [{ ...preview, invite_note: 'Bring a dessert.' }], error: null });
    render(<InviteScreen />);
    expect(await screen.findByText('Bring a dessert.')).toBeTruthy();
    expect(mockRpc.mock.calls.map(([fn]) => fn)).toEqual(['get_invite_preview_v3', 'get_invite_preview_v2']);
    expect(screen.queryByText('Deposit')).toBeNull();
  });

  test('an older database still opens the invite when v3 and v2 are absent', async () => {
    mockRpc.mockImplementation(async (fn: string) => fn === 'get_invite_preview'
      ? { data: [{ ...preview, description: 'Private description' }], error: null }
      : { data: null, error: { code: 'PGRST202' } });
    render(<InviteScreen />);
    expect(await screen.findByText("I'm in")).toBeTruthy();
    expect(mockRpc.mock.calls.map(([fn]) => fn)).toEqual(['get_invite_preview_v3', 'get_invite_preview_v2', 'get_invite_preview']);
    expect(screen.queryByText('Private description')).toBeNull();
  });

  test('INV-H4: an approval link says the host approves, and saving the answer asks to join', async () => {
    answer({ ...preview, requires_approval: true });
    render(<InviteScreen />);
    expect(await screen.findByText(/Hannah approves each guest\./)).toBeTruthy();
    fireEvent.press(screen.getByText("I'm in"));
    expect(screen.getByText(/so this asks to join/)).toBeTruthy();
  });

  test('choosing an answer opens the save-your-answer form', async () => {
    answer(preview);
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(screen.getByText('Email me a code')).toBeTruthy();
    expect(screen.getByPlaceholderText('Alex Rivera')).toBeTruthy();
  });

  test('AUTH-H6: I already have an account signs in and comes back here', async () => {
    answer(preview);
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText('I already have an account'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/invite/seedinvite' } });
  });

  test("INV-E2: a wrong code or deleted event says the invite doesn't work", async () => {
    answer(null);
    render(<InviteScreen />);
    expect(await screen.findByText("This invite doesn't work")).toBeTruthy();
    expect(screen.getByText('The link may be wrong, or the event was deleted. Ask the host for a new one.')).toBeTruthy();
    expect(screen.queryByText("I'm already on it: sign in")).toBeNull();
    fireEvent.press(screen.getByText('Go home'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/welcome');
  });

  test.each([
    ['INV-E3', 'expired', 'This invite has expired', 'The link for Seed Dinner Party has run out. Ask Hannah for a new one.'],
    ['INV-E4', 'used_up', 'This invite is used up', 'The link for Seed Dinner Party has been used as many times as Hannah allowed. Ask them for a new one.'],
    ['INV-E5', 'full', 'This event is full', 'Seed Dinner Party has hit its guest limit. Ask Hannah to make room, or watch for the next one.'],
  ])('%s: a %s link says why and offers sign-in for people already on it', async (_, status, title, body) => {
    answer({ ...preview, link_status: status });
    render(<InviteScreen />);
    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.getByText(body)).toBeTruthy();
    // The sender and the small card, not the old grey poster
    expect(screen.getByText('Hannah Host')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Seed Dinner Party' })).toBeTruthy();
    expect(screen.queryByText("I'm in")).toBeNull();
    fireEvent.press(screen.getByText("I'm already on it: sign in"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/invite/seedinvite' } });
  });

  test("INV-E1: a network failure says it couldn't open, and Try again asks again", async () => {
    answer(null, undefined, { message: 'TypeError: Failed to fetch' });
    render(<InviteScreen />);
    expect(await screen.findByText("Couldn't open the invite")).toBeTruthy();
    expect(screen.getByText('Check your connection and try again.')).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledTimes(1);
    answer(preview);
    fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText("I'm in")).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });
});

describe('signed in', () => {
  beforeEach(() => { mockSession = { user: { id: 'u-jo' } }; });

  test('INV-H2: joins, then one tap on I\'m in saves the answer and opens the event', async () => {
    answer(preview);
    mockMyRsvp = null;
    mockUpdate.mockReset();
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    fireEvent.press(await screen.findByText("I'm in"));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/event/e1'));
    expect(mockRpc).toHaveBeenCalledWith('accept_invite', { p_code: 'seedinvite' });
    expect(mockUpdate).toHaveBeenCalledWith({ status: 'yes' });
  });

  test('INV-H3: someone already on the event goes straight there, answer untouched', async () => {
    answer(preview);
    mockMyRsvp = { status: 'maybe' };
    mockUpdate.mockReset();
    render(<InviteScreen />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/event/e1'));
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test('INV-H5: someone who asked to join sees the waiting screen, not the event', async () => {
    answer({ ...preview, requires_approval: true });
    mockMyRsvp = { status: 'requested' };
    render(<InviteScreen />);
    expect(await screen.findByText('Hannah will let you know')).toBeTruthy();
    expect(screen.getByText("You asked to join. You'll see the answer in Activity.")).toBeTruthy();
    expect(screen.getByText('has your request')).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalledWith('/event/e1');
    fireEvent.press(screen.getByText('Go home'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/home');
  });

  test("INV-E6: removed or refused: can't join, without saying which", async () => {
    answer(preview, { data: null, error: { code: '42501', message: 'removed_from_event' } });
    mockMyRsvp = null;
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(await screen.findByText("You can't join this event. Ask the host if you think that's a mistake.")).toBeTruthy();
    expect(screen.queryByText(/removed_from_event/)).toBeNull();
    expect(screen.queryByText("I'm already on it: sign in")).toBeNull();
  });

  test('INV-E7: the link stops between preview and join: the reason is shown', async () => {
    answer(preview, { data: null, error: { code: 'P0001', message: 'This invite link has expired.', hint: 'invite_expired' } });
    mockMyRsvp = null;
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(await screen.findByText("This invite doesn't work")).toBeTruthy();
    expect(screen.getByText('This invite link has expired.')).toBeTruthy();
  });

  test("INV-E16: refused on a link already shown as stopped: the link's own card", async () => {
    answer({ ...preview, link_status: 'full' }, { data: null, error: { code: '42501', message: 'invite_full' } });
    render(<InviteScreen />);
    expect(await screen.findByText('This event is full')).toBeTruthy();
    expect(screen.queryByText(/You can't join this event/)).toBeNull();
  });

  test("INV-E1: join can't reach the server: offline screen, not a bad link", async () => {
    answer(preview, { data: null, error: { message: 'TypeError: Failed to fetch' } });
    mockMyRsvp = null;
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(await screen.findByText("Couldn't open the invite")).toBeTruthy();
  });

  test('a technical join error is shown in plain words (bug #263)', async () => {
    answer(preview, { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.accept_invite(p_code) in the schema cache' } });
    mockMyRsvp = null;
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(await screen.findByText("This invite doesn't work")).toBeTruthy();
    expect(screen.queryByText(/schema cache/)).toBeNull();
  });
});
