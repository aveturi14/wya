import AlbumTab from '@/components/album/AlbumTab';
import { useAlbum } from '@/hooks/useAlbum';
import type { Safety } from '@/hooks/useSafety';

/** The Photos tab. Mounted only for people who may see the album (never a declined or waiting guest). */
export default function PhotosTab({ eventId, safety }: { eventId: string; safety: Safety }) {
  const { album, urls, reload, error } = useAlbum(eventId, true);
  return <AlbumTab safety={safety} eventId={eventId} album={album} urls={urls} reload={reload} error={error} />;
}
