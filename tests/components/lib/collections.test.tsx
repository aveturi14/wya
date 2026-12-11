import { collectAction, collectionLink, createCollection, firstName, formatDeadline, isLive, MAX_PER_PERSON_CENTS, shareCollection } from '@/lib/collections';
import { Platform, Share } from 'react-native';

const mockRpc = jest.fn();
const mockAlert = jest.fn();
const mockClip = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), removeChannel: jest.fn() } }));
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));
jest.mock('@/lib/haptics', () => ({ haptics: { success: jest.fn() } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: (...a: unknown[]) => mockClip(...a) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

beforeEach(() => { [mockRpc, mockAlert, mockClip].forEach((m) => m.mockReset()); process.env.EXPO_PUBLIC_WEB_URL = 'https://wya.test'; });

test('COL-E3 the per-person limit matches the database check (between $1 and $200)', () => {
  expect(MAX_PER_PERSON_CENTS).toBe(20000);
});

test.each([['open', true], ['funded', true], ['booked', false], ['expired', false], ['cancelled', false]] as const)('COL-H13 a %s collection is live: %s', (s, live) => {
  expect(isLive(s)).toBe(live);
});

test('COL-H3 a collection link is /c/<code> on the web address', () => {
  expect(collectionLink('abc123')).toBe('https://wya.test/c/abc123');
});

test('COL-H13 firstName takes the first word and falls back for a missing or blank name', () => {
  expect(firstName('Hannah Host')).toBe('Hannah');
  expect(firstName(null)).toBe('Someone');
  expect(firstName('', 'Them')).toBe('Them');
});

// No flow ID covers the deadline wording; COL-H6 is the deadline passing
test('deadline reads "6pm today" on the same day and a weekday date otherwise', () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 5, 3, 9, 0));
  try {
    expect(formatDeadline(new Date(2026, 5, 3, 18, 0).toISOString())).toBe('6 pm today');
    expect(formatDeadline(new Date(2026, 5, 4, 18, 30).toISOString())).toBe('Thu 4 Jun, 6:30 pm');
  } finally { jest.useRealTimers(); }
});

const args = { title: 'Karting', perPersonCents: 5000, minPeople: 4, deadline: new Date('2026-06-10T08:00:00Z') };

test('COL-H1 a collection on an event calls create_collection with the event id', async () => {
  mockRpc.mockResolvedValue({ data: 'c1', error: null });
  expect(await createCollection({ ...args, eventId: 'e1', note: 'Book by Fri' })).toBe('c1');
  expect(mockRpc).toHaveBeenCalledWith('create_collection', {
    p_event_id: 'e1', p_title: 'Karting', p_per_person_cents: 5000, p_min_people: 4, p_deadline: '2026-06-10T08:00:00.000Z',
    p_max_people: undefined, p_target_cents: undefined, p_merchant_note: 'Book by Fri',
  });
});

test('COL-H3 with no event it creates a standalone collection', async () => {
  mockRpc.mockResolvedValue({ data: 'c2', error: null });
  await createCollection({ ...args, maxPeople: 8, targetCents: 40000 });
  expect(mockRpc).toHaveBeenCalledWith('create_standalone_collection', expect.not.objectContaining({ p_event_id: expect.anything() }));
  expect(mockRpc.mock.calls[0][1]).toMatchObject({ p_max_people: 8, p_target_cents: 40000 });
});

test('COL-E3 a refused amount throws the database error as it is', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'Between $1 and $200 a person' } });
  await expect(createCollection({ ...args, perPersonCents: 20001 })).rejects.toEqual({ message: 'Between $1 and $200 a person' });
});

test('COL-H2 collectAction passes the call through and returns its data, or throws', async () => {
  mockRpc.mockResolvedValueOnce({ data: 'ok', error: null }).mockResolvedValueOnce({ data: null, error: { message: 'Nope' } });
  expect(await collectAction('join_collection', { p_id: 'c1' })).toBe('ok');
  expect(mockRpc).toHaveBeenCalledWith('join_collection', { p_id: 'c1' });
  await expect(collectAction('confirm_received', { p_obligation_id: 'c1' })).rejects.toEqual({ message: 'Nope' });
});

const share = { title: 'Karting', per_person_cents: 5050, deadline: new Date(2026, 5, 4, 18, 0).toISOString(), organiser_name: 'Hannah Host', link_code: 'abc' };

test('COL-H3 sharing without a link does nothing', async () => {
  const spy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  await shareCollection({ ...share, link_code: null });
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});

test('COL-H3 on a phone the message goes to the share sheet with money, name and link', async () => {
  const spy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  const before = Platform.OS; Platform.OS = 'ios';
  try {
    await shareCollection(share);
    expect(spy.mock.calls[0][0].message).toMatch(/^Hannah is collecting \$50\.50 each for Karting, by .*https:\/\/wya\.test\/c\/abc$/);
  } finally { Platform.OS = before; spy.mockRestore(); }
});

test('COL-H3 on the web without a share sheet the message is copied and the person is told', async () => {
  const before = Platform.OS; Platform.OS = 'web';
  try {
    await shareCollection(share);
    expect(mockClip.mock.calls[0][0]).toContain('https://wya.test/c/abc');
    expect(mockAlert).toHaveBeenCalledWith('Link copied', 'Paste it in your group chat.');
  } finally { Platform.OS = before; }
});

test('COL-H3 closing the share sheet is not an error', async () => {
  const spy = jest.spyOn(Share, 'share').mockRejectedValue(new Error('dismissed'));
  const before = Platform.OS; Platform.OS = 'ios';
  try { await expect(shareCollection(share)).resolves.toBeUndefined(); } finally { Platform.OS = before; spy.mockRestore(); }
});
