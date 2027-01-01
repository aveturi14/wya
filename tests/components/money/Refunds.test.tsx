// Answering a refund request on /collect/<id> (#98): the organiser's sheet and rows, and what the person who asked sees.
// Flow IDs: COL-H23, COL-H24, COL-E32, COL-E41. The database's half is supabase/tests/phase8/test_s1_1c_refuse_refund.py.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import CollectScreen from '@/app/collect/[id]';
import type { Collection, CollectPerson } from '@/lib/collections';
import { collection, GARY, HANNAH, JO } from '@/tests/components/support/fixtures';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
let mockAnswer: string | undefined;
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({ id: 'c1', answer: mockAnswer }), useFocusEffect: jest.fn() }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: [{ id: 'o-gary', reference: 'WYA-4C1A9E' }] }) }));
const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
const mockConfirm = jest.fn();
const mockAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ confirmAction: (...a: unknown[]) => mockConfirm(...a), showAlert: (...a: unknown[]) => mockAlert(...a) }));
let mockCollection: Collection;
const mockReload = jest.fn();
jest.mock('@/lib/collections', () => ({ ...jest.requireActual('@/lib/collections'), useCollection: () => ({ collection: mockCollection, error: null, loaded: true, reload: mockReload }) }));

const person = (over: Partial<CollectPerson> = {}): CollectPerson => ({
  user_id: GARY, name: 'Gary Guest', avatar_url: null, state: 'refund_requested', amount_cents: 6000, obligation_id: 'o-gary',
  refund_refused: false, joined_at: '2026-12-01T00:00:00Z', paid_at: '2026-12-03T00:00:00Z', confirmed_at: '2026-12-03T00:00:00Z', ...over,
});
const jo = person({ user_id: JO, name: 'Jo Joiner', state: 'confirmed', obligation_id: 'o-jo' });
const organiser = (over: Partial<Collection> = {}) => { mockCollection = collection({ is_organiser: true, people: [person(), jo], ...over }); return render(<CollectScreen />); };
const member = (over: Partial<Collection>) => { mockCollection = collection({ my_obligation_id: 'o-gary', ...over }); return render(<CollectScreen />); };
const press = async (label: string) => { await act(async () => { fireEvent.press(screen.getByText(label)); }); };

beforeEach(() => {
  jest.clearAllMocks();
  mockAnswer = undefined;
  mockRpc.mockResolvedValue({ data: null, error: null });
  mockConfirm.mockResolvedValue(true);
});

