import AlbumTab from '@/components/album/AlbumTab';
import { useAlbum } from '@/hooks/useAlbum';

/** The Photos tab. Mounted only for people who may see the album (never a declined or waiting guest). */
export default function PhotosTab({ eventId }: { eventId: string }) {
  const { album, urls, reload, error } = useAlbum(eventId, true);
  return <AlbumTab eventId={eventId} album={album} urls={urls} reload={reload} error={error} />;
}
