import PressableScale from '@/components/ui/PressableScale';
import { Radius, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { AlbumSummary, signPaths, SignedUrls } from '@/lib/album';
import { supabase } from '@/lib/supabase';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

const SHOWN = 4;

type Shot = { path: string; eventId: string; title: string };

/**
 * Home's "Recent photos" (07-home-money): Photos left the phone bar, so this strip and
 * "See all" are how albums stay one tap away. "See all" is always there, even with no
 * photos or when the read fails: it opens the Photos page, which says what's wrong.
 */
export default function RecentPhotos({ onSeeAll, onOpenAlbum }: { onSeeAll: () => void; onOpenAlbum: (eventId: string) => void }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [shots, setShots] = useState<Shot[]>([]);
  const [urls, setUrls] = useState<SignedUrls>({});

  useFocusEffect(useCallback(() => {
    let live = true;
    (async () => {
      const { data, error } = await supabase.rpc('get_my_albums');
      if (!live) return;
      if (error) { setShots([]); return; }
      // Albums come newest event first; take each one's newest thumbnails in turn
      const picked: Shot[] = ((data ?? []) as AlbumSummary[])
        .flatMap((a) => a.thumb_paths.map((path) => ({ path, eventId: a.event_id, title: a.title })))
        .slice(0, SHOWN);
      if (picked.length === 0) { setShots([]); return; }
      try {
        const signed = await signPaths(picked.map((s) => s.path));
        if (!live) return;
        setUrls(signed);
        setShots(picked);
      } catch { if (live) setShots([]); } // links retried on the next focus; "See all" still works
    })();
    return () => { live = false; };
  }, []));

  return (
    <View style={{ gap: Space.sm }}>
      <View style={styles.head}>
        <Text style={theme.type.label} accessibilityRole="header">Recent photos</Text>
        <PressableScale haptic={false} onPress={onSeeAll} style={styles.seeAll} accessibilityRole="button" accessibilityLabel="See all photos">
          <Text style={[theme.type.bodySecondary, { fontWeight: '600' }]}>See all</Text>
        </PressableScale>
      </View>
      {shots.length > 0 && (
        <View style={styles.strip}>
          {shots.map((s) => (
            <PressableScale key={s.path} haptic={false} onPress={() => onOpenAlbum(s.eventId)} style={styles.tile} accessibilityRole="button" accessibilityLabel={`Photo from ${s.title}`}>
              {urls[s.path] ? <Image source={{ uri: urls[s.path] }} style={styles.fill} contentFit="cover" transition={150} /> : null}
            </PressableScale>
          ))}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // 44pt tall so it's an easy target
  seeAll: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  strip: { flexDirection: 'row', gap: Space.sm },
  tile: { flex: 1, aspectRatio: 1, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: t.colors.surfaceAlt },
  fill: { width: '100%', height: '100%' },
}));
