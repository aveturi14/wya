import { albumClosed, albumOpen, canDelete, deleteEvent, deletePhoto, shrink, signPaths, signUrls, uploadPhotos } from '@/lib/album';
import { album, photo } from '@/tests/components/support/fixtures';
import type { ImagePickerAsset } from 'expo-image-picker';

const mockRpc = jest.fn();
const mockRemove = jest.fn();
const mockSigned = jest.fn();
const mockUploadFile = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...a: unknown[]) => mockRpc(...a), storage: { from: () => ({ remove: (...a: unknown[]) => mockRemove(...a), createSignedUrls: (...a: unknown[]) => mockSigned(...a) }) } },
}));
jest.mock('@/lib/upload', () => ({ uploadFile: (...a: unknown[]) => mockUploadFile(...a) }));
let mockId = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockId}` }));
// A fake image manipulator: renders to the size we set, records resizes, saves a fake JPEG
const mockImage = { width: 4000, height: 3000 };
const mockResize = jest.fn();
const mockSave = jest.fn();
jest.mock('expo-image-manipulator', () => {
  const chain = (img: { width: number; height: number }): unknown => ({
    resize: (...a: unknown[]) => { mockResize(...a); return chain({ width: 1, height: 1 }); },
    renderAsync: async () => ({ ...img, saveAsync: (...a: unknown[]) => mockSave(...a) }),
  });
  return { ImageManipulator: { manipulate: (src: unknown) => chain(typeof src === 'string' ? mockImage : (src as { width: number; height: number })) }, SaveFormat: { JPEG: 'jpeg' } };
});

const asset = (n: number) => ({ uri: `file:///p${n}.heic`, width: 1, height: 1 }) as ImagePickerAsset;

beforeEach(() => {
  [mockRpc, mockRemove, mockSigned, mockUploadFile, mockResize, mockSave].forEach((m) => m.mockReset());
  mockRemove.mockResolvedValue({});
  mockSave.mockResolvedValue({ uri: 'file:///out.jpg', width: 2560, height: 1920 });
  mockUploadFile.mockResolvedValue('ok');
  Object.assign(mockImage, { width: 4000, height: 3000 });
});

test('PHO-E4 an album opens at its start and closes at its end time', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-06-01T00:00:00Z'));
  try {
    expect(albumOpen({ ...album, opens_at: '2026-05-31T00:00:00Z' })).toBe(true);
    expect(albumOpen({ ...album, opens_at: '2026-06-02T00:00:00Z' })).toBe(false);
    expect(albumClosed({ ...album, closes_at: '2026-06-01T00:00:00Z' })).toBe(true);
    expect(albumClosed({ ...album, closes_at: '2026-06-01T00:00:01Z' })).toBe(false);
  } finally { jest.useRealTimers(); }
});

test('PHO-H3 the host can delete anyone\'s photo; a guest only their own', () => {
  expect(canDelete({ ...album, is_host: true }, photo, 'someone-else')).toBe(true);
  expect(canDelete({ ...album, is_host: false }, photo, photo.user_id)).toBe(true);
  expect(canDelete({ ...album, is_host: false }, photo, 'someone-else')).toBe(false);
  expect(canDelete({ ...album, is_host: false }, photo, undefined)).toBe(false);
});

test('PHO-H3 deleting a photo removes the row, then every file it returns', async () => {
  mockRpc.mockResolvedValue({ data: [{ path: 'a.jpg', thumb_path: 'a_t.jpg' }, { path: 'b.jpg', thumb_path: 'b_t.jpg' }], error: null });
  await deletePhoto('p1');
  expect(mockRpc).toHaveBeenCalledWith('delete_photo', { p_photo_id: 'p1' });
  expect(mockRemove).toHaveBeenCalledWith(['a.jpg', 'a_t.jpg', 'b.jpg', 'b_t.jpg']);
});

test('PHO-E7 a refused delete throws and removes no files', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'Photo not found' } });
  await expect(deletePhoto('p1')).rejects.toEqual({ message: 'Photo not found' });
  expect(mockRemove).not.toHaveBeenCalled();
});

// No flow ID: event deletion is EVT-* and this is only its file cleanup
test('deleting an event removes album files 100 at a time and ignores cleanup failures', async () => {
  mockRpc.mockResolvedValue({ data: Array.from({ length: 250 }, (_, i) => `f${i}.jpg`), error: null });
  mockRemove.mockRejectedValue(new Error('network'));
  await expect(deleteEvent('e1')).resolves.toBeUndefined();
  expect(mockRemove.mock.calls.map((c) => c[0].length)).toEqual([100, 100, 50]);
});