describe('the organiser', () => {
  test('COL-H24 a request is one Answer button; the sheet says who, how much, what for and which payment', async () => {
    organiser();
    expect(screen.getByText('Asked for a refund')).toBeTruthy();
    expect(screen.getByText(/^People · 2$/)).toBeTruthy(); // someone listed is out
    expect(screen.queryByText('No refund')).toBeNull();
    await press('Answer');
    expect(screen.getByText('Gary asked for $60.00 back')).toBeTruthy();
    expect(screen.getByText(/^You confirmed it arrived on .*3 Dec\.$/)).toBeTruthy();
    expect(screen.getByText('Reference WYA-4C1A9E')).toBeTruthy();
    expect(screen.queryByText('Not received')).toBeNull(); // they confirmed it, so it did arrive
  });

  test("COL-H24 I've sent it back marks it refunded, with no second question", async () => {
    organiser();
    await press('Answer');
    await press("I've sent it back");
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledWith('mark_refunded', { p_obligation_id: 'o-gary' });
    expect(mockReload).toHaveBeenCalled();
    expect(screen.queryByText('Gary asked for $60.00 back')).toBeNull();
  });

  test('COL-H23 No refund asks once, and Cancel changes nothing', async () => {
    organiser();
    await press('Answer');
    mockConfirm.mockResolvedValueOnce(false);
    await press('No refund');
    expect(mockRpc).not.toHaveBeenCalled();
    expect(screen.getByText('Gary asked for $60.00 back')).toBeTruthy();
    await press('No refund');
    expect(mockConfirm).toHaveBeenLastCalledWith('No refund for Gary?', 'Gary stays in and their $60 counts again. wya tells them you said no. You can still send it back later.', 'No refund');
    expect(mockRpc).toHaveBeenCalledWith('refuse_refund', { p_obligation_id: 'o-gary' });
  });

  test('COL-H23 a payment never confirmed: No refund says it also confirms it; Not received is offered too', async () => {
    organiser({ people: [person({ confirmed_at: null })] });
    await press('Answer');
    expect(screen.getByText(/^Gary says they paid on .*3 Dec\. You haven't confirmed it\.$/)).toBeTruthy();
    mockConfirm.mockResolvedValueOnce(false);
    await press('No refund');
    expect(mockConfirm.mock.calls[0][1]).toMatch(/^This also marks Gary's \$60 as arrived, which can't be undone\. Gary stays in\./);
    await press('Not received');
    expect(mockConfirm.mock.calls[1][1]).toMatch(/Their refund request is closed/);
    expect(mockRpc.mock.calls).toEqual([['dispute_payment', { p_obligation_id: 'o-gary' }]]);
  });

  test('COL-H23 after saying no they count as in, and it can still be marked refunded', async () => {
    organiser({ status: 'funded', people: [person({ state: 'confirmed', refund_refused: true }), jo] });
    expect(screen.getByText('Paid · confirmed · no refund')).toBeTruthy();
    expect(screen.getByText(/^Who's in · 2$/)).toBeTruthy();
    expect(screen.getAllByText('Mark refunded')).toHaveLength(1); // not on Jo's row
    await press('Mark refunded');
    expect(mockConfirm).toHaveBeenCalledWith('Refunded Gary?', "Only tap this once you've sent $60 back to Gary.", 'Mark refunded');
    expect(mockRpc).toHaveBeenCalledWith('mark_refunded', { p_obligation_id: 'o-gary' });
  });

  test.each(['cancelled', 'expired'] as const)('%s: the money is due, so there is nothing to refuse', (status) => {
    organiser({ status });
    expect(screen.getByText('Refund due')).toBeTruthy();
    expect(screen.getByText('Mark refunded')).toBeTruthy();
    expect(screen.queryByText('Answer')).toBeNull();
  });

  test.each([
    ['already_refused', 'Already answered', "You've said no refund to Gary. The list is up to date now."],
    ['already_refunded', 'Already refunded', "You've already marked Gary as refunded."],
  ])('COL-E41 answered on another device (%s): says so and reloads', async (hint, title, body) => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'x', hint } });
    organiser();
    await press('Answer');
    await press('No refund');
    expect(mockAlert).toHaveBeenCalledWith(title, body);
    expect(mockReload).toHaveBeenCalled();
  });

  test('COL-E41 offline: says it was not saved, and the sheet stays to try again', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
    organiser();
    await press('Answer');
    await press('No refund');
    expect(mockAlert).toHaveBeenCalledWith("Couldn't save that", "Can't reach wya right now. Check your connection and try again.");
    expect(screen.getByText('Gary asked for $60.00 back')).toBeTruthy();
  });

  test('COL-H24 coming from Answer on Home or Money opens the only request, but never picks between two', () => {
    mockAnswer = '1';
    const one = organiser();
    expect(screen.getByText('Gary asked for $60.00 back')).toBeTruthy();
    one.unmount();
    organiser({ people: [person(), person({ user_id: JO, name: 'Jo Joiner', obligation_id: 'o-jo' })] });
    expect(screen.queryByText(/asked for \$60\.00 back/)).toBeNull();
    expect(screen.getAllByText('Answer')).toHaveLength(2);
  });

  test('booking mentions a waiting request; cancelling mentions people already told no', async () => {
    mockConfirm.mockResolvedValue(false);
    organiser({ status: 'funded', people: [person(), person({ user_id: JO, name: 'Jo Joiner', state: 'confirmed', refund_refused: true, obligation_id: 'o-jo' })] });
    await press('Mark as booked');
    expect(mockConfirm.mock.calls[0][1]).toBe("Everyone in is told it's booked. Gary's refund request is still waiting for you.");
    await press('Cancel');
    expect(mockConfirm.mock.calls[1][1]).toBe("Anyone who hasn't paid is let off. You'll be asked to refund anyone who has, including people you said no to.");
  });
});

describe('the person who asked', () => {
  test('a member never gets an Answer button, even for their own request', () => {
    member({ my_state: 'refund_requested', people: [person()] });
    expect(screen.queryByText('Answer')).toBeNull();
    expect(screen.queryByText('Mark refunded')).toBeNull();
  });

  test.each([
    ['waiting', { my_state: 'refund_requested' }, 'You asked Hannah for your $60 back.', 'Waiting for Hannah. Questions? Talk to Hannah.'],
    ['no refund', { my_state: 'confirmed', my_refund_refused: true }, 'Hannah said no refund.', "Your $60 stays with Hannah and you're still in. Questions? Talk to Hannah."],
    ['not received', { my_state: 'disputed', my_refund_closed: true }, "Hannah says your $60 didn't arrive, so there's nothing to send back.", 'Check your bank, then talk to Hannah.'],
    ['refunded', { my_state: 'refunded' }, 'Hannah refunded your $60.', 'Check your bank. Not there? Talk to Hannah.'],
  ] as const)('%s', (_, over, line, note) => {
    member({ ...over, organiser_id: HANNAH });
    expect(screen.getByText(line)).toBeTruthy();
    expect(screen.getByText(note)).toBeTruthy();
    expect(screen.queryByText('Ask for a refund')).toBeNull(); // once per payment (COL-E39)
  });

  test('due after a cancel is not something they asked for', () => {
    member({ my_state: 'refund_requested', status: 'cancelled' });
    expect(screen.getByText('$60 refund due from Hannah.')).toBeTruthy();
    expect(screen.queryByText(/You asked/)).toBeNull();
  });

  test.each([
    ['open', false, true], ['funded', true, true], ['funded', false, false], ['booked', true, false],
  ] as const)('COL-E32 unpaid on a %s one, request closed by "Not received" %s: Leave %s', (status, closed, leave) => {
    member({ status, my_state: 'disputed', my_refund_closed: closed });
    expect(!!screen.queryByText('Leave')).toBe(leave);
  });
});
