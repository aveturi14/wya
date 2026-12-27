// The invite link screen: what a signed-out visitor sees, answering first, stopped links, waiting for approval (#266, J2 #316).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
// INV-H5, INV-E1, INV-E5, INV-E7, INV-E16 (screen), plus the preview copy.
import InviteScreen from '@/app/invite/[code]';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { query } from '@/tests/components/support/query';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a), functions: { invoke: jest.fn() }, auth: { verifyOtp: jest.fn() } } }));
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn() }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: mockReplace }), useLocalSearchParams: () => ({ code: 'abc123' }) }));
let mockSession: object | null = null;
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: mockSession, loading: false }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));

const preview = (over: object = {}) => ({
  event_id: 'e1', title: 'Sunday dinner', date: '2026-12-20T19:00:00', host_name: 'Hannah Host', cover_image: null, theme: 'sunset',
  requires_approval: false, link_status: 'open', poster_line: null, stickers: null, venue_name: 'The Corner Pub', kind: 'fixed',
  invite_note: null, going_count: 0, maybe_count: 0, deposit_mode: 'none', deposit_cents: 0, cutoff_hours: 24, ...over,
});
let previewResult: { data?: object[] | null; error?: object | null };
let acceptResult: { data?: string | null; error?: { code?: string; message: string } | null };
let myRsvp: string | null;
let saveResult: { error: { code?: string; hint?: string; message: string } | null };
let saved: Record<string, unknown>[];

beforeEach(() => {
  [mockRpc, mockFrom, mockPush, mockReplace].forEach((m) => m.mockReset());
  mockSession = null; myRsvp = 'invited'; saveResult = { error: null }; saved = [];
  previewResult = { data: [preview()] };
  acceptResult = { data: 'e1' };
  mockRpc.mockImplementation(async (fn: string) => (fn === 'get_invite_preview_v3' ? previewResult : acceptResult));
  mockFrom.mockImplementation((table: string) => ({
    select: () => query({ data: table === 'events' ? { host_id: 'u-host' } : myRsvp ? { status: myRsvp } : null }),
    update: (values: Record<string, unknown>) => { saved.push(values); return query(saveResult); },
  }));
});

const signedIn = () => { mockSession = { user: { id: 'u-me' } }; };

