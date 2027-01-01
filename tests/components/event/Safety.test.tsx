// Report, hide and remove, the screens (#565): CHAT-H22 to H26, CHAT-E47 to E50.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import AlbumTab from '@/components/album/AlbumTab';
import EventChat from '@/components/event/EventChat';
import EventRows from '@/components/event/EventRows';
import GuestSheet from '@/components/event/GuestSheet';
import { useSafety } from '@/hooks/useSafety';
import { Album } from '@/lib/album';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createRef } from 'react';
import { FlatList } from 'react-native';
import { makeGuest, makeMessage } from '@/tests/components/support/fixtures';

jest.mock('@/lib/savePhoto', () => ({ savePhoto: jest.fn() }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
jest.mock('@/components/ui/ImageLightbox', () => ({ __esModule: true, default: () => null }));
jest.mock('@/hooks/useAuth', () => { const user = { id: 'u-me' }; return { useAuth: () => ({ user }) }; });
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: false }) }));
const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } } }));
const mockConfirm = jest.fn();
const mockAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));

// The database, as far as these screens see it
let hidden: { user_id: string; full_name: string; avatar_url: null }[];
let reports: { kind: string; target_id: string }[];
let blocks: { user_id: string; place: string }[];
let refuse: Record<string, { message: string; hint?: string }>;

beforeEach(() => {
  hidden = []; reports = []; blocks = []; refuse = {};
  mockConfirm.mockReset().mockResolvedValue(true);
  mockAlert.mockReset();
  mockRpc.mockReset().mockImplementation(async (fn: string, args: Record<string, any> = {}) => {
    if (refuse[fn]) return { data: null, error: refuse[fn] };
    if (fn === 'get_hidden_people') return { data: [...hidden] };
    if (fn === 'get_my_reports') return { data: [...reports] };
    if (fn === 'get_event_blocks') return { data: [...blocks] };
    if (fn === 'report_item') reports.push({ kind: args.p_kind, target_id: args.p_target });
    if (fn === 'hide_person') hidden.push({ user_id: args.p_user, full_name: 'Gary Guest', avatar_url: null });
    if (fn === 'unhide_person') hidden = hidden.filter((h) => h.user_id !== args.p_user);
    if (fn === 'set_event_block') {
      blocks = blocks.filter((b) => !(b.user_id === args.p_user && b.place === args.p_place));
      if (args.p_blocked) blocks.push({ user_id: args.p_user, place: args.p_place });
    }
    return { data: null, error: null };
  });
});

const theirs = makeMessage({ id: 'm1', content: 'Who is bringing ice?' });
const mine = makeMessage({ id: 'm2', user_id: 'u-me', content: 'I can', profile: null });
const who = theirs.profile!.full_name!;
const chatProps = {
  header: null, canChat: true, myId: 'u-me', nameOf: () => null, listRef: createRef<FlatList>(), pollVersions: {}, focusTick: 0,
  receiptTick: 0, draft: '', onDraftChange: jest.fn(), onSend: jest.fn(), sending: false, onPickImage: jest.fn(),
  sendingImage: false, suggestions: [], onUseCommand: jest.fn(),
};

function Chat({ isHost = false, hostId = 'u-host' }: { isHost?: boolean; hostId?: string }) {
  const safety = useSafety('e1', { isHost, hostId, hostName: 'Hana' });
  return <EventChat {...chatProps} isHost={isHost} safety={safety} messages={[theirs, mine]} />;
}
const openMenu = async () => fireEvent.press(await screen.findByLabelText(`More for ${who}’s message`));
const button = (label: string) => screen.getByRole('button', { name: label });

