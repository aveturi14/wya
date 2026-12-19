import PressableScale from '@/components/ui/PressableScale';
import { Radius, Space } from '@/constants/theme';
import { useMyAlbums } from '@/hooks/useMyAlbums';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Image } from 'expo-image';
import { Text, View } from 'react-native';

/**
 * Home's "Recent photos" (K1, D5): Photos left the phone bar, so this strip and
 * "See all" keep albums one tap away. Only drawn when there are photos to show;
 * You → Albums is the way in otherwise.
 */
export default function RecentPhotos({ count = 4, onSeeAll, onOpenAlbum }: {
  count?: number;
  onSeeAll: () => void;
  onOpenAlbum: (eventId: string) => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { albums, urls } = useMyAlbums();
  // Albums come newest event first; take each one's newest thumbnails in turn
  const shots = albums
    .flatMap((a) => a.thumb_paths.map((path) => ({ path, eventId: a.event_id, title: a.title })))
    .filter((s) => urls[s.path])
    .slice(0, count);
  if (shots.length === 0) return null;

  return (
    <View style={{ gap: Space.sm }}>
      <View style={styles.head}>
        <Text style={theme.type.label} accessibilityRole="header">Recent photos</Text>
        <PressableScale haptic={false} onPress={onSeeAll} style={styles.seeAll} accessibilityRole="button" accessibilityLabel="See all photos">
          <Text style={theme.type.caption}>See all</Text>
        </PressableScale>
      </View>
      <View style={styles.strip}>
        {shots.map((s) => (
          <PressableScale key={s.path} haptic={false} onPress={() => onOpenAlbum(s.eventId)} style={styles.tile} accessibilityRole="button" accessibilityLabel={`Photo from ${s.title}`}>
            <Image source={{ uri: urls[s.path] }} style={styles.fill} contentFit="cover" transition={150} />
          </PressableScale>
        ))}
        {/* Keep tiles the same size when there are fewer photos than slots */}
        {Array.from({ length: count - shots.length }, (_, i) => <View key={`pad${i}`} style={styles.pad} />)}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // 44pt tall so it's an easy target
  seeAll: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  strip: { flexDirection: 'row', gap: Space.sm },
  tile: { flex: 1, aspectRatio: 1, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: t.colors.surfaceAlt },
  pad: { flex: 1 },
  fill: { width: '100%', height: '100%' },
}));
