import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import IconButton from '@/components/ui/IconButton';
import PressableScale from '@/components/ui/PressableScale';
import Screen, { MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import TabScreen from '@/components/ui/TabScreen';
import { eventTheme } from '@/constants/eventThemes';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useMyAlbums } from '@/hooks/useMyAlbums';
import { AlbumSummary, SignedUrls } from '@/lib/album';
import { friendlyError } from '@/lib/errors';
import { format } from 'date-fns';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';

/**
 * Every album you can see, newest event first; tap one to open its Photos tab.
 * Phones: the newest big, then pairs. Desktop: three per row.
 */
export default function PhotosScreen() {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { isWide } = useLayout();
  usePageTitle('Photos');
  const { albums, urls, loading, error: loadError, reload } = useMyAlbums();
  const [refreshing, setRefreshing] = useState(false);

  if (loading) return <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;

  const open = (a: AlbumSummary) => router.push({ pathname: '/event/[id]', params: { id: a.event_id, tab: 'photos' } });
  const cols = isWide ? 3 : 2;
  const big = isWide ? [] : albums.slice(0, 1);
  const rest = albums.slice(big.length);
  const rows: AlbumSummary[][] = [];
  for (let i = 0; i < rest.length; i += cols) rows.push(rest.slice(i, i + cols));
  const card = (a: AlbumSummary, wide: boolean) => <AlbumCard key={a.event_id} album={a} urls={urls} wide={wide} onPress={() => open(a)} />;

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'));

  return (
    <TabScreen
      withTabBar={false}
      maxWidth={isWide ? MAX_WIDE_CONTENT_WIDTH : undefined}
      contentContainerStyle={[styles.content, isWide && styles.contentWide]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); reload().finally(() => setRefreshing(false)); }} tintColor={theme.colors.textSecondary} />}
    >
      <View style={styles.header}>
        {/* Phones have no bar here; desktop keeps the top bar */}
        {!isWide && <IconButton icon="chevron-back" label="Back" onPress={goBack} />}
        <Text style={theme.type.title} accessibilityRole="header">{isWide ? 'Photos' : 'Albums'}</Text>
      </View>

      {loadError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your albums"
          body={friendlyError(loadError)}
          action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={() => void reload()} />}
        />
      ) : albums.length === 0 ? (
        <EmptyState
          icon="images-outline"
          title="No albums yet"
          body="Once an event starts, everyone going can add photos. Every album you're part of shows up here."
        />
      ) : (
        <>
          {big.map((a) => card(a, true))}
          {rows.map((row, r) => (
            <View key={r} style={styles.gridRow}>
              {row.map((a) => <View key={a.event_id} style={styles.gridItem}>{card(a, isWide)}</View>)}
              {/* Keep the last row's albums the same width as the rest */}
              {Array.from({ length: cols - row.length }, (_, i) => <View key={`pad${i}`} style={styles.gridItem} />)}
            </View>
          ))}
        </>
      )}
    </TabScreen>
  );
}

// `wide`: one big photo beside two small ones, name and date on one line. Otherwise a square: one over two.
function AlbumCard({ album, urls, wide, onPress }: { album: AlbumSummary; urls: SignedUrls; wide: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const count = album.photo_count === 1 ? '1 photo' : `${album.photo_count} photos`;
  const meta = `${count} · ${format(new Date(album.starts_at), 'd MMM')}`;
  return (
    <PressableScale onPress={onPress} scaleTo={0.98} style={styles.album} accessibilityLabel={`${album.title}, ${meta}`}>
      <Mosaic album={album} urls={urls} wide={wide} />
      <View style={wide ? styles.line : undefined}>
        <Text style={[theme.type.value, styles.title]} numberOfLines={1}>{album.title}</Text>
        <Text style={theme.type.caption} numberOfLines={1}>{meta}</Text>
      </View>
    </PressableScale>
  );
}

/** The newest three thumbnails; empty tiles take the event's colours, and an album with no photos shows its cover. */
function Mosaic({ album, urls, wide }: { album: AlbumSummary; urls: SignedUrls; wide: boolean }) {
  const styles = useStyles();
  const box = [styles.mosaic, { aspectRatio: wide ? 1.6 : 1, flexDirection: wide ? 'row' as const : 'column' as const }];
  if (album.photo_count === 0 && album.cover_image) {
    return <View style={box}><Image source={{ uri: album.cover_image }} style={styles.fill} contentFit="cover" /></View>;
  }
  const t = eventTheme(album.theme);
  const tile = (i: number, flex = 1) => {
    const path = album.thumb_paths[i];
    return (
      <View style={[styles.tile, { flex, backgroundColor: i % 2 ? t.b : t.a }]}>
        {path && urls[path] && <Image source={{ uri: urls[path] }} style={styles.fill} contentFit="cover" transition={150} />}
      </View>
    );
  };
  return (
    <View style={box}>
      {tile(0, wide ? 2 : 1)}
      <View style={[styles.rest, { flexDirection: wide ? 'column' : 'row' }]}>
        {tile(1)}
        {tile(2)}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  center: { justifyContent: 'center', alignItems: 'center' },
  // Phones: TabScreen sets the top and bottom padding (safe area, floating bar)
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  contentWide: { paddingHorizontal: Space.xxl, paddingTop: 0, gap: Space.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  gridRow: { flexDirection: 'row', gap: Space.md },
  gridItem: { flex: 1, minWidth: 0 },
  album: { gap: Space.sm },
  line: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Space.sm },
  title: { fontFamily: Fonts.bodySemiBold, flexShrink: 1 },
  mosaic: { gap: 3, borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: t.colors.surfaceAlt },
  rest: { flex: 1, gap: 3 },
  tile: { overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
}));
