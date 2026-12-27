// The required name sheet (#361; docs/flows/auth.md AUTH-H11, AUTH-E40 to E42).
import AskName from '@/components/auth/AskName';
import { TestTheme } from '@/tests/components/ui/theme';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Modal } from 'react-native';

const mockUpdate = jest.fn();
const mockEq = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ update: (v: unknown) => { mockUpdate(v); return { eq: mockEq }; } }) },
}));
const mockRefresh = jest.fn(async () => {});
let mockAuth: { session: unknown; profile: unknown };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ ...mockAuth, refreshProfile: mockRefresh }) }));
let mockPath = '/home';
jest.mock('expo-router', () => ({ usePathname: () => mockPath, useRouter: () => ({}) }));

const dimensions = jest.requireMock('react-native/Libraries/Utilities/useWindowDimensions').default as jest.Mock;
const session = { user: { id: 'u1' } };
const profile = (full_name: string | null) => ({ id: 'u1', full_name });
beforeEach(() => {
  [mockUpdate, mockEq, mockRefresh].forEach((m) => m.mockClear());
  mockEq.mockResolvedValue({ error: null });
  mockAuth = { session, profile: profile('') };
  mockPath = '/home';
});
afterEach(async () => { await act(async () => {}); });

const show = () => render(<AskName />, { wrapper: ({ children }) => <TestTheme name="light">{children}</TestTheme> });
// The test window is 750 wide, so this is the phone page (L4)
const field = () => screen.getByLabelText("What's your name?");

test.each<[string | null, string]>([['', 'empty'], [null, 'null'], ['   ', 'spaces']])('AUTH-E40: asks when the name is %j (%s), and cannot be dismissed', (full_name) => {
  mockAuth.profile = profile(full_name);
  show();
  expect(screen.getByText('Friends see it on guest lists and in chat.')).toBeTruthy();
  expect(screen.queryByLabelText('Close')).toBeNull();
  expect(screen.queryByLabelText('Back')).toBeNull();
  fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
  expect(field().props.autoFocus).toBe(true);
});

test.each([
  ['the account has a name', { session, profile: profile('Gus') }, '/home'],
  ['the profile is still loading or failed to load', { session, profile: null }, '/home'],
  ['the profile is another account’s', { session, profile: { id: 'u2', full_name: '' } }, '/home'],
  ['signed out', { session: null, profile: null }, '/home'],
  ['on the password reset page', { session, profile: profile('') }, '/reset-password'],
])('stays away when %s', (_, auth, path) => {
  mockAuth = auth;
  mockPath = path;
  show();
  expect(screen.queryByLabelText("What's your name?")).toBeNull();
});

test('AUTH-H11: Return saves the trimmed name and reloads the profile', async () => {
  show();
  fireEvent.changeText(field(), '  Gus  ');
  fireEvent(field(), 'submitEditing');
  await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  expect(mockUpdate).toHaveBeenCalledWith({ full_name: 'Gus' });
  expect(mockEq).toHaveBeenCalledWith('id', 'u1');
});

test('AUTH-E41: a blank name saves nothing', () => {
  show();
  fireEvent.changeText(field(), '   ');
  fireEvent(field(), 'submitEditing');
  fireEvent.press(screen.getByText('Save name'));
  expect(mockUpdate).not.toHaveBeenCalled();
});

test('AUTH-E42: a failed save says why and keeps what was typed', async () => {
  mockEq.mockResolvedValue({ error: { message: 'Failed to fetch' } });
  show();
  fireEvent.changeText(field(), 'Gus');
  fireEvent.press(screen.getByText('Save name'));
  expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach wya right now. Check your connection and try again.");
  expect(field().props.value).toBe('Gus');
  expect(mockRefresh).not.toHaveBeenCalled();
});

test('on a laptop it stays a dialog, with a labelled box', () => {
  dimensions.mockReturnValue({ width: 1280, height: 800, scale: 2, fontScale: 1 });
  show();
  expect(screen.getByLabelText('Your name')).toBeTruthy();
  expect(screen.queryByText('wya.')).toBeNull();
  dimensions.mockReturnValue({ width: 750, height: 1334, scale: 2, fontScale: 1 });
});

test('the next account on the same device starts with an empty field', () => {
  const view = show();
  fireEvent.changeText(field(), 'Gus');
  mockAuth = { session: { user: { id: 'u2' } }, profile: { id: 'u2', full_name: '' } };
  view.rerender(<AskName />);
  expect(field().props.value).toBe('');
});
