// The collection page for someone who only asked to join: totals, and no list of people (#474, ROLE-D17).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import CollectScreen from '@/app/collect/[id]';
import { render, screen } from '@testing-library/react-native';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/nav/AppTabBar', () => ({ WithTopBar: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({ id: 'c1' }), useFocusEffect: jest.fn() }));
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

test('ROLE-D17 someone waiting sees the total, not an empty list that says nobody is in', () => {
  mockCollection = collection({ my_request: 'requested' });
  render(<CollectScreen />);
  expect(screen.queryByText(/Nobody yet/)).toBeNull();
  expect(screen.queryByText(/Who's in/)).toBeNull();
});

test('with nobody in, the list still says so', () => {
  const counts = { joined: 0, claimed: 0, confirmed: 0, claimed_cents: 0, confirmed_cents: 0, to_confirm: 0, refunds_due: 0, requests: 0 };
  mockCollection = collection({ is_organiser: true, counts });
  render(<CollectScreen />);
  expect(screen.getByText(/Nobody yet/)).toBeTruthy();
});
