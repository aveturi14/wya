import { fireEvent, render, screen } from '@testing-library/react-native';
import PhotosScreen from '@/app/(tabs)/photos';

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: false }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack, replace: mockReplace, canGoBack: () => mockCanGoBack }), useFocusEffect: (cb: () => void) => { require('react').useEffect(cb, [cb]); } }));
jest.mock('@/lib/album', () => ({ ...jest.requireActual('@/lib/album'), signPaths: async () => ({}) }));
/* eslint-enable @typescript-eslint/no-require-imports */
const mockRpc = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));

const album = { event_id: 'e1', title: 'Sunday dinner', theme: 'sunset', cover_image: null, starts_at: '2026-12-01T19:00:00Z', photo_count: 3, thumb_paths: [], is_open: false };

beforeEach(() => mockRpc.mockReset());

test('no albums shows the empty state (PHO-E10)', async () => {
  mockRpc.mockResolvedValue({ data: [], error: null });
  render(<PhotosScreen />);
  expect(await screen.findByText('No albums yet')).toBeTruthy();
});

test('the phone heading is Albums, as on A1 (#326)', async () => {
  mockRpc.mockResolvedValue({ data: [], error: null });
  render(<PhotosScreen />);
  expect(await screen.findByText('Albums')).toBeTruthy();
});

test('a failed read says so with Try again, not "No albums yet" (PHO-E10)', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
  render(<PhotosScreen />);
  expect(await screen.findByText("Couldn't load your albums")).toBeTruthy();
  expect(screen.queryByText('No albums yet')).toBeNull();
  mockRpc.mockResolvedValue({ data: [album], error: null });
  fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Sunday dinner')).toBeTruthy();
  expect(screen.queryByText("Couldn't load your albums")).toBeNull();
});

test.each([true, false])('Back returns to the previous screen, or Home when there is none (history: %s)', async (history) => {
  mockCanGoBack = history;
  mockBack.mockClear(); mockReplace.mockClear();
  mockRpc.mockResolvedValue({ data: [], error: null });
  render(<PhotosScreen />);
  fireEvent.press(await screen.findByLabelText('Back'));
  if (history) expect(mockBack).toHaveBeenCalled();
  else expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
});
