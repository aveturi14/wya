// Answer first (J2 #316, G1 to G4): the answer chosen on the invite survives the email, the code and the
// session that follows, and is what gets saved. Covers INV-H2 (signed-out route), INV-H4, INV-H5 and the access rules.
// Can't go without an account (J3 #317, G5 and G6): no email, no code, decline_invite only (INV-H13).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import InviteScreen from '@/app/invite/[code]';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { query } from '@/tests/components/support/query';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
jest.mock('@/components/ui/Sheet', () => {
  const { Pressable } = require('react-native');
  const MockSheet = require('@/tests/components/support/sheet').default;
  return function InviteTestSheet(props: { visible: boolean; onClose: () => void }) {
    if (!props.visible) return null;
    return (
      <>
        <MockSheet {...props} />
        <Pressable accessibilityLabel="Close" onPress={props.onClose} />
      </>
    );
  };
});
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn() }));
const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockInvoke = jest.fn();
const mockVerify = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    from: (...a: unknown[]) => mockFrom(...a),
    functions: { invoke: (...a: unknown[]) => mockInvoke(...a) },
    auth: { verifyOtp: (...a: unknown[]) => mockVerify(...a) },
  },
}));
const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: mockReplace }), useLocalSearchParams: () => ({ code: 'abc123' }) }));
let mockSession: object | null = null;
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: mockSession, loading: false }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));

const preview = (over: object = {}) => ({
  event_id: 'e1', title: 'Sunday dinner', date: '2026-12-20T19:00:00', host_name: 'Hannah Host', cover_image: null, theme: 'sunset',
  requires_approval: false, link_status: 'open', poster_line: null, stickers: null, venue_name: 'The Corner Pub', kind: 'fixed',
  invite_note: null, going_count: 0, maybe_count: 0, deposit_mode: 'none', deposit_cents: 0, cutoff_hours: 24, ...over,
});
let previewRow: object;
let hostId: string | null;
let rsvpAfterAccept: string | null; // what accept_invite leaves: 'invited', or 'requested' on an approval link
let writes: { table: string; values: Record<string, unknown>; filters: unknown[][] }[];
let saveResult: { error: { hint?: string; message: string } | null };
let declineResult: { data: null; error: { hint?: string; message: string; code?: string } | null };

beforeEach(() => {
  [mockRpc, mockFrom, mockInvoke, mockVerify, mockReplace, mockPush].forEach((m) => m.mockReset());
  mockSession = null; previewRow = preview(); rsvpAfterAccept = null; hostId = null; writes = []; saveResult = { error: null }; declineResult = { data: null, error: null };
  mockRpc.mockImplementation(async (fn: string) => {
    if (fn === 'get_invite_preview_v3') return { data: [previewRow] };
    if (fn === 'decline_invite') return declineResult;
    rsvpAfterAccept = previewRow && (previewRow as { requires_approval?: boolean }).requires_approval ? 'requested' : 'invited';
    return { data: 'e1' };
  });
  mockFrom.mockImplementation((table: string) => ({
    select: () => query({ data: table === 'events' ? { host_id: hostId } : rsvpAfterAccept ? { status: rsvpAfterAccept } : null }),
    update: (values: Record<string, unknown>) => { const filters: unknown[][] = []; writes.push({ table, values, filters }); return query(saveResult, filters); },
  }));
  mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
  mockVerify.mockResolvedValue({ error: null });
});

/** Picks an answer, saves it with a name and email, and enters the code; the session appears after the code is accepted. */
async function answerAndVerify(button: string) {
  const view = render(<InviteScreen />);
  fireEvent.press(await screen.findByText(button));
  fireEvent.changeText(screen.getByPlaceholderText('Alex Rivera'), 'Alex Rivera');
  fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'alex@example.com');
  fireEvent.press(screen.getByText('Email me a code'));
  const box = await screen.findByLabelText('8-digit code');
  // Nothing is joined and nothing is saved while the code is still to come
  expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
  expect(writes).toEqual([]);
  mockVerify.mockImplementationOnce(async () => { mockSession = { user: { id: 'u-alex' } }; return { error: null }; });
  fireEvent.changeText(box, '48213907');
  await waitFor(() => expect(mockVerify).toHaveBeenCalledWith({ email: 'alex@example.com', token: '48213907', type: 'email' }));
  await act(async () => { view.rerender(<InviteScreen />); }); // the auth listener's session reaches the screen
  return view;
}

