import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { friendlyError } from '@/lib/errors';
import { Radius, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLayout } from '@/hooks/useLayout';
import type { Safety } from '@/hooks/useSafety';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Album, albumClosed, albumOpen, canDelete, deletePhoto, Photo, SignedUrls, uploadPhotos, UploadResult } from '@/lib/album';
import { confirmAction, showAlert } from '@/lib/alert';
import { haptics } from '@/lib/haptics';
import { savePhoto } from '@/lib/savePhoto';
import { format } from 'date-fns';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import PhotoGrid from './PhotoGrid';
import PhotoViewer from './PhotoViewer';

const when = (iso: string) => format(new Date(iso), 'EEE d MMM, h:mm a');

/** The event's Photos tab: what you can do, Add photos with progress, the grid and the viewer. */
export default function AlbumTab({ eventId, album, urls, reload, error, safety }: {
  eventId: string;
  album: Album | null;
  urls: SignedUrls;
  reload: () => void;
  // Why the album didn't load, if it didn't
  error?: string | null;
  safety?: Safety; // report, hide and remove (#565)
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { user } = useAuth();
  const { isWide } = useLayout();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState<UploadResult['failed']>([]);
  const [viewing, setViewing] = useState<number | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  // Opened with "Show", keyed with why, so a new report covers it again
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const whyCovered = (p: Photo) =>
    safety?.reported('photo', p.id) ? 'You reported it' : safety?.isHidden(p.user_id) ? `From ${p.uploader_name ?? 'a guest'}` : null;
  const covered = (p: Photo) => {
    const why = whyCovered(p);
    return why && !revealed.has(`${p.id}:${why}`) ? why : null;
  };

  // Removed from photos by the host (R6c)
  if (safety?.off.photos) {
    return <EmptyState icon="images-outline" title="Photos are off for you" body={`${safety.hostName} turned off photos for you on this event. You still have the rest of it. Ask ${safety.hostName} if that seems wrong.`} />;
  }

  // Without the hidden and reported lists the photos can't be shown either
  const failure = (!album && error) || safety?.error;
  if (failure) {
    return (
      <EmptyState
        icon="cloud-offline-outline"
        title="Couldn't load the photos"
        body={friendlyError(failure)}
        action={<Button title="Try again" icon="refresh" variant="soft" onPress={() => { reload(); safety?.reload(); }} />}
      />
    );
  }
  if (!album || !user || (safety && !safety.loaded)) return <ActivityIndicator style={{ marginTop: Space.xxl }} color={theme.colors.textSecondary} />;

  const left = Math.max(0, Math.min(album.per_person - album.my_count, album.per_event - album.photos.length));
  const count = album.photos.length;

  const upload = async (assets: ImagePicker.ImagePickerAsset[]) => {
    setFailed([]);
    setProgress({ done: 0, total: assets.length });
    const result = await uploadPhotos(eventId, user.id, assets, (done, total) => setProgress({ done, total }));
    setProgress(null);
    setFailed(result.failed);
    if (result.added) haptics.success();
    reload();
  };

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: left, orderedSelection: true, quality: 1,
    });
    if (!result.canceled) upload(result.assets.slice(0, left));
  };

  const fileName = (p: Photo) => `wya-${p.id.slice(0, 8)}.jpg`;
  const uploaders = new Set(album.photos.map((p) => p.user_id)).size;
  const saveAll = async () => {
    setSavingAll(true);
    try {
      for (const p of album.photos.filter((x) => !covered(x))) await savePhoto(urls[p.path], fileName(p));
      if (Platform.OS !== 'web') { haptics.success(); showAlert('Saved', 'The photos are in your library.'); }
    } catch (e) { showAlert('Could not save', friendlyError(e)); }
    setSavingAll(false);
  };

  const status = album.can_add
    ? left > 0 ? `You can add ${left} more` : "You've added all the photos you can"
    : !albumOpen(album) ? `Opens ${when(album.opens_at)}`
    : albumClosed(album) ? `Closed ${when(album.closes_at)}. You can still view and save photos`
    : 'Only people going can add photos';

  return (
    <View style={{ gap: Space.lg }}>
      {/* Add sits up here as a small button, out of the way of the photos */}
      <View style={{ gap: Space.md }}>
        <View style={styles.head}>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={styles.counts}>
              <Text style={theme.type.sectionHeading}>{count === 1 ? '1 photo' : `${count} photos`}</Text>
              {uploaders > 1 && <Text style={theme.type.caption}>from {uploaders} people</Text>}
            </View>
            <Text style={theme.type.caption}>{status}</Text>
          </View>
          {count > 1 && <Button title="Save all" variant="ghost" size="sm" loading={savingAll} onPress={saveAll} />}
          {album.can_add && left > 0 && !progress && <Button title="Add" icon="camera-outline" size="sm" onPress={pick} />}
        </View>

        {progress && (
          <View style={{ gap: Space.sm }}>
            <Text style={theme.type.bodySecondary}>Uploading {Math.min(progress.done + 1, progress.total)} of {progress.total}…</Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${(progress.done / progress.total) * 100}%` }]} />
            </View>
          </View>
        )}

        {failed.length > 0 && (
          <View style={{ gap: Space.sm }}>
            <Text style={[theme.type.caption, { color: theme.colors.dangerText }]}>
              {failed.length === 1 ? "1 photo didn't upload" : `${failed.length} photos didn't upload`}: {failed[0].message}
            </Text>
            {album.can_add && left > 0 && (
              <Button title="Try again" variant="soft" size="sm" onPress={() => upload(failed.map((f) => f.asset).slice(0, left))} style={{ alignSelf: 'flex-start' }} />
            )}
          </View>
        )}
      </View>

      {count === 0 ? (
        <EmptyState
          icon="images-outline"
          title={albumClosed(album) ? 'No photos were added' : 'No photos yet'}
          body={
            albumClosed(album) ? 'The album is closed now.'
            : album.can_add ? 'Add the first ones: the venue, the night, the people. Everyone here sees them.'
            : 'Photos people add will show up here. Say I\'m in to add yours.'
          }
          action={album.can_add && left > 0 && !progress
            ? <Button title="Add photos" icon="images-outline" onPress={pick} style={{ alignSelf: 'stretch' }} />
            : undefined}
        />
      ) : (
        <PhotoGrid
          photos={album.photos}
          urls={urls}
          columns={isWide ? 5 : 3}
          covered={covered}
          onShow={(p) => setRevealed((prev) => new Set(prev).add(`${p.id}:${whyCovered(p)}`))}
          // The viewer holds only what isn't covered
          onOpen={(i) => setViewing(album.photos.filter((p) => !covered(p)).indexOf(album.photos[i]))}
        />
      )}

      <PhotoViewer
        photos={album.photos}
        safety={safety}
        isCovered={(p) => !!covered(p)}
        urls={urls}
        startIndex={viewing}
        onClose={() => setViewing(null)}
        canDelete={(p: Photo) => canDelete(album, p, user.id)}
        onDelete={async (p) => {
          if (!(await confirmAction('Delete this photo?', "It'll be removed for everyone.", 'Delete', true))) return;
          try { await deletePhoto(p.id); reload(); } catch (e) { showAlert('Could not delete', friendlyError(e)); }
        }}
        onSave={async (p) => {
          try {
            await savePhoto(urls[p.path], fileName(p));
            if (Platform.OS !== 'web') { haptics.success(); showAlert('Saved', 'The photo is in your library.'); }
          } catch (e) { showAlert('Could not save', friendlyError(e)); }
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  counts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: Space.sm },
  track: { height: 6, borderRadius: Radius.pill, backgroundColor: t.colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill, backgroundColor: t.colors.primary },
}));