test('PHO-E2 shrink only resizes a photo bigger than the long edge, on its long side', async () => {
  await shrink('file:///a.jpg', 2560, 0.85);
  expect(mockResize).toHaveBeenCalledWith({ width: 2560 });
  mockResize.mockClear();
  Object.assign(mockImage, { width: 3000, height: 4000 });
  await shrink('file:///a.jpg', 2560, 0.85);
  expect(mockResize).toHaveBeenCalledWith({ height: 2560 });
  mockResize.mockClear();
  Object.assign(mockImage, { width: 800, height: 600 });
  await shrink('file:///a.jpg', 2560, 0.85);
  expect(mockResize).not.toHaveBeenCalled();
  expect(mockSave).toHaveBeenLastCalledWith({ format: 'jpeg', compress: 0.85 });
});

test('PHO-H1 uploading registers each photo with add_photo and reports progress', async () => {
  mockRpc.mockResolvedValue({ error: null });
  const progress = jest.fn();
  const result = await uploadPhotos('e1', 'u1', [asset(1), asset(2)], progress);
  expect(result).toEqual({ added: 2, failed: [] });
  expect(mockUploadFile).toHaveBeenCalledTimes(4);
  expect(mockUploadFile.mock.calls[0].slice(0, 2)).toEqual(['album', expect.stringMatching(/^e1\/u1\/id-\d+\.jpg$/)]);
  expect(mockRpc).toHaveBeenCalledWith('add_photo', expect.objectContaining({ p_event_id: 'e1', p_width: 2560, p_height: 1920 }));
  expect(progress.mock.calls.map((c) => c[0])).toEqual([0, 1, 2]);
});

test('PHO-E2 one failed photo cleans up its files and the rest carry on', async () => {
  mockRpc.mockResolvedValueOnce({ error: { message: 'bad' } }).mockResolvedValueOnce({ error: null });
  const result = await uploadPhotos('e1', 'u1', [asset(1), asset(2)], jest.fn());
  expect(result.added).toBe(1);
  expect(result.failed).toHaveLength(1);
  expect(result.failed[0].asset.uri).toBe('file:///p1.heic');
  expect(mockRemove).toHaveBeenCalledTimes(1);
  expect(mockRemove.mock.calls[0][0]).toHaveLength(2);
});

test.each([['PHO-E5', 'ALBUM_FULL'], ['PHO-E6', 'YOUR_LIMIT']])('%s %s stops the batch and fails every photo left', async (_id, code) => {
  mockRpc.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: code } });
  const result = await uploadPhotos('e1', 'u1', [asset(1), asset(2), asset(3), asset(4)], jest.fn());
  expect(result.added).toBe(1);
  expect(result.failed.map((f) => f.asset.uri)).toEqual(['file:///p2.heic', 'file:///p3.heic', 'file:///p4.heic']);
  expect(mockRpc).toHaveBeenCalledTimes(2);
});

// No flow ID: link reuse is a performance rule (stops images flashing and re-downloading)
test('signed links are reused while fresh and only missing paths are requested', async () => {
  mockSigned.mockImplementation(async (paths: string[]) => ({ data: paths.map((p) => ({ path: p, signedUrl: `https://s/${p}` })), error: null }));
  expect(await signPaths(['x1.jpg', 'x2.jpg'])).toEqual({ 'x1.jpg': 'https://s/x1.jpg', 'x2.jpg': 'https://s/x2.jpg' });
  await signPaths(['x1.jpg', 'x3.jpg']);
  expect(mockSigned).toHaveBeenCalledTimes(2);
  expect(mockSigned.mock.calls[1][0]).toEqual(['x3.jpg']);
  await signPaths(['x1.jpg']);
  expect(mockSigned).toHaveBeenCalledTimes(2);
});

test('signed links: a failed request throws, and signUrls asks for thumb and full paths together', async () => {
  mockSigned.mockResolvedValue({ data: null, error: { message: 'nope' } });
  await expect(signUrls([{ ...photo, path: 'y.jpg', thumb_path: 'y_t.jpg' }])).rejects.toEqual({ message: 'nope' });
  expect(mockSigned.mock.calls[0][0]).toEqual(['y_t.jpg', 'y.jpg']);
});