describe('a signed-out visitor who answers first', () => {
  test("I'm in survives the code: accept_invite, then the answer is saved on their own RSVP, and the event opens with the celebration", async () => {
    await answerAndVerify("I'm in");
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(mockRpc).toHaveBeenCalledWith('accept_invite', { p_code: 'abc123' });
    expect(writes).toHaveLength(1);
    expect(writes[0].table).toBe('rsvps');
    expect(writes[0].values).toEqual({ status: 'yes' });
    expect(writes[0].filters).toEqual(expect.arrayContaining([['eq', 'event_id', 'e1'], ['eq', 'user_id', 'u-alex']]));
  });

  test("Maybe survives the code too, and opens the event with no celebration", async () => {
    await answerAndVerify('Maybe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(writes.map((w) => w.values)).toEqual([{ status: 'maybe' }]);
  });

  test('changing their mind before the code: the last answer chosen is the one saved', async () => {
    const view = render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    fireEvent.press(screen.getByText('Maybe'));
    expect(screen.getByText(/You're a maybe for Sunday dinner/)).toBeTruthy();
    fireEvent.changeText(screen.getByPlaceholderText('Alex Rivera'), 'Alex');
    fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'alex@example.com');
    fireEvent.press(screen.getByText('Email me a code'));
    const box = await screen.findByLabelText('8-digit code');
    mockVerify.mockImplementationOnce(async () => { mockSession = { user: { id: 'u-alex' } }; return { error: null }; });
    fireEvent.changeText(box, '48213907');
    await waitFor(() => expect(mockVerify).toHaveBeenCalled());
    await act(async () => { view.rerender(<InviteScreen />); });
    await waitFor(() => expect(writes.map((w) => w.values)).toEqual([{ status: 'maybe' }]));
  });

  test('closing the save sheet discards the answer before signing in separately', async () => {
    const view = render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    fireEvent.changeText(screen.getByPlaceholderText('Alex Rivera'), 'Alex');
    fireEvent.press(screen.getByLabelText('Close'));
    fireEvent.press(screen.getByText('Maybe'));
    expect(screen.getByPlaceholderText('Alex Rivera')).toHaveProp('value', '');
    fireEvent.press(screen.getByLabelText('Close'));

    mockSession = { user: { id: 'u-alex' } };
    await act(async () => { view.rerender(<InviteScreen />); });
    expect(await screen.findByText("I'm in")).toBeTruthy();
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
    expect(writes).toEqual([]);
  });

  test('a wrong code leaves them on the invite with the answer kept, and nothing joined', async () => {
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("I'm in"));
    fireEvent.changeText(screen.getByPlaceholderText('Alex Rivera'), 'Alex');
    fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'alex@example.com');
    fireEvent.press(screen.getByText('Email me a code'));
    mockVerify.mockResolvedValueOnce({ error: { message: 'invalid', status: 403 } });
    fireEvent.changeText(await screen.findByLabelText('8-digit code'), '00000000');
    expect(await screen.findByText(/That code is wrong or has expired/)).toBeTruthy();
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
    expect(writes).toEqual([]);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('on a link that needs approval, the chosen answer is not saved: they wait for the host (INV-H4, INV-H5)', async () => {
    previewRow = preview({ requires_approval: true });
    await answerAndVerify("I'm in");
    expect(await screen.findByText('Hannah will let you know')).toBeTruthy();
    expect(writes).toEqual([]);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('a full event: the answer is refused, they are told, and still land on the event to say Maybe', async () => {
    saveResult = { error: { hint: 'event_full', message: 'full' } };
    await answerAndVerify("I'm in");
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(require('@/lib/alert').showAlert).toHaveBeenCalledWith('This event is full', expect.stringContaining('Maybe'));
  });

  test('the host goes to their event without writing an RSVP', async () => {
    hostId = 'u-alex';
    await answerAndVerify("I'm in");
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
    expect(writes).toEqual([]);
  });

  test('they were already on the event: the new answer replaces the old one, since they just chose it', async () => {
    rsvpAfterAccept = 'no';
    await answerAndVerify("I'm in");
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/e1'));
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
    expect(writes.map((w) => w.values)).toEqual([{ status: 'yes' }]);
  });
});

describe("Can't go without an account (J3, G5 and G6)", () => {
  test.each([[false], [true]])('opens "Let Hannah know?", asks for no email, and sends the name and note (approval link: %s)', async (approval) => {
    previewRow = preview({ requires_approval: approval });
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("Can't go"));
    expect(screen.getByText(/No account needed/)).toBeTruthy();
    expect(screen.queryByPlaceholderText('you@example.com')).toBeNull();
    fireEvent.changeText(screen.getByPlaceholderText('So Hannah knows who'), '  Pat ');
    fireEvent.changeText(screen.getByPlaceholderText('Have fun! Next time.'), 'Next time!');
    fireEvent.press(screen.getByText('Send'));
    expect(await screen.findByText("Hannah knows you can't make it")).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith('decline_invite', { p_code: 'abc123', p_name: 'Pat', p_note: 'Next time!' });
    // Nothing joined, nothing saved, no request filed, and the answer buttons are gone
    expect(mockRpc).not.toHaveBeenCalledWith('accept_invite', expect.anything());
    expect(writes).toEqual([]);
    expect(screen.queryByText('Maybe')).toBeNull();
  });

  test('one tap on Send is enough: no name or note is sent as nothing', async () => {
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("Can't go"));
    expect(screen.getByText(/Hannah sees "Someone can't make it"/)).toBeTruthy();
    fireEvent.press(screen.getByText('Send'));
    await screen.findByText("Hannah knows you can't make it");
    expect(mockRpc).toHaveBeenCalledWith('decline_invite', { p_code: 'abc123', p_name: undefined, p_note: undefined });
  });

  test('a refusal (too many answers on this link) is shown in the sheet, and nothing is confirmed', async () => {
    declineResult = { data: null, error: { code: 'P0001', hint: 'decline_cap', message: 'This invite has had all the answers it can take. Let the host know another way.' } };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("Can't go"));
    fireEvent.press(screen.getByText('Send'));
    expect(await screen.findByText(/had all the answers it can take/)).toBeTruthy();
    expect(screen.queryByText("Hannah knows you can't make it")).toBeNull();
  });

  test("I'm in after all goes back to saving an answer with an emailed code", async () => {
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("Can't go"));
    fireEvent.press(screen.getByText('Send'));
    fireEvent.press(await screen.findByText("I'm in after all"));
    expect(await screen.findByText(/You're in for Sunday dinner/)).toBeTruthy();
    expect(screen.getByPlaceholderText('you@example.com')).toBeTruthy();
  });

  test('Make your own event signs them up, then opens Create', async () => {
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("Can't go"));
    fireEvent.press(screen.getByText('Send'));
    fireEvent.press(await screen.findByText('Make your own event'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(auth)/register', params: { returnTo: '/(tabs)/create' } });
  });

  test('signed in on an open link, Can\'t go joins and saves a no like the other answers', async () => {
    mockSession = { user: { id: 'u-alex' } };
    render(<InviteScreen />);
    fireEvent.press(await screen.findByText("Can't go"));
    await waitFor(() => expect(writes.map((w) => w.values)).toEqual([{ status: 'no' }]));
    expect(mockRpc).not.toHaveBeenCalledWith('decline_invite', expect.anything());
  });
});
