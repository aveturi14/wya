// It's live (H3, P3): where Create ends. The event under its plain header with an "it's live!" sticker, and sending as the one job left.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
// J6 H3, H4 entry, P3, M14 fallback; INV-E22/E23 (hand-offs).
import ItsLive, { revealSpec } from '@/components/create/ItsLive';
import { Motion } from '@/constants/motion';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

const mockPop = jest.fn();
jest.mock('@/components/invite/PopSticker', () => {
  const Real = jest.requireActual('@/components/invite/PopSticker').default;
  return { __esModule: true, default: (props: object) => { mockPop(props); return <Real {...props} />; } };
});
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
jest.mock('@/hooks/useTabBarSpace', () => ({ TOP_BAR_SPACE: 92, useTabBarSpace: () => 0 }));
let mockWide = false;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide }) }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u-hana' } }) }));
const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    from: (table: string) => ({
      select: () => (table === 'profiles'
        ? { eq: () => ({ maybeSingle: async () => ({ data: { full_name: 'Hana Host' } }) }) }
        : table === 'circles' ? { order: async () => ({ data: [] }) } : Promise.resolve({ data: [] })),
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
  { user_id: 'a', full_name: 'Gus Guest', avatar_url: null, events_together: 2 },
  { user_id: 'b', full_name: 'Mia Match', avatar_url: null, events_together: 1 },
];
let results: Record<string, { data?: unknown; error?: { message: string } | null }>;

const setup = async (over: Partial<React.ComponentProps<typeof ItsLive>> = {}) => {
  results = { get_invite_code: { data: 'abc123' }, get_recent_people: { data: people } };
  mockRpc.mockImplementation(async (fn: string) => results[fn] ?? { data: null, error: null });
  const onDone = jest.fn();
  render(<ItsLive eventId="e1" title="Friday dinner at Lucio's" accent="Bring your appetite" date="2026-12-19T19:30:00" place="Lucio's" onDone={onDone} {...over} />);
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_invite_code', { p_event_id: 'e1' }));
  return onDone;
};

beforeEach(() => {
  mockRpc.mockReset(); mockShowAlert.mockReset(); mockCopy.mockReset(); mockOpenURL.mockReset(); mockWide = false;
  process.env.EXPO_PUBLIC_WEB_URL = 'https://wya.example';
});

test('the event itself, celebrating: its words, the sticker and the one job left (H3)', async () => {
  await setup();
  expect(screen.getByText("Friday dinner at Lucio's")).toBeTruthy();
  expect(screen.getByText('Bring your appetite')).toBeTruthy();
  expect(screen.getByText("it's live!")).toBeTruthy();
  expect(screen.getByText('Sat 19 Dec · 7:30 PM · Lucio\'s')).toBeTruthy();
  expect(screen.getByText(/Send it to/)).toBeTruthy();
  for (const tile of ['WhatsApp', 'Text', 'Copy link']) expect(screen.getByLabelText(tile)).toBeTruthy();
  // The plain header the event page and invite use: no colour card, and nothing in place of a photo
  expect(screen.queryByTestId('poster-field')).toBeNull();
  expect(screen.queryByTestId('event-photo')).toBeNull();
});

test('a "find a time" event says the time is still to be decided', async () => {
  await setup({ open: true, place: null });
  expect(screen.getByText('Time to be decided')).toBeTruthy();
});

test('a cover photo sits framed on the plain page, with the same sticker (P3)', async () => {
  await setup({ imageUrl: 'https://img.example/cover.jpg' });
  expect(screen.getByTestId('event-photo')).toBeTruthy();
  expect(screen.queryByTestId('poster-field')).toBeNull();
  expect(screen.getByText("it's live!")).toBeTruthy();
});

test.each([[true, 'row'], [false, undefined]])('on a laptop the share card sits beside the event, on a phone under it (wide %s)', async (wide, direction) => {
  mockWide = wide;
  await setup();
  expect(StyleSheet.flatten(screen.getByTestId('live-columns').props.style).flexDirection).toBe(direction);
  expect(screen.getByText("it's live!")).toBeTruthy();
  expect(screen.getByLabelText('WhatsApp')).toBeTruthy();
});

describe('sending it', () => {
  test('WhatsApp opens with the host, the event and the invite link (INV-E22)', async () => {
    await setup();
    await waitFor(() => expect(screen.getByLabelText('WhatsApp')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('WhatsApp'));
    await waitFor(() => expect(mockOpenURL).toHaveBeenCalled());
    const opened = decodeURIComponent(mockOpenURL.mock.calls[0][0] as string);
    expect(opened).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(opened).toContain("Hana invited you to Friday dinner at Lucio's: https://wya.example/invite/abc123");
  });

  test('Text opens the messages app with the same message', async () => {
    await setup();
    fireEvent.press(screen.getByLabelText('Text'));
    await waitFor(() => expect(mockOpenURL).toHaveBeenCalled());
    expect(mockOpenURL.mock.calls[0][0]).toMatch(/^sms:/);
    expect(decodeURIComponent(mockOpenURL.mock.calls[0][0] as string)).toContain('https://wya.example/invite/abc123');
  });

  test('Copy link copies the message and the tile says Copied', async () => {
    await setup();
    fireEvent.press(screen.getByLabelText('Copy link'));
    await waitFor(() => expect(mockCopy).toHaveBeenCalledWith(expect.stringContaining('https://wya.example/invite/abc123')));
    expect(await screen.findByLabelText('Copied')).toBeTruthy();
  });

  test('WhatsApp that will not open says so (INV-E23)', async () => {
    await setup();
    mockOpenURL.mockRejectedValue(new Error('no app'));
    fireEvent.press(screen.getByLabelText('WhatsApp'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not open it', 'Is WhatsApp installed?'));
  });

  test('a device with no messages app says so (INV-E23)', async () => {
    await setup();
    mockOpenURL.mockRejectedValue(new Error('no app'));
    fireEvent.press(screen.getByLabelText('Text'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Could not open it', 'This device has no messages app.'));
  });

  test('a clipboard that refuses says so, with a friendly message', async () => {
    await setup();
    mockCopy.mockRejectedValue({ message: 'TypeError: Failed to fetch' });
    fireEvent.press(screen.getByLabelText('Copy link'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][0]).toBe('Could not copy it');
    expect(mockShowAlert.mock.calls[0][1]).not.toMatch(/TypeError|Failed to fetch/);
  });

  test('an invite link that did not load can be tried again, and nothing is sent until it has', async () => {
    results = { get_invite_code: { error: { message: 'boom' } }, get_recent_people: { data: [] } };
    mockRpc.mockImplementation(async (fn: string) => results[fn] ?? { data: null, error: null });
    render(<ItsLive eventId="e1" title="Pub night" date="2026-12-19T19:30:00" onDone={jest.fn()} />);
    expect(await screen.findByText("The invite link didn't load.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText('WhatsApp'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('One moment', expect.stringContaining('Tap Try again')));
    expect(mockOpenURL).not.toHaveBeenCalled();
    results.get_invite_code = { data: 'zzz999' };
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(screen.queryByText("The invite link didn't load.")).toBeNull());
    fireEvent.press(screen.getByLabelText('Copy link'));
    await waitFor(() => expect(mockCopy).toHaveBeenCalledWith(expect.stringContaining('invite/zzz999')));
  });
});

describe('M7 the sticker', () => {
  test('pops in on the M3 spring, once the field is in, and keeps its idle wobble', async () => {
    const spring = jest.spyOn(require('react-native-reanimated'), 'withSpring');
    await setup();
    expect(spring).toHaveBeenCalledWith(1, { damping: 12, stiffness: 260 });
    expect(mockPop).toHaveBeenLastCalledWith(expect.objectContaining({ label: "it's live!", delay: Motion.base, wobble: true }));
    spring.mockRestore();
  });
});

describe('M14 reveal', () => {
  test('the field fades over base; the sticker and tiles follow and rise 8pt', () => {
    expect(revealSpec(false)).toEqual({ field: Motion.base, body: Motion.base, bodyDelay: Motion.base, rise: 8 });
  });
  test('with Reduce Motion it is one fast crossfade: no scale, no rise, no delay', () => {
    expect(revealSpec(true)).toEqual({ field: Motion.fast, body: Motion.fast, bodyDelay: 0, rise: 0 });
  });
  test('the field and the body are drawn, so nothing waits on the animation to be reachable', async () => {
    await setup();
    expect(screen.getByTestId('live-field')).toBeTruthy();
    expect(screen.getByTestId('live-body')).toBeTruthy();
  });
});

describe('past people and leaving', () => {
  test('"Pick from past events" opens the Invite sheet', async () => {
    await setup();
    fireEvent.press(await screen.findByText('Pick from past events'));
    expect(await screen.findByText("People you've been out with")).toBeTruthy();
    expect(await screen.findByText('Gus Guest')).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith('get_recent_people', { p_limit: 60 });
  });

  test('with no past people the row is not shown', async () => {
    results = { get_invite_code: { data: 'abc123' }, get_recent_people: { data: [] } };
    mockRpc.mockImplementation(async (fn: string) => results[fn] ?? { data: null, error: null });
    render(<ItsLive eventId="e1" title="Pub night" date="2026-12-19T19:30:00" onDone={jest.fn()} />);
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_recent_people', { p_limit: 3 }));
    expect(screen.queryByText('Pick from past events')).toBeNull();
  });

  test('Go to the event leaves', async () => {
    const onDone = await setup();
    fireEvent.press(screen.getByText('Go to the event'));
    expect(onDone).toHaveBeenCalled();
  });
});
