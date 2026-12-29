// All events (#392): the four tabs, the wording on past rows, empty lines and the way back.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
// HOME-E8, HOME-E9, HOME-E11, HOME-H12.
import AllEventsScreen from '@/app/events';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { hour, makeEvent } from '@/tests/components/support/fixtures';
import { query } from '@/tests/components/support/query';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
jest.mock('@/hooks/useTabBarSpace', () => ({ useTabBarOffset: () => 8 }));
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { from: (...a: unknown[]) => mockFrom(...a) } }));
jest.mock('@/lib/events', () => ({ ...jest.requireActual('@/lib/events'), withAddresses: async (e: unknown[]) => e }));
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: { show?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
// A stable object: the page refetches when `user` changes identity
const mockUser = { id: 'u-me' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));

let hosted: object[] = [];
let rsvps: object[] = [];
let readsFail = false;
const at = (h: number, over: object = {}) => makeEvent({ date: new Date(Date.now() + h * hour).toISOString(), ...over });
const theirs = (h: number, id: string, title: string, status: string) => ({ id: `r-${id}`, status, event: at(h, { id, title, host_id: 'u-host' }) });
const open = async () => { render(<AllEventsScreen />); await waitFor(() => expect(screen.queryByText('All events')).toBeTruthy()); };

beforeEach(() => {
  [mockFrom, mockPush, mockBack].forEach((m) => m.mockReset());
  hosted = []; rsvps = []; readsFail = false; mockParams = {};
  mockFrom.mockImplementation((table: string) => ({
    select: () => query(readsFail ? { data: null, error: { message: 'down' } } : { data: table === 'events' ? hosted : rsvps }),
  }));
});

const seed = () => {
  hosted = [at(30, { id: 'h1', title: 'Hosted one' }), at(-30, { id: 'h0', title: 'Hosted before' })];
  rsvps = [
    theirs(40, 'i', 'Invite A', 'invited'),
    theirs(50, 'd', 'Declined B', 'no'),
    theirs(-48, 'y', 'Went C', 'yes'),
    theirs(-49, 'm', 'Maybe D', 'maybe'),
    theirs(-50, 'n', 'Missed E', 'no'),
    theirs(-51, 'u', 'Silent F', 'invited'),
  ];
};

test('Upcoming has every coming event, the declined one too (HOME-E9)', async () => {
  seed();
  await open();
  expect(screen.getByText('Hosted one')).toBeTruthy();
  expect(screen.getByText(/· Can't go$/)).toBeTruthy();
  expect(screen.getByText(/· Invited$/)).toBeTruthy();
  expect(screen.queryByText('Went C')).toBeNull();
});

test('Hosting and Invites narrow the list; Invites counts and answers', async () => {
  seed();
  await open();
  fireEvent.press(screen.getByText('Hosting'));
  expect(screen.getByText('Hosted one')).toBeTruthy();
  expect(screen.queryByText('Invite A')).toBeNull();
  expect(screen.getByLabelText('Invites, 1')).toBeTruthy();
  fireEvent.press(screen.getByText('Invites'));
  expect(screen.queryByText('Declined B')).toBeNull();
  expect(screen.queryByText(/· Invited$/)).toBeNull();
  fireEvent.press(screen.getByLabelText('Answer: Invite A'));
  expect(mockPush).toHaveBeenCalledWith('/event/i');
});

test('Past says what you did, and never offers to answer (HOME-H12)', async () => {
  seed();
  mockParams = { show: 'past' };
  await open();
  for (const line of [/· Hosting$/, /· You went$/, /· You said maybe$/, /· You couldn't go$/, /· No answer$/]) expect(screen.getByText(line)).toBeTruthy();
  expect(screen.queryByLabelText(/^Answer/)).toBeNull();
  fireEvent.press(screen.getByText('Went C'));
  expect(mockPush).toHaveBeenCalledWith('/event/y');
});

test('Past is grouped by month, with the year when it is not this one', async () => {
  hosted = [makeEvent({ id: 'a', title: 'Old', date: '2020-03-10T10:00:00Z' }), makeEvent({ id: 'b', title: 'Older', date: '2020-02-10T10:00:00Z' })];
  mockParams = { show: 'past' };
  await open();
  expect(screen.getByText('March 2020')).toBeTruthy();
  expect(screen.getByText('February 2020')).toBeTruthy();
});

test('an open event whose earliest time has passed stays under Upcoming, still Time TBD (HOME-E8)', async () => {
  hosted = [at(-24, { id: 'o1', title: 'Stale open', kind: 'open' })];
  await open();
  expect(screen.getByText('Time TBD · Hosting')).toBeTruthy();
  expect(screen.getByText('TBD', { includeHiddenElements: true })).toBeTruthy();
  fireEvent.press(screen.getByText('Past'));
  expect(screen.queryByText('Stale open')).toBeNull();
});

test.each([
  ['Upcoming', 'Nothing coming up. Plan something and invite your people.'],
  ['Hosting', 'Nothing hosted coming up. Plan something and invite your people.'],
  ['Invites', "No invites waiting. When someone invites you, it'll land here."],
  ['Past', 'Events you host or go to show up here afterwards.'],
])('%s with nothing in it has its own line (HOME-E11)', async (chip, line) => {
  await open();
  fireEvent.press(screen.getByText(chip));
  expect(screen.getByText(line)).toBeTruthy();
});

test('failed reads say so, and Try again reloads', async () => {
  readsFail = true;
  hosted = [at(30, { id: 'soon', title: 'Soon thing' })];
  await open();
  expect(await screen.findByText("Couldn't load your events")).toBeTruthy();
  readsFail = false;
  fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Soon thing')).toBeTruthy();
});

test('the round button goes back', async () => {
  await open();
  fireEvent.press(screen.getByLabelText('Back'));
  expect(mockBack).toHaveBeenCalled();
});