describe('a signed-out visitor', () => {
  test('sees who invited them, the plan, and that the address shows once they are in', async () => {
    previewResult = { data: [preview({ going_count: 4, maybe_count: 2 })] };
    render(<InviteScreen />);
    expect(await screen.findByText('Hannah Host')).toBeTruthy();
    expect(screen.getByText('invited you')).toBeTruthy();
    expect(screen.getByText('4 going, 2 maybe')).toBeTruthy();
    expect(screen.getByText("The address shows once you're in.")).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith('get_invite_preview_v3', { p_code: 'abc123' });
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
  });

  test('no going line when nobody has answered yet', async () => {
    render(<InviteScreen />);
    await screen.findByText(/invited you/);
    expect(screen.queryByText(/going/)).toBeNull();
  });

  test('the answer comes first: no name or email is asked until one is chosen', async () => {
    render(<InviteScreen />);
    await screen.findByText("I'm in");
    expect(screen.getByText('Maybe')).toBeTruthy();
    expect(screen.getByText("Can't go")).toBeTruthy();
    expect(screen.queryByPlaceholderText('Alex Rivera')).toBeNull();
    expect(screen.queryByText(/Continue with email/)).toBeNull();
  });

  test.each([
    ["I'm in", "You're in for Sunday dinner."],
    ['Maybe', "You're a maybe for Sunday dinner."],
  ])('%s opens "Save your answer" that says what is being saved', async (button, words) => {
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText(button));
    expect(screen.getByText(/Save your/)).toBeTruthy();
    expect(screen.getByText(new RegExp(words))).toBeTruthy();
    expect(screen.getByPlaceholderText('Alex Rivera')).toBeTruthy();
    expect(screen.getByText('Email me a code')).toBeTruthy();
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
  });

  test('a link that needs approval says so, and the sheet says it asks to join', async () => {
    previewResult = { data: [preview({ requires_approval: true })] };
    render(<InviteScreen />);
    expect(await screen.findByText(/Hannah approves each guest\./)).toBeTruthy();
    fireEvent.press(screen.getByText("I'm in"));
    expect(screen.getByText(/Hannah approves new guests, so this asks to join/)).toBeTruthy();
  });

  test('a photo event draws the same invite (P1)', async () => {
    previewResult = { data: [preview({ cover_image: 'https://example.test/p.jpg' })] };
    render(<InviteScreen />);
    expect(await screen.findByTestId('event-photo')).toBeTruthy();
    expect(screen.getByText("I'm in")).toBeTruthy();
  });

  test('a legacy pledge event shows no pledge or fine wording', async () => {
    previewResult = { data: [preview({ deposit_mode: 'pledge', deposit_cents: 1000 })] };
    render(<InviteScreen />);
    await screen.findByText("I'm in");
    expect(screen.queryByText(/pledge|fine|Only if you don't show/i)).toBeNull();
  });

  test('"I already have an account" goes to sign-in and comes back to this invite', async () => {
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText('I already have an account'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/invite/abc123' } });
  });
});

describe('a link that does not work', () => {
  test('an unknown code says the link may be wrong or the event deleted', async () => {
    previewResult = { data: [] };
    render(<InviteScreen />);
    expect(await screen.findByText("This invite doesn't work")).toBeTruthy();
    expect(screen.getByText(/The link may be wrong, or the event was deleted/)).toBeTruthy();
  });

  test.each([
    ['expired', 'This invite has expired', /has run out. Ask Hannah for a new one/],
    ['used_up', 'This invite is used up', /used as many times as Hannah allowed/],
    ['full', 'This event is full', /hit its guest limit/], // INV-E5
  ])('a %s link has its own card', async (status, title, body) => {
    previewResult = { data: [preview({ link_status: status })] };
    render(<InviteScreen />);
    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.getByText(body)).toBeTruthy();
  });

  test('a signed-out person on a stopped link can still sign in if they are already on the event (INV-H7)', async () => {
    previewResult = { data: [preview({ link_status: 'expired' })] };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm already on it: sign in"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo: '/invite/abc123' } });
  });

  test('a signed-in member can open a stopped link without using it', async () => {
    signedIn();
    previewResult = { data: [preview({ link_status: 'full' })] };
    myRsvp = 'yes';
    render(<InviteScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(screen.queryByText("I'm already on it: sign in")).toBeNull();
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
  });

  test('signed out, Go home goes to the welcome page', async () => {
    previewResult = { data: [] };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText('Go home'));
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/welcome');
  });
});

describe('network failure (INV-E1)', () => {
  test('a failed preview says "Couldn\'t open the invite", and Try again loads it again', async () => {
    previewResult = { data: null, error: { message: 'Failed to fetch' } };
    render(<InviteScreen />);
    expect(await screen.findByText("Couldn't open the invite")).toBeTruthy();
    expect(screen.queryByText("This invite doesn't work")).toBeNull();
    previewResult = { data: [preview()] };
    fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText(/invited you/)).toBeTruthy();
  });

  test('a failed accept (no error code: never reached the database) also offers Try again', async () => {
    signedIn();
    myRsvp = null;
    acceptResult = { data: null, error: { message: 'Failed to fetch' } };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(await screen.findByText("Couldn't open the invite")).toBeTruthy();
  });
});

