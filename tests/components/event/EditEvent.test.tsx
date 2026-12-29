// Edit must not save "no contact numbers" just because it couldn't read them (#497: they come from
// get_event_contacts, which a database that's behind doesn't have).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import EditEventScreen from '@/app/event/edit/[id]';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { makeEvent } from '@/tests/components/support/fixtures';

const mockRpc = jest.fn();
let mockEvent: unknown;
jest.mock('@/lib/supabase', () => ({ supabase: {
  rpc: (...a: unknown[]) => mockRpc(...a),
  from: (table: string) => require('@/tests/components/support/query').query({ data: table === 'events' ? mockEvent : null, error: null }),
} }));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ id: 'e1' }), useRouter: () => ({ canGoBack: () => true, back: jest.fn() }) }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u-hannah' } }) }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: () => {} }));
jest.mock('@/lib/eventPhotos', () => ({ deleteEventPhotos: jest.fn() }));
// The form is covered by EventForm.test.tsx; this one only saves what it loaded, as the form would
jest.mock('@/components/EventForm', () => function Form({ initial, onSubmit }: any) {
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
