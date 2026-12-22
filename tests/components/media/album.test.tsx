import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ActivityIndicator, Platform, View } from 'react-native';
import AlbumTab from '@/components/album/AlbumTab';
import PhotoGrid from '@/components/album/PhotoGrid';
import PhotoViewer from '@/components/album/PhotoViewer';
import { dismisses } from '@/components/album/useDismissPull';
import { canDelete } from '@/lib/album';
import { album, photo, urls } from '@/tests/components/support/fixtures';

const mockUpload = jest.fn(); const mockDelete = jest.fn(); const mockSave = jest.fn();
const mockPick = jest.fn(); const mockConfirm = jest.fn(); const mockAlert = jest.fn();
const mockUser = { id: 'guest' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: true }) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/album', () => ({ ...jest.requireActual('@/lib/album'), uploadPhotos: (...args: unknown[]) => mockUpload(...args), deletePhoto: (...args: unknown[]) => mockDelete(...args) }));
jest.mock('@/lib/savePhoto', () => ({ savePhoto: (...args: unknown[]) => mockSave(...args) }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: (...args: unknown[]) => mockPick(...args) }));
jest.mock('@/lib/alert', () => ({ showAlert: (...args: unknown[]) => mockAlert(...args), confirmAction: (...args: unknown[]) => mockConfirm(...args) }));

beforeEach(() => {
  jest.clearAllMocks(); mockConfirm.mockResolvedValue(true); mockSave.mockResolvedValue(undefined);
  mockDelete.mockResolvedValue(undefined); mockPick.mockResolvedValue({ canceled: true });
  mockUpload.mockResolvedValue({ added: 1, failed: [] });
});
afterEach(async () => { await act(async () => {}); });

function layoutGrid() {
  const grid = screen.UNSAFE_getAllByType(View).find((node) => typeof node.props.onLayout === 'function');
  if (!grid) throw new Error('PhotoGrid layout view missing');
  fireEvent(grid, 'layout', { nativeEvent: { layout: { width: 500, height: 300, x: 0, y: 0 } } });
}

test('PHO-E1 load error offers retry; loading has no stale photo actions', () => {
  const reload = jest.fn();
  const view = render(<AlbumTab eventId="event" album={null} urls={{}} reload={reload} error="Failed to fetch" />);
  expect(screen.getByText("Couldn't load the photos")).toBeTruthy(); expect(screen.getByText(/Check your connection/)).toBeTruthy();
  fireEvent.press(screen.getByText('Try again')); expect(reload).toHaveBeenCalledTimes(1);
  view.rerender(<AlbumTab eventId="event" album={null} urls={{}} reload={reload} />);
  expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy(); expect(screen.queryByText('Add')).toBeNull();
});

test.each([
  ['PHO-E13 invited', { can_add: false }, 'Only people going can add photos'],
  ['PHO-E14 absent', { can_add: false }, 'Only people going can add photos'],
  ['PHO-E6 personal limit', { my_count: 30 }, "You've added all the photos you can"],
  ['PHO-E5 album limit', { per_event: 1 }, "You've added all the photos you can"],
  ['PHO-E4 closed', { can_add: false, closes_at: '2020-01-02T00:00:00Z' }, /Closed/],
] as const)('%s hides Add but keeps the album', (_, change, status) => {
  render(<AlbumTab eventId="event" album={{ ...album, ...change }} urls={urls} reload={jest.fn()} />);
  expect(screen.getByText(status)).toBeTruthy(); expect(screen.queryByText('Add')).toBeNull(); expect(screen.getByText('1 photo')).toBeTruthy();
});

test('PHO-H1 canceled selection uploads nothing; accepted selection respects available room', async () => {
  const reload = jest.fn();
  render(<AlbumTab eventId="event" album={{ ...album, per_person: 2 }} urls={urls} reload={reload} />);
  fireEvent.press(screen.getByText('Add')); await waitFor(() => expect(mockPick).toHaveBeenCalledTimes(1));
  expect(mockUpload).not.toHaveBeenCalled();
  const picked = [{ uri: 'file:first.jpg' }, { uri: 'file:second.jpg' }];
  mockPick.mockResolvedValue({ canceled: false, assets: picked });
  fireEvent.press(screen.getByText('Add')); await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  expect(mockPick).toHaveBeenLastCalledWith(expect.objectContaining({ selectionLimit: 1, allowsMultipleSelection: true }));
  expect(mockUpload).toHaveBeenCalledWith('event', 'guest', [picked[0]], expect.any(Function));
});

