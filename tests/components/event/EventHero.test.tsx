// The top of the event page: poster stickers, title line, host record (#266). EVT-H1, EVT-H2, HOME-E7.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import EventHero, { EventTitle, HostRecord, QuietCounts } from '@/components/event/EventHero';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { host, makeEvent, makeRsvp } from './fixtures';

jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));

type Props = React.ComponentProps<typeof EventHero>;
const props = (over: Partial<Props> = {}): Props => ({
  event: makeEvent(), host, isHost: false, rsvp: null, goingCount: 0, posterHeight: 300, onBack: jest.fn(), ...over,
});

beforeEach(() => { mockRpc.mockReset(); mockRpc.mockResolvedValue({ data: [] }); });

describe('buttons', () => {
  test('Back calls onBack', () => {
    const p = props();
    render(<EventHero {...p} />);
    fireEvent.press(screen.getByLabelText('Back'));
    expect(p.onBack).toHaveBeenCalled();
  });
  test('Share invite shows only when the page gives a handler', () => {
    const onShare = jest.fn();
    const { rerender } = render(<EventHero {...props()} />);
    expect(screen.queryByLabelText('Share invite')).toBeNull();
    rerender(<EventHero {...props({ onShare })} />);
    fireEvent.press(screen.getByLabelText('Share invite'));
    expect(onShare).toHaveBeenCalled();
  });
});

describe('poster stickers', () => {
  const sticker = (re: RegExp) => screen.queryAllByText(re)[0] ?? null; // the poster repeats some words in its own text
  test("a Going guest gets \"you're in\"", () => {
    render(<EventHero {...props({ rsvp: makeRsvp({ status: 'yes' }) })} />);
    expect(sticker(/you're in/i)).toBeTruthy();
  });
  test('someone asking to join gets "waiting"', () => {
    render(<EventHero {...props({ rsvp: makeRsvp({ status: 'requested' }) })} />);
    expect(sticker(/waiting/i)).toBeTruthy();
  });
  test('the host sees how many are going', () => {
    render(<EventHero {...props({ isHost: true, goingCount: 8 })} />);
    expect(sticker(/8 going/i)).toBeTruthy();
  });
  test('the host with nobody going has no count sticker', () => {
    render(<EventHero {...props({ isHost: true, goingCount: 0 })} />);
    expect(sticker(/going/i)).toBeNull();
  });
  test('an open event says time TBD (HOME-E7)', () => {
    render(<EventHero {...props({ event: makeEvent({ kind: 'open' }), isHost: true, goingCount: 5 })} />);
    expect(sticker(/time tbd/i)).toBeTruthy();
    expect(sticker(/5 going/i)).toBeNull();
  });
  test('the host\'s own stickers show, at most 3 in all', () => {
    render(<EventHero {...props({ isHost: true, goingCount: 2, event: makeEvent({ stickers: ['bring snacks', 'dress up', 'extra'] }) })} />);
    expect(sticker(/2 going/i)).toBeTruthy();
    expect(sticker(/bring snacks/i)).toBeTruthy();
    expect(sticker(/dress up/i)).toBeTruthy();
    expect(sticker(/extra/i)).toBeNull();
  });
  test('the poster line defaults to "you\'re hosting" for the host only', () => {
    const { unmount } = render(<EventHero {...props({ isHost: true })} />);
    expect(screen.getByText(/you're hosting/i)).toBeTruthy();
    unmount();
    render(<EventHero {...props()} />);
    expect(screen.queryByText(/you're hosting/i)).toBeNull();
  });
  test('the host\'s own poster line wins', () => {
    render(<EventHero {...props({ isHost: true, event: makeEvent({ poster_line: 'bring a friend' }) })} />);
    expect(screen.getByText(/bring a friend/i)).toBeTruthy();
  });
});

describe('EventTitle', () => {
  test('a guest sees the title, when, where and "by Hannah"', () => {
    render(<EventTitle {...props({ event: makeEvent({ date: '2026-12-20T19:00:00' }) })} />);
    expect(screen.getByRole('header').props.children).toBe('Sunday dinner');
    expect(screen.getByText('Sun 20 Dec, 7 PM · The Corner Pub · by Hannah')).toBeTruthy();
  });
  test('the host does not see "by …"', () => {
    render(<EventTitle {...props({ isHost: true, event: makeEvent({ date: '2026-12-20T19:30:00' }) })} />);
    expect(screen.getByText('Sun 20 Dec, 7:30 PM · The Corner Pub')).toBeTruthy();
  });
  test('an open event reads Time TBD', () => {
    render(<EventTitle {...props({ event: makeEvent({ kind: 'open' }) })} />);
    expect(screen.getByText('Time TBD · The Corner Pub · by Hannah')).toBeTruthy();
  });
  test('no host profile reads "by the host"', () => {
    render(<EventTitle {...props({ host: null })} />);
    expect(screen.getByText(/by the host$/)).toBeTruthy();
  });
});

describe('HostRecord (8.5)', () => {
  test('shows happened and called-off-late counts for a guest viewing the host', async () => {
    mockRpc.mockResolvedValue({ data: [{ hosted: 9, happened: 8, cancelled_late: 1 }] });
    render(<EventTitle {...props()} />);
    expect(await screen.findByText("Hannah's events: 8 happened · 1 called off late")).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith('get_host_record', { p_host_id: 'u-host' });
  });
  test('hidden for a host who has never hosted', async () => {
    mockRpc.mockResolvedValue({ data: [{ hosted: 0, happened: 0, cancelled_late: 0 }] });
    render(<HostRecord hostId="u-host" name="Hannah" />);
    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(screen.queryByText(/events:/)).toBeNull();
  });
  test('the host does not see their own record', () => {
    render(<EventTitle {...props({ isHost: true })} />);
    expect(mockRpc).not.toHaveBeenCalled();
  });
  test('a failed read shows nothing, no error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    render(<HostRecord hostId="u-host" name="Hannah" />);
    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(screen.queryByText(/boom|events:/)).toBeNull();
  });
});

describe('QuietCounts', () => {
  const going = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Bo' }];
  test('counts going, maybe and can\'t', () => {
    render(<QuietCounts going={going} maybe={3} cant={1} />);
    expect(screen.getByText('2 going')).toBeTruthy();
    expect(screen.getByText(/ · 3 maybe · 1 can't/)).toBeTruthy();
  });
  test("no can't count when not given", () => {
    render(<QuietCounts going={going} maybe={0} />);
    expect(screen.queryByText(/can't/)).toBeNull();
  });
  test('nothing at all when nobody is going or maybe', () => {
    const { toJSON } = render(<QuietCounts going={[]} maybe={0} cant={4} />);
    expect(toJSON()).toBeNull();
  });
});