describe('a signed-in person', () => {
  test('an invited member answers with one tap and arrives with the celebration (M3)', async () => {
    signedIn();
    myRsvp = 'invited';
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
    expect(saved).toEqual([{ status: 'yes' }]);
    expect(screen.queryByPlaceholderText('Alex Rivera')).toBeNull(); // no sign-in sheet for someone signed in
  });

  test.each([['Maybe', 'maybe'], ["Can't go", 'no']])('%s is one tap too, with no celebration', async (button, status) => {
    signedIn();
    myRsvp = 'invited';
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText(button));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(saved).toEqual([{ status }]);
  });

  test("someone the host already invited isn't told the host still has to approve them", async () => {
    signedIn();
    previewResult = { data: [preview({ requires_approval: true })] };
    render(<InviteScreen />);
    expect(await screen.findByText("I'm in")).toBeTruthy();
    expect(screen.queryByText(/approves each guest/)).toBeNull();
  });

  test('a save that fails says so and stays on the invite for another go', async () => {
    signedIn();
    myRsvp = 'invited';
    saveResult = { error: { code: 'P0001', message: 'boom' } };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    await waitFor(() => expect(require('@/lib/alert').showAlert).toHaveBeenCalledWith("Couldn't save your answer", expect.any(String)));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByText("I'm in")).toBeTruthy();
  });

  test('a stranger can retry a join after the connection returns', async () => {
    signedIn(); myRsvp = null;
    acceptResult = { data: null, error: { message: 'Failed to fetch' } };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(await screen.findByText("Couldn't open the invite")).toBeTruthy();
    acceptResult = { data: 'e1' };
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(saved).toEqual([{ status: 'yes' }]);
  });

  test('a late join response after leaving the invite does not navigate or save', async () => {
    signedIn(); myRsvp = null;
    let finish!: (result: { data: string; error: null }) => void;
    mockRpc.mockImplementation((fn: string) => fn === 'get_invite_preview_v3' ? Promise.resolve(previewResult) : new Promise((resolve) => { finish = resolve; }));
    const view = render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    await waitFor(() => expect(finish).toBeDefined());
    view.unmount();
    finish({ data: 'e1', error: null });
    await Promise.resolve();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(saved).toEqual([]);
  });

  test('someone who already answered, or the host, goes straight to the event', async () => {
    signedIn();
    myRsvp = 'yes';
    const view = render(<InviteScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(saved).toEqual([]);
    view.unmount();
    mockReplace.mockReset(); myRsvp = null; // the host has no RSVP row
    mockSession = { user: { id: 'u-host' } };
    render(<InviteScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(saved).toEqual([]);
  });

  test('who asked to join sees the waiting screen, not the event (INV-H5)', async () => {
    signedIn();
    myRsvp = 'requested';
    previewResult = { data: [preview({ requires_approval: true })] };
    render(<InviteScreen />);
    expect(await screen.findByText('Hannah will let you know')).toBeTruthy();
    expect(screen.getByText("You asked to join. You'll see the answer in Activity.")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Go home'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
  });

  test('removed or refused: a vague "You can\'t join" with no reason (42501)', async () => {
    signedIn();
    myRsvp = null;
    acceptResult = { data: null, error: { code: '42501', message: 'removed' } };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(await screen.findByText(/You can't join this event/)).toBeTruthy();
    expect(screen.queryByText(/removed/)).toBeNull();
  });

  test('a technical refusal does not show its raw text (INV-E7, #263)', async () => {
    signedIn();
    myRsvp = null;
    acceptResult = { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.accept_invite' } };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(await screen.findByText("This invite doesn't work")).toBeTruthy();
    expect(screen.queryByText(/Could not find the function/)).toBeNull();
  });

  test('refused on a link already shown as full gets the full card, not the raw error (INV-E16)', async () => {
    signedIn();
    myRsvp = null;
    previewResult = { data: [preview({ link_status: 'full' })] };
    acceptResult = { data: null, error: { code: 'P0001', message: 'event_full' } };
    render(<InviteScreen />);
    expect(await screen.findByText('This event is full')).toBeTruthy();
    expect(screen.queryByText('event_full')).toBeNull();
  });

  test('an accept with no event id and no message says the link is no longer valid', async () => {
    signedIn();
    myRsvp = null;
    acceptResult = { data: null, error: null };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    expect(await screen.findByText('This invite link is no longer valid.')).toBeTruthy();
  });
});
