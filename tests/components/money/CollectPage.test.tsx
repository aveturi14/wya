// The collection page, /collect/<id>, when you have no share and can't join (COL-E29, COL-E31), and the money terms (COL-H22).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import CollectScreen from '@/app/collect/[id]';
import { render, screen } from '@testing-library/react-native';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/nav/AppTabBar', () => ({ WithTopBar: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({ id: 'c1' }), useFocusEffect: jest.fn() }));
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: [] }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
let mockCollection: object;
jest.mock('@/lib/collections', () => ({ ...jest.requireActual('@/lib/collections'), useCollection: () => ({ collection: mockCollection, error: null, loaded: true, reload: jest.fn() }) }));

const collection = (over: object) => ({
  id: 'c1', event_id: 'e1', can_open_event: false, standalone: false, link_code: null, link_enabled: true, event_title: 'Paint and sip',
  organiser_name: 'Hannah Host', title: 'Paint and sip', per_person_cents: 2500, min_people: 4, max_people: 8, target_cents: 10000,
  deadline: '2099-12-30T19:00:00', status: 'open', is_organiser: false, can_join: false,
  counts: { joined: 3, claimed: 0, confirmed: 0, claimed_cents: 0, confirmed_cents: 0, to_confirm: 0, refunds_due: 0, requests: 0 },
  people: [], requests: [], my_request: null, my_obligation_id: null, my_state: null, ...over,
});
const past = '2020-01-01T00:00:00';
const full = { counts: { joined: 8, claimed: 0, confirmed: 0, claimed_cents: 0, confirmed_cents: 0, to_confirm: 0, refunds_due: 0, requests: 0 } };
const AGAIN = 'Open the link again to ask again.';
const CLOSED = "This collection isn't taking people any more.";

test.each([
  ['COL-E29 deadline passed, job not run yet', { deadline: past }, CLOSED],
  ['COL-E29 past the deadline and full', { deadline: past, ...full }, CLOSED],
  ['COL-E11 full', full, "It's full."],
  ['COL-E42 full, with someone waiting for a refund', { max_people: 4, people: [{ user_id: 'u9', name: 'Gary', state: 'refund_requested' }] }, "It's full."],
  ['a refunded person frees their spot', { max_people: 4, people: [{ user_id: 'u9', name: 'Gary', state: 'refunded' }] }, "You're not in this one."],
  ['COL-E31 approved, no share any more', { my_request: 'approved' }, AGAIN],
  ['COL-E31 approved, full', { my_request: 'approved', ...full }, "It's full."],
  ['COL-E31 approved, closed', { my_request: 'approved', status: 'expired' }, "You're not in this one."],
  ['not asked, open with room', {}, "You're not in this one."],
])('%s', (_, over, words) => {
  mockCollection = collection(over);
  render(<CollectScreen />);
  expect(screen.getByText(words)).toBeTruthy();
});

const TERMS = "Costs are set by Hannah. wya doesn't hold or move money, and can't issue refunds or settle disputes. For payments, cancellations and refunds, contact Hannah directly.";

test.each([
  ['before joining', { can_join: true }],
  ['after paying', { my_state: 'confirmed', my_obligation_id: 'o1' }],
])('COL-H22 the money terms show once %s (#98)', (_, over) => {
  mockCollection = collection(over);
  render(<CollectScreen />);
  expect(screen.getAllByText(TERMS)).toHaveLength(1);
  expect(screen.getAllByText(/hold (the|or move) money/)).toHaveLength(1); // not said twice
});

test('COL-H22 the organiser sees who holds the money, not terms about themselves', () => {
  mockCollection = collection({ is_organiser: true });
  render(<CollectScreen />);
  expect(screen.queryByText(/Costs are set by/)).toBeNull();
  screen.getByText(/wya doesn't hold the money: each person pays you by PayID\./);
});
