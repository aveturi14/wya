import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AttendanceCard from '@/components/pledges/AttendanceCard';
import { makeGuest } from '@/tests/components/support/fixtures';

const mockRpc = jest.fn();
const mockAlert = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));

const guests = [makeGuest('u-gary', 'Gary Guest', 'yes')];

beforeEach(() => { mockRpc.mockReset(); mockAlert.mockReset(); });

test('EVT-E33 a save after the window passes the database message through', async () => {
  mockRpc.mockResolvedValue({ error: { message: 'Attendance can only be marked within 7 days of the event.', code: 'P0001' } });
  const onSaved = jest.fn();
  render(<AttendanceCard eventId="e1" guests={guests} onSaved={onSaved} />);
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Could not save', 'Attendance can only be marked within 7 days of the event.'));
  expect(onSaved).not.toHaveBeenCalled();
});

test('EVT-E33 a technical failure gets plain words, not the raw message', async () => {
  mockRpc.mockResolvedValue({ error: { message: 'Failed to fetch' } });
  render(<AttendanceCard eventId="e1" guests={guests} onSaved={jest.fn()} />);
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Could not save', "Can't reach wya right now. Check your connection and try again."));
});