describe('reporting', () => {
  test("••• is on other people's messages only, and a guest sees no host tools", async () => {
    render(<Chat />);
    await openMenu();
    expect(screen.getAllByLabelText(/^More for/)).toHaveLength(1);
    expect(screen.getByLabelText('Report message')).toBeTruthy();
    expect(screen.queryByLabelText(/Remove/)).toBeNull();
  });

  test('pick a type, add a note, send; the message is covered, and Show and Hide work', async () => {
    render(<Chat />);
    await openMenu();
    fireEvent.press(screen.getByLabelText('Report message'));
    expect(screen.getByText("The wya team reviews it within 24 hours. The host won't know it was you.")).toBeTruthy();
    fireEvent.press(button('Send report'));
    expect(mockRpc).not.toHaveBeenCalledWith('report_item', expect.anything());
    fireEvent.press(screen.getByLabelText('Harassment'));
    fireEvent.changeText(screen.getByLabelText('Add a note (optional)'), 'rude');
    await act(async () => { fireEvent.press(button('Send report')); });
    expect(mockRpc).toHaveBeenCalledWith('report_item', { p_kind: 'message', p_target: 'm1', p_event: 'e1', p_type: 'harassment', p_note: 'rude' });
    expect(screen.getByText(/It’s hidden for you now/)).toBeTruthy();
    expect(screen.getByText('You reported a message')).toBeTruthy();
    fireEvent.press(screen.getByText('Done'));

    fireEvent.press(screen.getByLabelText('Show: You reported a message'));
    expect(screen.getByText('Who is bringing ice?')).toBeTruthy();
    // Reporting again: the menu says so instead
    await openMenu();
    expect(screen.getByText('You’ve reported this')).toBeTruthy();
    expect(screen.queryByLabelText('Report message')).toBeNull();
    fireEvent.press(screen.getByLabelText('Hide: You reported this'));
    expect(screen.getByText('You reported a message')).toBeTruthy();
  });

  test.each([
    [{ message: 'TypeError: Failed to fetch' }, 'You’re offline. Your report hasn’t been sent.'],
    [{ message: "You're doing that a lot. Try again a bit later.", hint: 'rate_limited' }, "You're doing that a lot. Try again a bit later."],
  ])('a report that fails keeps what was picked and offers Try again', async (error, words) => {
    refuse.report_item = error;
    render(<Chat />);
    await openMenu();
    fireEvent.press(screen.getByLabelText('Report message'));
    fireEvent.press(screen.getByLabelText('Nudity'));
    fireEvent.changeText(screen.getByLabelText('Add a note (optional)'), 'why');
    await act(async () => { fireEvent.press(button('Send report')); });
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.getByLabelText('Nudity').props.accessibilityState.checked).toBe(true);
    expect(screen.getByLabelText('Add a note (optional)').props.value).toBe('why');
    expect(button('Try again')).toBeTruthy();
    expect(screen.queryByText('You reported a message')).toBeNull();
  });

  test('reporting the host says the host will not see it', async () => {
    render(<Chat hostId={theirs.user_id!} />);
    await openMenu();
    fireEvent.press(screen.getByLabelText('Report message'));
    expect(screen.getByText("Only the wya team sees this. Hana hosts this event and won't see it.")).toBeTruthy();
  });
});

describe('hiding', () => {
  test('asks first, covers their messages, and Show opens one', async () => {
    mockConfirm.mockResolvedValueOnce(false);
    render(<Chat />);
    await openMenu();
    await act(async () => { fireEvent.press(screen.getByLabelText(/^Hide /)); });
    expect(mockRpc).not.toHaveBeenCalledWith('hide_person', expect.anything());
    await act(async () => { fireEvent.press(screen.getByLabelText(/^Hide /)); });
    expect(mockConfirm).toHaveBeenLastCalledWith(`Hide ${who}?`, expect.stringContaining('in any event'), 'Hide');
    expect(screen.getByText(`A message from ${who} is hidden`)).toBeTruthy();
    fireEvent.press(screen.getByLabelText(`Show: A message from ${who} is hidden`));
    expect(screen.getByText('Who is bringing ice?')).toBeTruthy();
  });

  test('offline says nothing changed', async () => {
    refuse.hide_person = { message: 'Failed to fetch' };
    render(<Chat />);
    await openMenu();
    await act(async () => { fireEvent.press(screen.getByLabelText(/^Hide /)); });
    expect(mockAlert).toHaveBeenCalledWith(`Couldn't hide ${who}`, 'You’re offline. Nothing changed. Try again when you’re back.');
  });
});

