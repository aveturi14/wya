import { uploadFile, uploadImage, uploadImageToPath } from '@/lib/upload';
import type { ImagePickerAsset } from 'expo-image-picker';

const mockUpload = jest.fn();
const mockPublicUrl = jest.fn();
const mockShrink = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { storage: { from: () => ({ upload: (...a: unknown[]) => mockUpload(...a), getPublicUrl: (...a: unknown[]) => mockPublicUrl(...a) }) } } }));
jest.mock('@/lib/album', () => ({ shrink: (...a: unknown[]) => mockShrink(...a) }));
jest.mock('@/lib/readFile', () => ({ readFileBytes: async () => new ArrayBuffer(3) }));

const asset = { uri: 'blob:http://x/1', width: 1, height: 1 } as ImagePickerAsset;
beforeEach(() => {
  [mockUpload, mockPublicUrl, mockShrink].forEach((m) => m.mockReset());
  mockShrink.mockResolvedValue({ uri: 'file:///small.jpg' });
  mockUpload.mockResolvedValue({ data: { path: 'stored/path.jpg' }, error: null });
  mockPublicUrl.mockReturnValue({ data: { publicUrl: 'https://cdn.test/stored/path.jpg' } });
});

test('ACC-E1 a refused avatar upload (for example over 5 MB) throws so the screen can say so', async () => {
  mockUpload.mockResolvedValue({ data: null, error: { message: 'The object exceeded the maximum allowed size' } });
  await expect(uploadFile('avatars', 'u1/a.jpg', 'blob:x', 'image/jpeg')).rejects.toEqual({ message: 'The object exceeded the maximum allowed size' });
});

test('ACC-E1 images are re-encoded as a smaller JPEG before upload, whatever the picked file was', async () => {
  const stored = await uploadImageToPath('event-images', 'covers/u1/c1', { ...asset, mimeType: 'image/png' } as ImagePickerAsset);
  expect(mockShrink).toHaveBeenCalledWith('blob:http://x/1', 2000, 0.8);
  expect(mockUpload).toHaveBeenCalledWith('covers/u1/c1.jpg', expect.any(ArrayBuffer), { contentType: 'image/jpeg', upsert: false });
  expect(stored).toBe('stored/path.jpg');
});

test('ACC-E1 an avatar keeps its fixed name and overwrites in place', async () => {
  const url = await uploadImage('avatars', 'u1/avatar.jpg', asset, { fixedName: true });
  expect(mockUpload).toHaveBeenCalledWith('u1/avatar.jpg', expect.any(ArrayBuffer), { contentType: 'image/jpeg', upsert: true });
  expect(url).toBe('https://cdn.test/stored/path.jpg');
});

test('CRT-E10 an event photo whose upload fails throws and gives no URL', async () => {
  mockUpload.mockResolvedValue({ data: null, error: { message: 'down' } });
  await expect(uploadImage('event-images', 'covers/u1/c1', asset)).rejects.toEqual({ message: 'down' });
  expect(mockPublicUrl).not.toHaveBeenCalled();
});
