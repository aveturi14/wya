import { hidePerson, letBack, removeFrom, stopHiding } from '@/components/safety/actions';
import SafetySheet, { SafetyTarget } from '@/components/safety/SafetySheet';
import { Avatar } from '@/components/ui/Avatar';
import PressableScale from '@/components/ui/PressableScale';
import { Radius, Space, TOUCH } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import type { Safety } from '@/hooks/useSafety';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Photo, SignedUrls } from '@/lib/album';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Image } from 'expo-image';
import { useGalleryControls } from '@/hooks/useGalleryControls';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { ActivityIndicator, FlatList, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useDismissPull } from './useDismissPull';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Full-screen photos on black: swipe (or arrows on wide screens), pull down to close
 * (M16), who added it and when, Save, and ••• for report, hide, remove and delete.
 */
export default function PhotoViewer({ photos: all, safety, isCovered, urls, startIndex, onClose, canDelete, onDelete, onSave }: {
  photos: Photo[];
  safety?: Safety; // report, hide and remove (#565)
  isCovered?: (photo: Photo) => boolean; // left out of the viewer
  urls: SignedUrls;
  startIndex: number | null; // null = closed
  onClose: () => void;
  canDelete: (photo: Photo) => boolean;
  onDelete: (photo: Photo) => Promise<void>;
  onSave: (photo: Photo) => Promise<void>;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { isWide } = useLayout();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList<Photo>>(null);
  const [index, setIndex] = useState(startIndex ?? 0);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  // The photo whose ••• menu is open, so swiping away closes it
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const c = theme.colors;
  const [report, setReport] = useState<{ target: SafetyTarget; open: boolean } | null>(null);
  // The photo being reported stays put behind its own sheet
  const photos = all.filter((p) => !isCovered?.(p) || (report?.open && p.id === report.target.id));

  useEffect(() => { if (startIndex != null) setIndex(startIndex); }, [startIndex]);
  // New photos arrive at the front while the viewer is open: stay on the photo
  // being looked at instead of letting it shift. If it was deleted, stay at the
  // same position, clamped to the end.
  const shownId = useRef<string | null>(null);
  useEffect(() => {
    const at = shownId.current ? photos.findIndex((p) => p.id === shownId.current) : -1;
    const next = at >= 0 ? at : Math.min(index, photos.length - 1);
    if (next >= 0 && next !== index) {
      setIndex(next);
      list.current?.scrollToIndex({ index: next, animated: false });
    }
  }, [photos.map((p) => p.id).join()]);
  useEffect(() => { shownId.current = photos[index]?.id ?? null; }, [photos, index]);
  useEffect(() => { if (startIndex != null && photos.length === 0) onClose(); }, [photos.length, startIndex, onClose]);

  const photo = photos[Math.min(index, photos.length - 1)];
  const menu = !!photo && menuFor === photo.id;
  const go = useCallback((to: number) => {
    const next = Math.max(0, Math.min(photos.length - 1, to));
    list.current?.scrollToIndex({ index: next, animated: true });
    setIndex(next);
  }, [photos.length]);
  const near = [photos[index + 1], photos[index - 1], photos[index + 2]].map((p) => (p ? urls[p.path] : undefined));
  const { drag, showArrows } = useGalleryControls({ open: startIndex != null && !report?.open, index, count: photos.length, go, onClose, neighbours: near });
  const dismiss = useDismissPull(startIndex != null, onClose);
  const run = async (kind: 'save' | 'delete', fn: () => Promise<void>) => {
    setBusy(kind);
    try { await fn(); } finally { setBusy(null); }
  };

  // What ••• offers on this photo (R1d to R1f)
  const items: { icon: keyof typeof Ionicons.glyphMap; label: string; danger?: boolean; run?: () => void }[] = [];
  if (photo && safety && photo.user_id !== safety.userId) {
    const who = { userId: photo.user_id, name: photo.uploader_name ?? 'A guest' };
    items.push(
      safety.reported('photo', photo.id)
        ? { icon: 'checkmark-circle', label: 'You’ve reported this' }
        : { icon: 'flag-outline', label: 'Report photo', run: () => setReport({ open: true, target: { kind: 'photo', id: photo.id, start: 'report', ...who } }) },
      safety.isHidden(who.userId)
        ? { icon: 'eye-outline', label: `Stop hiding ${who.name}`, run: () => stopHiding(safety, who) }
        : { icon: 'eye-off-outline', label: `Hide ${who.name}`, run: () => hidePerson(safety, who) },
    );
    if (safety.isHost) {
      items.push(safety.blockedFrom(who.userId).includes('photos')
        ? { icon: 'arrow-undo-outline', label: `Let ${who.name} back into photos`, run: () => letBack(safety, who, 'photos') }
        : { icon: 'remove-circle-outline', label: `Remove ${who.name} from photos`, danger: true, run: () => removeFrom(safety, who, 'photos') });
    }
  }
  if (photo && canDelete(photo)) items.push({ icon: 'trash-outline', label: 'Delete photo', danger: true, run: () => run('delete', () => onDelete(photo)) });

  return (
    <Modal visible={startIndex != null} transparent animationType="fade" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.page}>
        <Animated.View style={[styles.backdrop, dismiss.backdrop]} />
        <GestureDetector gesture={Gesture.Race(drag, dismiss.pull)}>
        <Animated.View style={[styles.photos, dismiss.photo]}>
        <FlatList
          ref={list}
          data={photos}
          keyExtractor={(p) => p.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={startIndex ?? 0}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          scrollEventThrottle={32}
          renderItem={({ item }) => (
            <View style={{ width, height, justifyContent: 'center' }}>
              <Image
                source={urls[item.path] ? { uri: urls[item.path], cacheKey: item.id } : undefined}
                placeholder={urls[item.thumb_path] ? { uri: urls[item.thumb_path], cacheKey: `${item.id}_thumb` } : undefined}
                style={{ width, height: height - insets.top - insets.bottom - 140 }}
                contentFit="contain"
                placeholderContentFit="contain"
                transition={150}
              />
            </View>
          )}
        />
        </Animated.View>
        </GestureDetector>

        {photo && (
          <>
            <Animated.View style={[styles.bar, styles.top, { paddingTop: insets.top + Space.md }, dismiss.backdrop]}>
              <IconButton icon="close" label="Close photo" onPress={() => { setMenuFor(null); onClose(); }} />
              <Text style={[theme.type.value, styles.counter]}>{index + 1} of {photos.length}</Text>
              {items.length > 0
                ? <IconButton icon="ellipsis-horizontal" label="More" busy={busy === 'delete'} onPress={() => setMenuFor(menu ? null : photo.id)} />
                : <View style={styles.spacer} />}
            </Animated.View>

            {menu && (
              <View style={[styles.menu, { top: insets.top + Space.md + TOUCH + Space.sm }]}>
                {items.map((item) => (
                  <PressableScale
                    key={item.label}
                    onPress={() => { setMenuFor(null); item.run?.(); }}
                    disabled={!item.run}
                    style={styles.menuItem}
                    accessibilityLabel={item.label}
                  >
                    <Ionicons name={item.icon} size={18} color={item.danger ? c.dangerText : c.text} />
                    <Text style={[theme.type.value, { flexShrink: 1 }, item.danger && { color: c.dangerText }]}>{item.label}</Text>
                  </PressableScale>
                ))}
              </View>
            )}

            <Animated.View style={[styles.bar, styles.bottom, { paddingBottom: insets.bottom + Space.md }, dismiss.backdrop]}>
              <Avatar name={photo.uploader_name} url={photo.uploader_avatar} seed={photo.user_id} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[theme.type.value, { color: c.onScrim }]} numberOfLines={1}>{photo.uploader_name ?? 'A guest'}</Text>
                <Text style={[theme.type.caption, { color: c.onScrim, opacity: 0.7 }]}>{format(new Date(photo.created_at), 'EEE d MMM, h:mm a')}</Text>
              </View>
              <PressableScale onPress={() => run('save', () => onSave(photo))} disabled={busy === 'save'} style={styles.save} accessibilityLabel="Save photo">
                {busy === 'save' ? <ActivityIndicator color={c.onScrim} /> : <Text style={[theme.type.button, { color: c.onScrim }]}>Save</Text>}
              </PressableScale>
            </Animated.View>

            {(isWide || showArrows) && index > 0 && (
              <View style={[styles.arrow, { left: Space.lg }]}><IconButton icon="chevron-back" label="Previous photo" onPress={() => go(index - 1)} /></View>
            )}
            {(isWide || showArrows) && index < photos.length - 1 && (
              <View style={[styles.arrow, { right: Space.lg }]}><IconButton icon="chevron-forward" label="Next photo" onPress={() => go(index + 1)} /></View>
            )}
          </>
        )}
        {report && safety && (
          <SafetySheet key={report.target.id} safety={safety} target={report.target} visible={report.open} onClose={() => setReport({ ...report, open: false })} />
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}

function IconButton({ icon, label, onPress, busy }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; busy?: boolean }) {
  const { theme } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} disabled={busy} style={styles.iconBtn} hitSlop={8} accessibilityLabel={label}>
      {busy ? <ActivityIndicator color={theme.colors.onScrim} /> : <Ionicons name={icon} size={22} color={theme.colors.onScrim} />}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  page: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.colors.scrim },
  photos: { flex: 1 },
  bar: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg },
  top: { top: 0 },
  bottom: { bottom: 0 },
  counter: { flex: 1, textAlign: 'center', color: t.colors.onScrim },
  spacer: { width: TOUCH },
  menu: { position: 'absolute', right: Space.lg, maxWidth: 320, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: t.colors.sheet },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: TOUCH, paddingHorizontal: Space.lg },
  save: { minHeight: TOUCH, minWidth: 72, paddingHorizontal: Space.lg, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.scrimButton },
  arrow: { position: 'absolute', top: '50%', marginTop: -22 },
  iconBtn: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: t.colors.scrimButton,
  },
}));
