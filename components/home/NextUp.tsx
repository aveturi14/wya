import { fitTitle } from '@/components/ui/Poster';
import PressableScale from '@/components/ui/PressableScale';
import { eventLead, PHOTO_FRAME, PHOTO_INK, PHOTO_SHADE, StoredTheme } from '@/constants/eventThemes';
import { Fonts, Radius, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { gradient } from '@/lib/gradient';
import { Image as ExpoImage } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type Props = {
  title: string;
  theme: StoredTheme;
  imageUrl?: string | null;
  accent?: string | null; // the host's serif line ("Bring your appetite")
  meta: string; // "SAT 19 DEC · 7:30PM · YOU'RE IN"
  wide?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
};

/**
 * Home's one poster (rule 7): the next event you host or are going to (K1, D5).
 * A colour event is its lead colour with the side colour in the corner (Home draws
 * its breathing glow, M6, behind the whole page). A photo event is the compact card from P4: a square
 * photo on a still blur of itself, the words beside it on the shade (decision 8).
 */
export default function NextUp({ title, theme, imageUrl, accent, meta, wide, accessibilityLabel, onPress }: Props) {
  const styles = useStyles();
  const { theme: app } = useTheme();
  const [width, setWidth] = useState(0);
  const photo = !!imageUrl;
  const { lead, side, ink } = eventLead(theme);
  const color = photo ? PHOTO_INK : ink;
  // The words' share of the card: a photo card gives 96pt (phone) to the photo
  const photoSize = wide ? 140 : 96;
  const textWidth = photo ? width - photoSize - Space.md * 3 : width - (wide ? Space.xl * 2 + 80 : Space.lg * 2);
  const max = photo ? (wide ? 34 : 20) : wide ? 52 : 32;
  const fit = fitTitle(title, textWidth, max * 0.9 * 3, max, photo ? 14 : 18);
  const shade = PHOTO_SHADE[app.isDark ? 'dark' : 'light'];

  const words = (
    <View style={styles.words}>
      {!!accent && <Text style={[styles.accent, wide && styles.accentWide, { color }]} numberOfLines={1}>{accent}</Text>}
      <Text
        style={[styles.title, { color }, textWidth > 0 && { fontSize: fit.size, lineHeight: Math.round(fit.size * 0.92), letterSpacing: fit.size * -0.02 }]}
        numberOfLines={3}
      >
        {textWidth > 0 ? fit.lines.join('\n') : title}
      </Text>
      <Text style={[styles.meta, wide && styles.metaWide, { color }]} numberOfLines={1}>{meta}</Text>
    </View>
  );

  return (
    <PressableScale onPress={onPress} scaleTo={0.985} haptic={false} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
        <View
          testID={photo ? 'next-up-photo' : 'next-up-colour'}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={[styles.card, photo ? styles.photoCard : [styles.colourCard, wide && styles.colourWide, { backgroundColor: lead }]]}
        >
          {photo ? (
            <>
              <View pointerEvents="none" style={styles.clip}>
                <ExpoImage source={{ uri: imageUrl }} style={[StyleSheet.absoluteFill, styles.blur]} contentFit="cover" blurRadius={60} />
                <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(rgba(0, 0, 0, ${shade.top}), rgba(0, 0, 0, ${shade.text}))`)]} />
              </View>
              <ExpoImage source={{ uri: imageUrl }} style={[styles.photo, { width: photoSize, height: photoSize }]} contentFit="cover" accessibilityIgnoresInvertColors />
              {words}
            </>
          ) : (
            <>
              <View pointerEvents="none" style={[styles.clip, gradient(`radial-gradient(70% 70% at 100% 0%, ${side}, transparent 70%)`)]} />
              {words}
              {/* Desktop only: the card says where a click goes (D5) */}
              {wide && <View style={[styles.open, { backgroundColor: ink }]}><Text style={[styles.openText, { color: lead }]}>Open</Text></View>}
            </>
          )}
        </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  card: { borderRadius: Radius.xl, overflow: 'hidden', flexDirection: 'row', alignItems: 'flex-end' },
  colourCard: { padding: Space.lg, minHeight: 140 },
  colourWide: { padding: Space.xl, minHeight: 180 },
  photoCard: { padding: Space.md, gap: Space.md, alignItems: 'center' },
  clip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  blur: { transform: [{ scale: 1.3 }] },
  photo: { borderRadius: Radius.md, borderWidth: 1, borderColor: PHOTO_FRAME.edge, boxShadow: PHOTO_FRAME.shadow },
  words: { flex: 1, minWidth: 0, gap: 2 },
  accent: { ...t.type.accent, fontSize: 18, lineHeight: 22 },
  accentWide: { fontSize: 24, lineHeight: 28 },
  title: { ...t.type.poster, fontSize: 30, lineHeight: 28, marginTop: 2, marginBottom: Space.xs },
  meta: { fontFamily: Fonts.bodySemiBold, fontSize: 11.5, letterSpacing: 0.5, textTransform: 'uppercase' },
  metaWide: { fontSize: 13 },
  open: { borderRadius: Radius.pill, paddingHorizontal: Space.lg, paddingVertical: Space.sm, marginLeft: Space.lg },
  openText: { fontFamily: Fonts.bodySemiBold, fontSize: 14 },
}));
