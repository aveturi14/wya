import { shrink } from '@/lib/album';
import { readFileBytes } from '@/lib/readFile';
import { supabase } from '@/lib/supabase';
import { ImagePickerAsset } from 'expo-image-picker';

export type Bucket = 'avatars' | 'event-images' | 'album' | 'receipts';

/** Reads a local file (a file:, blob: or data: URI) and stores it. Returns its storage path. Throws on failure. */
export async function uploadFile(bucket: Bucket, path: string, uri: string, contentType: string, { upsert = false } = {}) {
  const body = await readFileBytes(uri);
  const { data, error } = await supabase.storage.from(bucket).upload(path, body, { contentType, upsert });
  if (error) throw error;
  return data.path;
}

/**
 * Uploads a picked image to a public bucket and returns its public URL. Throws on failure.
 * `path` excludes the extension unless `fixedName` is set, in which case it is used as-is
 * (e.g. avatars, which are overwritten in place).
 */
export async function uploadImage(
  bucket: 'avatars' | 'event-images',
  path: string,
  asset: ImagePickerAsset,
  { fixedName = false } = {},
): Promise<string> {
  const stored = await uploadImageToPath(bucket, path, asset, { fixedName });
  return supabase.storage.from(bucket).getPublicUrl(stored).data.publicUrl;
}

/** Like `uploadImage`, but returns the stored path (for rows that keep a path, like chat images). */
export async function uploadImageToPath(
  bucket: 'avatars' | 'event-images',
  path: string,
  asset: ImagePickerAsset,
  { fixedName = false } = {},
): Promise<string> {
  // Re-encoded as a smaller JPEG: the buckets refuse big files and other types (#87)
  const photo = await shrink(asset.uri, 2000, 0.8);
  return uploadFile(bucket, fixedName ? path : `${path}.jpg`, photo.uri, 'image/jpeg', { upsert: fixedName });
}
