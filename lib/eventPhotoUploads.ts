import type { ImagePickerAsset } from 'expo-image-picker';

export type EventPhoto = { url: string; asset?: ImagePickerAsset };
type RemovePhotos = (urls: string[]) => Promise<void>;

export async function uploadEventPhotos(
  photos: EventPhoto[],
  upload: (asset: ImagePickerAsset, index: number) => Promise<string>,
  remove: RemovePhotos,
) {
  const urls: string[] = [];
  const uploaded: string[] = [];
  try {
    for (const [index, photo] of photos.entries()) {
      const url = photo.asset ? await upload(photo.asset, index) : photo.url;
      urls.push(url);
      if (photo.asset) uploaded.push(url);
    }
  } catch (error) {
    await remove(uploaded).catch(() => {});
    throw error;
  }
  return { urls, uploaded };
}

export async function discardRefusedEventPhotos(error: unknown, uploaded: string[], remove: RemovePhotos) {
  // shortcut: keep unknown outcomes to protect committed photos; reconcile saved URLs before reclaiming them.
  if (error && typeof error === 'object' && 'details' in error && 'hint' in error
      && 'code' in error && typeof error.code === 'string'
      && (error.code === 'PGRST202' || (/^[0-9A-Z]{5}$/.test(error.code)
        && !error.code.startsWith('08') && error.code !== '40003'))) {
    await remove(uploaded).catch(() => {});
  }
}
