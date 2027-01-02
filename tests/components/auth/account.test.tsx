// The You tab (Y1, J11; docs/flows/account.md): ACC-H6, ACC-H7, ACC-H9, ACC-H11 to ACC-H14, ACC-E2, ACC-E22, ACC-E23, ACC-E40, ACC-E41, ACC-H15, PHO-H2.
// ACC-H9 and ACC-E27 (the dues row) are retired: J1 (#315) moved dues to the Money tab and the row is gone.
// Came to / Hosted (ACC-E28, retired) are gone too: Y1 has no attendance stats (#334 decision 1).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import AccountScreen from '@/app/(tabs)/account';
import { ThemeProvider } from '@/hooks/useTheme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockUpdateUser = jest.fn();
const mockReauth = jest.fn();
// profiles.update(...).eq(...): every chained call lands in mockCalls; awaiting it gives mockSaved.
// circles.select(...) gives mockCircles; circle_members.select(...) gives mockMembers.
let mockSaved: object = { error: null };
let mockCircles: object = { data: [], error: null };
let mockMembers: object = { data: [], error: null };
let mockCalls: unknown[][] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    from: (t: string) => require('@/tests/components/support/query').query(t === 'circles' ? mockCircles : t === 'circle_members' ? mockMembers : mockSaved, mockCalls),
    auth: { updateUser: (...a: unknown[]) => mockUpdateUser(...a), reauthenticate: (...a: unknown[]) => mockReauth(...a) },
  },
}));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
const mockSignOut = jest.fn();
const mockRefresh = jest.fn(async () => {});
let mockProfile: object | null = { full_name: 'Gary Guest', phone: '0400 000 000', avatar_url: null };
jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'gary@wya.test' }, profile: mockProfile, signOut: mockSignOut, refreshProfile: mockRefresh }),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: jest.fn(),
}));
jest.mock('@/components/ui/TabScreen', () => ({ __esModule: true, default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock('@/components/ChangeEmail', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/DeleteAccount', () => ({ __esModule: true, default: () => null }));
let mockPayid: string | null = null;
let mockPayidFailed = false;
jest.mock('@/components/dues/GetPaidCard', () => ({ __esModule: true, default: () => null, useMyPayid: () => ({ payid: mockPayid, loaded: true, failed: mockPayidFailed, reload: jest.fn() }) }));
const mockOpenURL = jest.fn();
jest.mock('expo-linking', () => ({ openURL: (url: string) => mockOpenURL(url) }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/lib/upload', () => ({ uploadImage: jest.fn() }));

const RPC: Record<string, object> = {
  get_my_albums: { data: [{}, {}, {}], error: null },
  get_email_reminders: { data: true, error: null },
  set_email_reminders: { data: null, error: null },
};
const renderScreen = () => render(<ThemeProvider><AccountScreen /></ThemeProvider>);

beforeEach(() => {
  [mockRpc, mockShowAlert, mockConfirm, mockSignOut, mockRefresh, mockPush].forEach((m) => m.mockClear());
  mockRpc.mockImplementation(async (name: string) => RPC[name]);
  mockUpdateUser.mockReset(); mockReauth.mockReset();
  mockSaved = { error: null }; mockCalls = []; mockPayid = null; mockPayidFailed = false;
  mockCircles = { data: [{ id: 'c1', name: 'Uni friends' }], error: null };
  mockMembers = { data: [1, 2, 3, 4].map(() => ({ circle_id: 'c1' })).concat({ circle_id: 'other' }), error: null };
  mockProfile = { full_name: 'Gary Guest', phone: '0400 000 000', avatar_url: null };
});

test('Y1: name and email, PayID first, counts for albums and groups, and no attendance stats', async () => {
  renderScreen();
  expect(screen.getByText('Gary Guest')).toBeTruthy();
  expect(screen.getByText('gary@wya.test')).toBeTruthy();
  expect(screen.getByText('Get paid by PayID')).toBeTruthy();
  expect(await screen.findByText('3')).toBeTruthy(); // albums
  expect(await screen.findByText('1')).toBeTruthy(); // groups
  expect(screen.queryByText('Came to')).toBeNull();
  expect(screen.queryByText('Hosted')).toBeNull();
  expect(mockRpc).not.toHaveBeenCalledWith('get_host_record', expect.anything());
});

test('a profile without a name asks to set one', () => {
  mockProfile = null;
  renderScreen();
  expect(screen.getByText('Set your name')).toBeTruthy();
});

test('ACC-H6: picking Dark is kept on this device', async () => {
  renderScreen();
  fireEvent.press(screen.getByText('Appearance'));
  fireEvent.press(screen.getByText('Dark'));
  await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalledWith(expect.any(String), 'dark'));
});

// Dues moved to the Money tab (J1): You no longer has a dues row, but Photos left the phone bar, so it has Albums
test('ACC-H9/PHO-H2: Albums opens Photos, and there is no dues row any more', () => {
  renderScreen();
  expect(screen.queryByText('Your dues')).toBeNull();
  fireEvent.press(screen.getByText('Albums'));
  expect(mockPush).toHaveBeenCalledWith('/(tabs)/photos');
});

test('ACC-H7: Sign out asks first, and does nothing if you say no', async () => {
  mockConfirm.mockResolvedValue(false);
  renderScreen();
  fireEvent.press(screen.getByText('Sign out'));
  await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
  expect(mockSignOut).not.toHaveBeenCalled();
  mockConfirm.mockResolvedValue(true);
  fireEvent.press(screen.getByText('Sign out'));
  await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
});

const openProfile = () => { renderScreen(); fireEvent.press(screen.getByLabelText('Edit profile')); };

test('Profile opens with the current name, and Save writes name and phone', async () => {
  openProfile();
  fireEvent.changeText(screen.getByDisplayValue('Gary Guest'), 'Gary G');
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockCalls).toContainEqual(['update', { full_name: 'Gary G', phone: '0400 000 000' }]));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
});

test('ACC-E22: a blank name is refused, and a name is trimmed', async () => {
  openProfile();
  fireEvent.changeText(screen.getByDisplayValue('Gary Guest'), '   ');
  fireEvent.press(screen.getByText('Save'));
  expect(mockCalls.filter((c) => c[0] === 'update')).toEqual([]);
  fireEvent.changeText(screen.getByDisplayValue('   '), '  Gary G ');
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockCalls).toContainEqual(['update', { full_name: 'Gary G', phone: '0400 000 000' }]));
});

test('ACC-E2: a failed profile save shows a message and does not refresh', async () => {
  mockSaved = { error: { message: 'permission denied' } };
  openProfile();
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith('Error', 'permission denied'));
  expect(mockRefresh).not.toHaveBeenCalled();
});

