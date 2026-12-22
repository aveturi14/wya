import AlbumTab from '@/components/album/AlbumTab';
import { eventTheme } from '@/constants/eventThemes';
import { useAlbum } from '@/hooks/useAlbum';

/** The Photos tab. Mounted only for people who may see the album (never a declined or waiting guest). */
export default function PhotosTab({ eventId, theme }: { eventId: string; theme: string }) {
  const { album, urls, reload, error } = useAlbum(eventId, true);
  const t = eventTheme(theme);
  return <AlbumTab eventId={eventId} album={album} urls={urls} reload={reload} error={error} accent={{ bg: t.a, fg: t.ink }} />;
}
