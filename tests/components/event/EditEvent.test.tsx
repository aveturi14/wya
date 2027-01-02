// Edit must not save "no contact numbers" just because it couldn't read them (#497: they come from
// get_event_contacts, which a database that's behind doesn't have).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import EditEventScreen from '@/app/event/edit/[id]';
import { confirmAction } from '@/lib/alert';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { makeEvent } from '@/tests/components/support/fixtures';

const mockRpc = jest.fn();
let mockEvent: unknown;
jest.mock('@/lib/supabase', () => ({ supabase: {
  rpc: (...a: unknown[]) => mockRpc(...a),
  from: (table: string) => require('@/tests/components/support/query').query({ data: table === 'events' ? mockEvent : null, error: null }),
} }));
const mockParent = { setOptions: jest.fn() };
const mockNavigation = { setOptions: jest.fn(), getParent: () => mockParent };
jest.mock('expo-router', () => ({ useNavigation: () => mockNavigation, useLocalSearchParams: () => ({ id: 'e1' }), useRouter: () => ({ canGoBack: () => true, back: jest.fn() }) }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u-hannah' } }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: () => {} }));
jest.mock('@/lib/eventPhotos', () => ({ deleteEventPhotos: jest.fn() }));
jest.mock('@/lib/alert', () => ({ confirmAction: jest.fn() }));
// The form is covered by EventForm.test.tsx; this one only saves what it loaded, as the form would
let mockForm: any;
jest.mock('@/components/EventForm', () => function Form(props: any) {
  const { initial, onSubmit } = props;
  mockForm = props;
  const { Text } = require('react-native');
  return <Text onPress={() => onSubmit({ title: initial.title, contact_numbers: initial.contact_numbers ?? [] }, [], { releasePledges: false })}>Save</Text>;
});

const saved = async (contacts: { data: unknown; error: unknown }) => {
  const { address, contact_numbers, ...row } = makeEvent({ host_id: 'u-hannah' });
  mockEvent = row;
  mockRpc.mockImplementation(async (name: string) => (name === 'get_event_contacts' ? contacts : { data: [], error: null }));
  render(<EditEventScreen />);
  fireEvent.press(await screen.findByText('Save'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('update_event', expect.anything()));
  // What the server receives: undefined keys are dropped, so the column is left alone
  return JSON.parse(JSON.stringify(mockRpc.mock.calls.find((c) => c[0] === 'update_event')![1].p_event));
};

beforeEach(() => mockRpc.mockReset());

test('numbers that could not be read are left as they are', async () => {
  expect(await saved({ data: null, error: { code: 'PGRST202' } })).not.toHaveProperty('contact_numbers');
});

test('numbers that were read are saved back', async () => {
  expect(await saved({ data: [{ event_id: 'e1', contact_numbers: ['0400 000 000'] }], error: null })).toHaveProperty('contact_numbers', ['0400 000 000']);
});

describe('a new date (#581)', () => {
  const START = '2027-02-12T19:00:00';
  const guests = (...statuses: string[]) => [{ user_id: 'u-hannah', status: 'yes' }, ...statuses.map((status, i) => ({ user_id: `g${i}`, status }))];
  const open = async (list: unknown) => {
    const { address, contact_numbers, ...row } = makeEvent({ host_id: 'u-hannah', date: new Date(START).toISOString() });
    mockEvent = row;
    mockRpc.mockImplementation(async (name: string) => (name === 'get_guest_list' ? list : { data: [], error: null }));
    (confirmAction as jest.Mock).mockReset().mockResolvedValue(true);
    render(<EditEventScreen />);
    await screen.findByText('Save');
  };
  const ask = async (to: string) => { let ok; await act(async () => { ok = await mockForm.confirmDate(new Date(to)); }); return ok; };

  test('a new day asks first, and says how many people get told', async () => {
    await open({ data: guests('yes', 'maybe', 'invited', 'no', 'requested'), error: null });
    expect(await ask('2027-02-20T19:00:00')).toBe(true);
    expect(confirmAction).toHaveBeenCalledWith('Move it to Sat 20 Feb?', '4 people get told. The 2 who said in or maybe are asked if they can still come. Nobody is taken off.', 'Move it');
    (confirmAction as jest.Mock).mockResolvedValue(false);
    expect(await ask('2027-02-20T19:00:00')).toBe(false);
  });

  test('nobody has said in or maybe: nobody is asked again', async () => {
    await open({ data: guests('invited', 'no'), error: null });
    await ask('2027-02-20T19:00:00');
    expect(confirmAction).toHaveBeenCalledWith('Move it to Sat 20 Feb?', '2 people get told. Nobody is taken off.', 'Move it');
  });

  test('an hour or more on the same day asks with the time; less, or no change, does not', async () => {
    await open({ data: guests('yes'), error: null });
    await ask('2027-02-12T18:00:00');
    expect(confirmAction).toHaveBeenCalledWith('Move it to 6:00 PM?', '1 person gets told. The 1 who said in or maybe is asked if they can still come. Nobody is taken off.', 'Move it');
    (confirmAction as jest.Mock).mockClear();
    expect(await ask('2027-02-12T19:59:00')).toBe(true);
    expect(await ask(START)).toBe(true);
    expect(confirmAction).not.toHaveBeenCalled();
  });

  test('nobody to tell: no question. A list that fails to load still asks', async () => {
    await open({ data: guests('requested'), error: null });
    expect(await ask('2027-02-20T19:00:00')).toBe(true);
    expect(confirmAction).not.toHaveBeenCalled();
    mockRpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
    await ask('2027-02-20T19:00:00');
    expect(confirmAction).toHaveBeenCalledWith('Move it to Sat 20 Feb?', 'Everyone invited gets told. Anyone who said in or maybe is asked if they can still come. Nobody is taken off.', 'Move it');
  });

  test('the time zone goes with a new start, and only then', async () => {
    await open({ data: [], error: null });
    const values = { title: 'x', date: new Date(START).toISOString(), contact_numbers: ['1'] };
    const sent = () => mockRpc.mock.calls.filter((c) => c[0] === 'update_event').at(-1)![1].p_event;
    await act(async () => mockForm.onSubmit(values, [], { releasePledges: false }));
    expect(sent()).not.toHaveProperty('time_zone');
    await act(async () => mockForm.onSubmit({ ...values, date: new Date('2027-02-20T19:00:00').toISOString() }, [], { releasePledges: false }));
    expect(sent().time_zone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });
});

test('swipe back is off only while there are unsaved changes', async () => {
  const { address, contact_numbers, ...row } = makeEvent({ host_id: 'u-hannah' });
  mockEvent = row;
  mockRpc.mockResolvedValue({ data: [], error: null });
  mockNavigation.setOptions.mockClear();
  mockParent.setOptions.mockClear();
  render(<EditEventScreen />);
  await screen.findByText('Save');
  expect(mockParent.setOptions).not.toHaveBeenCalled();
  act(() => mockForm.onDirtyChange(true));
  expect(mockNavigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
  expect(mockParent.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
  act(() => mockForm.onDirtyChange(false));
  expect(mockParent.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
});