test('ACC-E23: offline, the profile save alert says the connection failed (bug #263)', async () => {
  mockSaved = { error: { message: 'Failed to fetch', name: 'TypeError' } };
  openProfile();
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
  expect(String(mockShowAlert.mock.calls[0][1])).toMatch(/Can't reach wya right now/);
});

test('ACC-H11: Your groups lists the saved groups, and says how to make one when there are none', async () => {
  renderScreen();
  fireEvent.press(screen.getByText('Your groups'));
  expect(await screen.findByText('Uni friends')).toBeTruthy();
  expect(screen.getByText('4 people')).toBeTruthy();
});

test('ACC-H11: no groups yet', async () => {
  mockCircles = { data: [], error: null };
  renderScreen();
  fireEvent.press(screen.getByText('Your groups'));
  expect(await screen.findByText(/No groups yet/)).toBeTruthy();
});

test('CHAT-H25: Hidden people lists who you hid, and Stop hiding asks nothing', async () => {
  let hidden = [{ user_id: 'u9', full_name: 'Gus Green', avatar_url: null }];
  mockRpc.mockImplementation(async (name: string) => {
    if (name === 'get_hidden_people') return { data: hidden, error: null };
    if (name === 'unhide_person') { hidden = []; return { data: null, error: null }; }
    return RPC[name];
  });
  renderScreen();
  fireEvent.press(screen.getByText('Hidden people'));
  fireEvent.press(await screen.findByLabelText('Stop hiding Gus Green'));
  expect(await screen.findByText(/You haven’t hidden anyone/)).toBeTruthy();
  expect(mockRpc).toHaveBeenCalledWith('unhide_person', { p_user: 'u9' });
  expect(mockConfirm).not.toHaveBeenCalled();
});

test('ACC-H14: Activity opens the Activity page', () => {
  renderScreen();
  fireEvent.press(screen.getByText('Activity'));
  expect(mockPush).toHaveBeenCalledWith('/activity');
});

test('ACC-H12: Email reminders turns off, and turns back on when the save fails (ACC-E40)', async () => {
  renderScreen();
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_email_reminders'));
  fireEvent(screen.getByLabelText('Email reminders'), 'valueChange', false);
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('set_email_reminders', { p_on: false }));
  mockRpc.mockImplementationOnce(async () => ({ data: null, error: { message: 'boom' } }));
  fireEvent(screen.getByLabelText('Email reminders'), 'valueChange', true);
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith("Couldn't change email reminders", expect.any(String)));
  await waitFor(() => expect(screen.getByLabelText('Email reminders').props.value).toBe(false));
});