describe('when the lists cannot load', () => {
  const gary = [{ user_id: 'u-gary', full_name: 'Gary Guest', avatar_url: null }];

  test.each(['get_hidden_people', 'get_my_reports'])('a first load that fails (%s) shows no messages, and Try again covers them', async (fn) => {
    hidden = gary;
    refuse[fn] = { message: 'TypeError: Failed to fetch' };
    render(<Chat />);
    expect(await screen.findByText("Couldn't load this chat")).toBeTruthy();
    expect(screen.queryByText('Who is bringing ice?')).toBeNull();
    expect(screen.queryByLabelText('Message')).toBeNull();
    delete refuse[fn];
    await act(async () => { fireEvent.press(screen.getByText('Try again')); });
    expect(screen.getByText('A message from Gary Guest is hidden')).toBeTruthy();
    expect(screen.queryByText('Who is bringing ice?')).toBeNull();
  });

  test('nothing of theirs shows while the lists are still on their way', () => {
    mockRpc.mockReturnValue(new Promise(() => {}));
    render(<Chat />);
    expect(screen.queryByText('Who is bringing ice?')).toBeNull();
    expect(screen.queryByText('No messages yet. Say hi 👋')).toBeNull();
  });

  test('a later failure keeps the cover', async () => {
    hidden = gary;
    render(<Chat />);
    expect(await screen.findByText('A message from Gary Guest is hidden')).toBeTruthy();
    refuse.get_hidden_people = { message: 'Failed to fetch' };
    // Reporting makes every copy read again
    await openMenuAfterShow();
    await act(async () => { fireEvent.press(screen.getByLabelText('Report message')); });
    fireEvent.press(screen.getByLabelText('Spam'));
    await act(async () => { fireEvent.press(button('Send report')); });
    expect(screen.getByText('You reported a message')).toBeTruthy();
    expect(screen.queryByText("Couldn't load this chat")).toBeNull();
    expect(screen.queryByText('Who is bringing ice?')).toBeNull();
    // Still hidden too, not only reported
    fireEvent.press(screen.getByText('Done'));
    fireEvent.press(screen.getByLabelText('Show: You reported a message'));
    await openMenu();
    expect(screen.getByLabelText(/^Stop hiding/)).toBeTruthy();
  });

  async function openMenuAfterShow() {
    fireEvent.press(screen.getByLabelText('Show: A message from Gary Guest is hidden'));
    await openMenu();
  }

  test('a failed block read locks nobody out', async () => {
    refuse.get_event_blocks = { message: 'Failed to fetch' };
    render(<Chat />);
    expect(await screen.findByText('Who is bringing ice?')).toBeTruthy();
    expect(screen.getByLabelText('Message')).toBeTruthy();
  });

  test('the album shows its own error with Try again', async () => {
    refuse.get_my_reports = { message: 'Failed to fetch' };
    render(<Photos />);
    expect(await screen.findByText("Couldn't load the photos")).toBeTruthy();
    expect(screen.queryByTestId('photo-grid')).toBeNull();
    delete refuse.get_my_reports;
    await act(async () => { fireEvent.press(screen.getByText('Try again')); });
    expect(screen.getByTestId('photo-grid')).toBeTruthy();
  });

  test('the event page leaves the latest message out until then', async () => {
    mockRpc.mockResolvedValue({ data: [{ event_id: 'e1', last_message: 'Rude words', last_sender_id: 'u-gary', last_sender_name: 'Gary' }] });
    render(<EventRows eventId="e1" canChat onBills={false} seesPhotos={false} version="1" onOpen={jest.fn()} ready={false} />);
    await act(async () => {});
    expect(screen.queryByText('Gary: Rude words')).toBeNull();
  });
});

describe('the host', () => {
  test('removes someone from chat after asking, and lets them back without asking', async () => {
    render(<Chat isHost />);
    await openMenu();
    await act(async () => { fireEvent.press(screen.getByLabelText(new RegExp(`^Remove ${who} from chat`))); });
    expect(mockConfirm).toHaveBeenCalledWith(`Remove ${who} from chat?`, expect.stringContaining('What they already sent stays'), 'Remove', true);
    expect(mockRpc).toHaveBeenCalledWith('set_event_block', { p_event: 'e1', p_user: theirs.user_id, p_place: 'chat', p_blocked: true });
    mockConfirm.mockClear();
    await openMenu();
    await act(async () => { fireEvent.press(screen.getByLabelText(`Let ${who} back into chat`)); });
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(blocks).toEqual([]);
  });

  function Guests({ isHost }: { isHost: boolean }) {
    const safety = useSafety('e1', { isHost, hostId: 'u-host', hostName: 'Hana' });
    const host = makeGuest('u-host', 'Hana Host', 'yes');
    return <GuestSheet eventId="e1" visible onClose={jest.fn()} guests={[makeGuest('u-gus', 'Gus Green', 'yes')]} isHost={isHost} subtitle="1 going" onChanged={jest.fn()} safety={safety} host={host} />;
  }

  test("the list says who is removed, and a person's ••• has both places and Remove from event", async () => {
    blocks = [{ user_id: 'u-gus', place: 'photos' }];
    render(<Guests isHost />);
    expect(await screen.findByText('Removed from photos')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('More for Gus Green'));
    expect(screen.getByLabelText('Report Gus Green')).toBeTruthy();
    expect(screen.getByLabelText('Remove from chat. For everyone')).toBeTruthy();
    expect(screen.getByLabelText('Let Gus Green back into photos')).toBeTruthy();
    expect(screen.getByLabelText(/^Remove from event/)).toBeTruthy();
  });

  test('a guest reports a person, is offered to hide them, and sees no host tools', async () => {
    render(<Guests isHost={false} />);
    fireEvent.press(screen.getByLabelText('More for Gus Green'));
    expect(screen.getByLabelText('More for Hana Host')).toBeTruthy();
    expect(screen.queryByLabelText(/Remove|Let /)).toBeNull();
    fireEvent.press(screen.getByLabelText('Report Gus Green'));
    fireEvent.press(screen.getByLabelText('Spam'));
    await act(async () => { fireEvent.press(button('Send report')); });
    await act(async () => { fireEvent.press(screen.getByText('Hide Gus Green for me')); });
    expect(mockRpc).toHaveBeenCalledWith('hide_person', { p_user: 'u-gus' });
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(await screen.findByText('Hidden')).toBeTruthy();
  });
});