test('PHO-E2 / PHO-E15 partial failures retry only failed assets up to the remaining room', async () => {
  const failed = [{ asset: { uri: 'file:failed-1.jpg' }, message: 'Synthetic upload failed' }, { asset: { uri: 'file:failed-2.jpg' }, message: 'Synthetic upload failed' }];
  mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:ok.jpg' }, ...failed.map((f) => f.asset)] });
  mockUpload.mockResolvedValueOnce({ added: 1, failed }); const reload = jest.fn();
  const view = render(<AlbumTab eventId="event" album={{ ...album, my_count: 0, per_person: 3 }} urls={urls} reload={reload} />);
  fireEvent.press(screen.getByText('Add')); await waitFor(() => expect(screen.getByText(/2 photos didn't upload/)).toBeTruthy());
  view.rerender(<AlbumTab eventId="event" album={{ ...album, my_count: 2, per_person: 3 }} urls={urls} reload={reload} />);
  fireEvent.press(screen.getByText('Try again')); await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
  expect(mockUpload.mock.calls[1][2]).toEqual([failed[0].asset]); expect(screen.queryByText(/didn't upload/)).toBeNull();
});

test('PHO-E11 missing signed thumbnails remain tappable placeholders', () => {
  const onOpen = jest.fn(); render(<PhotoGrid photos={[photo, { ...photo, id: 'photo-2', uploader_name: null }]} urls={{}} columns={3} onOpen={onOpen} />);
  expect(screen.queryByLabelText('Photo from Ava Guest')).toBeNull(); layoutGrid();
  fireEvent.press(screen.getByLabelText('Photo from a guest')); expect(onOpen).toHaveBeenCalledWith(1);
});

test('PHO-H3 / PHO-H5 save and delete use the selected photo, and cancellation preserves it', async () => {
  const reload = jest.fn(); render(<AlbumTab eventId="event" album={album} urls={urls} reload={reload} />); layoutGrid();
  fireEvent.press(screen.getByLabelText('Photo from Ava Guest')); fireEvent.press(screen.getByLabelText('Save photo'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledWith(urls[photo.path], 'wya-photo-1.jpg'));
  if (Platform.OS !== 'web') await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Saved', 'The photo is in your library.'));
  mockConfirm.mockResolvedValueOnce(false); fireEvent.press(screen.getByLabelText('More')); fireEvent.press(screen.getByLabelText('Delete photo'));
  await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1)); expect(mockDelete).not.toHaveBeenCalled();
  await act(async () => {}); fireEvent.press(screen.getByLabelText('More')); fireEvent.press(screen.getByLabelText('Delete photo'));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(photo.id)); expect(reload).toHaveBeenCalledTimes(1);
});

test('PHO-E9 / PHO-E20 save failure and refused deletion show messages and keep the album', async () => {
  mockSave.mockRejectedValue(new Error('Synthetic expired link')); mockDelete.mockRejectedValue(new Error('Photo not found'));
  const reload = jest.fn(); render(<AlbumTab eventId="event" album={album} urls={{}} reload={reload} />); layoutGrid();
  fireEvent.press(screen.getByLabelText('Photo from Ava Guest')); fireEvent.press(screen.getByLabelText('Save photo'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Could not save', 'Synthetic expired link'));
  fireEvent.press(screen.getByLabelText('More')); fireEvent.press(screen.getByLabelText('Delete photo')); await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Could not delete', 'Photo not found'));
  expect(reload).not.toHaveBeenCalled();
});

test('PHO-E9 an offline save says so in plain words, not the raw error', async () => {
  mockSave.mockRejectedValue(new TypeError('Network request failed'));
  render(<AlbumTab eventId="event" album={album} urls={urls} reload={jest.fn()} />); layoutGrid();
  fireEvent.press(screen.getByLabelText('Photo from Ava Guest')); fireEvent.press(screen.getByLabelText('Save photo'));
  await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Could not save', "Can't reach wya right now. Check your connection and try again."));
});

test('PHO-E19 viewer stays on the current photo on insert, clamps after delete and closes when empty', () => {
  const second = { ...photo, id: 'photo-2', uploader_name: 'Ben Guest' }; const onClose = jest.fn();
  const props = { urls, startIndex: 0, onClose, canDelete: () => false, onSave: jest.fn(), onDelete: jest.fn() };
  const view = render(<PhotoViewer {...props} photos={[photo, second]} />);
  expect(screen.queryByLabelText('Previous photo')).toBeNull(); fireEvent.press(screen.getByLabelText('Next photo'));
  expect(screen.getByText('Ben Guest')).toBeTruthy(); expect(screen.queryByLabelText('Next photo')).toBeNull();
  view.rerender(<PhotoViewer {...props} photos={[{ ...photo, id: 'new' }, photo, second]} />);
  expect(screen.getByText(/3 of 3/)).toBeTruthy();
  view.rerender(<PhotoViewer {...props} photos={[photo]} />); expect(screen.getByText(/1 of 1/)).toBeTruthy();
  expect(screen.queryByLabelText('More')).toBeNull(); expect(screen.queryByLabelText('Delete photo')).toBeNull(); view.rerender(<PhotoViewer {...props} photos={[]} />); expect(onClose).toHaveBeenCalled();
});

test('PHO-H1 upload progress hides Add until the upload finishes', async () => {
  let finish: ((result: { added: number; failed: [] }) => void) | undefined;
  mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:1.jpg' }, { uri: 'file:2.jpg' }] });
  mockUpload.mockImplementation((_event: string, _user: string, _assets: unknown[], progress: (done: number, total: number) => void) => {
    progress(1, 2); return new Promise((resolve) => { finish = resolve; });
  });
  render(<AlbumTab eventId="event" album={album} urls={urls} reload={jest.fn()} />);
  fireEvent.press(screen.getByText('Add')); await screen.findByText('Uploading 2 of 2…'); expect(screen.queryByText('Add')).toBeNull();
  await act(async () => { finish?.({ added: 2, failed: [] }); });
  expect(screen.queryByText(/Uploading/)).toBeNull(); expect(screen.getByText('Add')).toBeTruthy();
});

test('PHO-E19 busy save prevents a second save and closing calls the parent', async () => {
  let finish: (() => void) | undefined;
  const onSave = jest.fn(() => new Promise<void>((resolve) => { finish = resolve; })); const onClose = jest.fn();
  render(<PhotoViewer photos={[photo]} urls={urls} startIndex={0} onClose={onClose} canDelete={() => false} onSave={onSave} onDelete={jest.fn()} />);
  fireEvent.press(screen.getByLabelText('Save photo')); expect(screen.getByLabelText('Save photo')).toBeDisabled();
  fireEvent.press(screen.getByLabelText('Save photo')); expect(onSave).toHaveBeenCalledTimes(1);
  await act(async () => { finish?.(); }); expect(screen.getByLabelText('Save photo')).toBeEnabled();
  fireEvent.press(screen.getByLabelText('Close photo')); expect(onClose).toHaveBeenCalledTimes(1);
});

test.each([false, true])('PHO-E4 empty album closed=%s explains whether photos can still arrive', (closed) => {
  render(<AlbumTab eventId="event" album={{ ...album, photos: [], can_add: !closed, closes_at: closed ? '2020-01-02T00:00:00Z' : album.closes_at }} urls={{}} reload={jest.fn()} />);
  expect(screen.getByText(closed ? 'No photos were added' : 'No photos yet')).toBeTruthy();
  expect(screen.queryByText('Add photos') != null).toBe(!closed);
});

test('PHO-H9 Save all saves every photo, and the header says how many people added them', async () => {
  const second = { ...photo, id: 'photo-2', user_id: 'other', path: 'event/other/photo-2.jpg' };
  render(<AlbumTab eventId="event" album={{ ...album, photos: [photo, second] }} urls={{ ...urls, [second.path]: 'https://example.test/2.jpg' }} reload={jest.fn()} />);
  expect(screen.getByText('from 2 people')).toBeTruthy();
  fireEvent.press(screen.getByText('Save all'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
  expect(mockSave).toHaveBeenLastCalledWith('https://example.test/2.jpg', 'wya-photo-2.jpg');
});

test('PHO-E23 only the uploader or the host is offered Delete, under More', () => {
  const props = { urls, startIndex: 0, onClose: jest.fn(), onSave: jest.fn(), onDelete: jest.fn(), photos: [photo] };
  const view = render(<PhotoViewer {...props} canDelete={(p) => canDelete(album, p, 'someone-else')} />);
  expect(screen.queryByLabelText('More')).toBeNull();
  view.rerender(<PhotoViewer {...props} canDelete={(p) => canDelete(album, p, photo.user_id)} />);
  expect(screen.queryByLabelText('Delete photo')).toBeNull();
  fireEvent.press(screen.getByLabelText('More'));
  expect(screen.getByLabelText('Delete photo')).toBeTruthy();
  view.rerender(<PhotoViewer {...props} canDelete={(p) => canDelete({ ...album, is_host: true }, p, 'host')} />);
  expect(screen.getByLabelText('More')).toBeTruthy();
});

test('PHO-H10 (M16) a short pull settles back and a longer one or a flick dismisses', () => {
  expect(dismisses(60, 100)).toBe(false);
  expect(dismisses(160, 0)).toBe(true);
  expect(dismisses(60, 1200)).toBe(true);
  expect(dismisses(10, 2000)).toBe(false);
});