test('ACC-H13: Password is optional; a short one is refused, then a code checks it is you before saving', async () => {
  mockReauth.mockResolvedValue({ error: null });
  mockUpdateUser.mockResolvedValue({ error: null });
  renderScreen();
  fireEvent.press(screen.getByText('Password'));
  fireEvent.changeText(screen.getByLabelText('New password'), 'short');
  fireEvent.press(screen.getByText('Email me a code'));
  expect(mockShowAlert).toHaveBeenCalledWith('Too short', expect.any(String));
  expect(mockReauth).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('New password'), 'correct-horse');
  fireEvent.press(screen.getByText('Email me a code'));
  await waitFor(() => expect(mockReauth).toHaveBeenCalled());
  expect(mockUpdateUser).not.toHaveBeenCalled();
  // An empty code is refused here, without asking Auth
  fireEvent.press(await screen.findByText('Save password'));
  expect(mockShowAlert).toHaveBeenCalledWith('Enter the code', expect.any(String));
  expect(mockUpdateUser).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Code'), '123456');
  fireEvent.press(screen.getByText('Save password'));
  await waitFor(() => expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'correct-horse', nonce: '123456' }));
  expect(mockShowAlert).toHaveBeenCalledWith('Password set', expect.any(String));
});

test('ACC-E41: a wrong code keeps the sheet open with a message', async () => {
  mockReauth.mockResolvedValue({ error: null });
  mockUpdateUser.mockResolvedValue({ error: { message: 'Invalid nonce', status: 400 } });
  renderScreen();
  fireEvent.press(screen.getByText('Password'));
  fireEvent.changeText(screen.getByLabelText('New password'), 'correct-horse');
  fireEvent.press(screen.getByText('Email me a code'));
  fireEvent.changeText(await screen.findByLabelText('Code'), '000000');
  fireEvent.press(screen.getByText('Save password'));
  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledWith("Couldn't set your password", expect.any(String)));
  expect(screen.getByText('Save password')).toBeTruthy();
});

test('a saved PayID shows on the first row', () => {
  mockPayid = 'gary@wya.test';
  renderScreen();
  expect(screen.getByText('Edit')).toBeTruthy();
});

test('ACC-E25: a PayID that could not be read is not shown as missing', () => {
  mockPayidFailed = true;
  renderScreen();
  expect(screen.getByText("Couldn't load. Check your connection.")).toBeTruthy();
  expect(screen.queryByText(/Add one so people/)).toBeNull();
  expect(screen.queryByText('Add')).toBeNull();
});

test('ACC-H15: Privacy and Support open the website pages', () => {
  renderScreen();
  fireEvent.press(screen.getByText('Privacy'));
  expect(mockOpenURL).toHaveBeenLastCalledWith('https://wya-gules.vercel.app/privacy');
  fireEvent.press(screen.getByText('Support'));
  expect(mockOpenURL).toHaveBeenLastCalledWith('https://wya-gules.vercel.app/support');
});
