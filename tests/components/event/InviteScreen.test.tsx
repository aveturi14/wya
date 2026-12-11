// The invite link screen: what a signed-out visitor sees, stopped links, waiting for approval (#266).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
// INV-H5, INV-E1, INV-E5, INV-E7, INV-E16 (screen), plus the preview copy.
import InviteScreen from '@/app/invite/[code]';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { query } from './screenMocks';

jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@/components/ui/TabScreen', () => require('./screenMocks').tabScreen);
jest.mock('@/components/ui/Screen', () => require('./screenMocks').screen);
jest.mock('@/components/EmailCodeSignIn', () => ({ __esModule: true, default: ({ cta }: { cta: string }) => { const { Text } = require('react-native'); return <Text>{`[code sign-in: ${cta}]`}</Text>; } }));
const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a) } }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: mockReplace }), useLocalSearchParams: () => ({ code: 'abc123' }) }));
let mockSession: object | null = null;
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: mockSession, loading: false }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));

const preview = (over: object = {}) => ({
  event_id: 'e1', title: 'Sunday dinner', date: '2026-12-20T19:00:00', host_name: 'Hannah Host', cover_image: null, theme: 'sunset',
  requires_approval: false, link_status: 'open', poster_line: null, stickers: null, venue_name: 'The Corner Pub', kind: 'fixed',
  going_count: 0, maybe_count: 0, deposit_mode: 'none', deposit_cents: 0, cutoff_hours: 24, ...over,
});
let previewResult: { data?: object[] | null; error?: object | null };
let acceptResult: { data?: string | null; error?: { code?: string; message: string } | null };
let myRsvp: string | null;

beforeEach(() => {
  [mockRpc, mockFrom, mockPush, mockReplace].forEach((m) => m.mockReset());
  mockSession = null; myRsvp = 'invited';
  previewResult = { data: [preview()] };
  acceptResult = { data: 'e1' };
  mockRpc.mockImplementation(async (fn: string) => (fn === 'get_invite_preview' ? previewResult : acceptResult));
  mockFrom.mockImplementation(() => ({ select: () => query({ data: myRsvp ? { status: myRsvp } : null }) }));
});

const signedIn = () => { mockSession = { user: { id: 'u-me' } }; };

describe('a signed-out visitor', () => {
  test('sees who invited them, the poster, and that the address shows once they are in', async () => {
    previewResult = { data: [preview({ going_count: 4, maybe_count: 2 })] };
    render(<InviteScreen />);
    expect(await screen.findByText(/Hannah Host/)).toBeTruthy();
    expect(screen.getByText(/invited you/)).toBeTruthy();
    expect(screen.getByText(/4 going/)).toBeTruthy();
    expect(screen.getByText("The address shows once you're in.")).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith('get_invite_preview', { p_code: 'abc123' });
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
  });

  test('no going line when nobody has answered yet', async () => {
    render(<InviteScreen />);
    await screen.findByText(/invited you/);
    expect(screen.queryByText(/going/)).toBeNull();
  });

  test('Continue with email opens the code sign-in with an RSVP prompt', async () => {
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText('Continue with email to RSVP'));
    expect(screen.getByText('[code sign-in: Email me a code to RSVP]')).toBeTruthy();
  });

  test('a link that needs approval says so and asks to join instead', async () => {
    previewResult = { data: [preview({ requires_approval: true })] };
    render(<InviteScreen />);
    expect(await screen.findByText('Hannah approves new guests. The address shows once you\'re in.')).toBeTruthy();
    fireEvent.press(screen.getByText('Continue with email to ask to join'));
    expect(screen.getByText('[code sign-in: Email me a code to ask to join]')).toBeTruthy();
  });

  test('a pledge event explains the pledge before sign-up', async () => {
    previewResult = { data: [preview({ deposit_mode: 'pledge', deposit_cents: 1000 })] };
    render(<InviteScreen />);
    expect(await screen.findByText(/Saying I'm in is a \$10 pledge/)).toBeTruthy();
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

  test('a signed-in person on a stopped link has no sign-in button, and Go home goes home', async () => {
    signedIn();
    previewResult = { data: [preview({ link_status: 'full' })] };
    acceptResult = { data: null, error: { code: '42501', message: 'x' } };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText('Go home'));
    expect(screen.queryByText("I'm already on it: sign in")).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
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
    acceptResult = { data: null, error: { message: 'Failed to fetch' } };
    render(<InviteScreen />);
    expect(await screen.findByText("Couldn't open the invite")).toBeTruthy();
  });
});

describe('a signed-in person', () => {
  test('is accepted and sent to the event', async () => {
    signedIn();
    render(<InviteScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(mockRpc).toHaveBeenCalledWith('accept_invite', { p_code: 'abc123' });
  });

  test('who asked to join sees the waiting screen, not the event (INV-H5)', async () => {
    signedIn();
    myRsvp = 'requested';
    previewResult = { data: [preview({ requires_approval: true })] };
    render(<InviteScreen />);
    expect(await screen.findByText('Hannah will let you know')).toBeTruthy();
    expect(screen.getByText(/You asked to join Sunday dinner/)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Go home'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
  });

  test('removed or refused: a vague "You can\'t join" with no reason (42501)', async () => {
    signedIn();
    acceptResult = { data: null, error: { code: '42501', message: 'removed' } };
    render(<InviteScreen />);
    expect(await screen.findByText(/You can't join this event/)).toBeTruthy();
    expect(screen.queryByText(/removed/)).toBeNull();
  });

  // Expected to fail until #263 is fixed: raw technical error text must not reach the invite card
  test.failing('a technical refusal does not show its raw text (INV-E7, #263)', async () => {
    signedIn();
    acceptResult = { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.accept_invite' } };
    render(<InviteScreen />);
    expect(await screen.findByText("This invite doesn't work")).toBeTruthy();
    expect(screen.queryByText(/Could not find the function/)).toBeNull();
  });

  test('refused on a link already shown as full gets the full card, not the raw error (INV-E16)', async () => {
    signedIn();
    previewResult = { data: [preview({ link_status: 'full' })] };
    acceptResult = { data: null, error: { code: 'P0001', message: 'event_full' } };
    render(<InviteScreen />);
    expect(await screen.findByText('This event is full')).toBeTruthy();
    expect(screen.queryByText('event_full')).toBeNull();
  });

  test('an accept with no event id and no message says the link is no longer valid', async () => {
    signedIn();
    acceptResult = { data: null, error: null };
    render(<InviteScreen />);
    expect(await screen.findByText('This invite link is no longer valid.')).toBeTruthy();
  });
});