const photo = (id: string, user_id: string, uploader_name: string) =>
  ({ id, user_id, uploader_name, uploader_avatar: null, path: `${id}.jpg`, thumb_path: `${id}-t.jpg`, width: 1, height: 1, created_at: '2026-12-01T10:00:00Z' });
const album = {
  can_add: false, is_host: false, my_count: 0, per_person: 20, per_event: 300, opens_at: '2026-01-01T00:00:00Z', closes_at: '2028-01-01T00:00:00Z',
  photos: [photo('p1', 'u-gus', 'Gus'), photo('p2', 'u-me', 'Me')],
} as unknown as Album;

function Photos({ isHost = false }: { isHost?: boolean }) {
  const safety = useSafety('e1', { isHost, hostName: 'Hana' });
  return <AlbumTab eventId="e1" album={album} urls={{}} reload={jest.fn()} safety={safety} />;
}

describe('the album', () => {
  test('a hidden person’s tile says why and opens with Show', async () => {
    hidden = [{ user_id: 'u-gus', full_name: 'Gus', avatar_url: null }];
    render(<Photos />);
    // The grid draws once it knows its width
    fireEvent(await screen.findByTestId('photo-grid'), 'layout', { nativeEvent: { layout: { width: 300 } } });
    fireEvent.press(screen.getByLabelText('Hidden photo. From Gus. Show'));
    expect(screen.getByLabelText('Photo from Gus')).toBeTruthy();
  });

  test.each([false, true])("the viewer's ••• on someone else's photo (host: %s)", async (isHost) => {
    render(<Photos isHost={isHost} />);
    fireEvent(await screen.findByTestId('photo-grid'), 'layout', { nativeEvent: { layout: { width: 300 } } });
    fireEvent.press(screen.getByLabelText('Photo from Gus'));
    fireEvent.press(screen.getByLabelText('More'));
    expect(screen.getByLabelText('Report photo')).toBeTruthy();
    expect(screen.getByLabelText('Hide Gus')).toBeTruthy();
    expect(!!screen.queryByLabelText('Remove Gus from photos')).toBe(isHost);
  });
});

describe('removed by the host', () => {
  test('chat and photos say what is off and who did it, with nothing to type in', async () => {
    blocks = [{ user_id: 'u-me', place: 'chat' }, { user_id: 'u-me', place: 'photos' }];
    render(<Chat />);
    expect(await screen.findByText('Chat is off for you')).toBeTruthy();
    expect(screen.getByText('Hana turned off chat for you on this event. You still have the rest of it. Ask Hana if that seems wrong.')).toBeTruthy();
    expect(screen.queryByLabelText('Message')).toBeNull();
    render(<Photos />);
    expect(await screen.findByText('Photos are off for you')).toBeTruthy();
  });

  test('the event page rows say "Off for you"', async () => {
    mockRpc.mockResolvedValue({ data: null });
    render(<EventRows eventId="e1" canChat onBills={false} seesPhotos version="1" onOpen={jest.fn()} off={{ chat: true, photos: true }} />);
    await waitFor(() => expect(screen.getAllByText('Off for you')).toHaveLength(2));
  });
});
