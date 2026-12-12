import { Motion } from '@/constants/motion';
import { eventTheme, leadColour, PHOTO_INK, PHOTO_SHADE } from '@/constants/eventThemes';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { gradient } from '@/lib/gradient';
import { Image as ExpoImage } from 'expo-image';
import { ReactNode, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { fitTitle } from './Poster';
import { useTopInset } from './TabScreen';

type Props = {
  theme: string | null | undefined;
  imageUrl?: string | null;
  title: string;
  accent?: string | null; // the italic serif line above the title
  meta?: string; // date, place, host; '\n' breaks a line
  sticker?: ReactNode; // at most one, and only for news (rule 5)
  top?: ReactNode; // back and ••• over the field
  children?: ReactNode; // anything else that is part of the event (desktop: the right column sits outside)
};

/**
 * The full-bleed header for pages that are the event (invite, Details, It's live).
 * Colour posters: the lead colour with the side colour glowing in the top corner,
 * fading into the page (56pt on phones, 90 on desktop). Text only sits on the lead.
 * With a cover photo it hands over to PhotoPosterField (decision 8).
 */
export default function PosterField(props: Props) {
  if (props.imageUrl) return <PhotoPosterField {...props} imageUrl={props.imageUrl} />;
  return <ColourField {...props} />;
}

function ColourField({ theme: name, title, accent, meta, sticker, top, children }: Props) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { isWide } = useLayout();
  const inset = useTopInset();
  const t = eventTheme(name);
  const { lead, side } = leadColour(t);
  const fade = isWide ? 90 : 56;

  // M6: the corner glow breathes; still with Reduce Motion
  const reduceMotion = useReducedMotion();
  const breathe = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) breathe.value = withRepeat(withTiming(1, { duration: Motion.glowBreathe / 2, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduceMotion, breathe]);
  const glow = useAnimatedStyle(() => ({ opacity: 0.85 + 0.15 * breathe.value, transform: [{ scale: 1 + 0.06 * breathe.value }] }));

  return (
    <View style={[styles.field, { backgroundColor: lead, marginBottom: fade, paddingTop: inset + Space.md }]}>
      <View pointerEvents="none" style={styles.clip}>
        <Animated.View style={[StyleSheet.absoluteFill, gradient(`radial-gradient(70% 55% at 100% 0%, ${side}, transparent 70%)`), glow]} />
      </View>
      <View pointerEvents="none" style={[styles.fade, { height: fade, bottom: -fade }, gradient(`linear-gradient(${lead}, ${theme.colors.background})`)]} />
      <Words ink={t.posterInk} title={title} accent={accent} meta={meta} top={top} sticker={sticker} wide={isWide}>{children}</Words>
    </View>
  );
}

/**
 * A photo poster (decision 8): the photo as a framed card on a blurred copy of itself,
 * under a fixed dark shade, fading into the page. White text sits on the shade, never
 * on the photo. The blur stays still (no breathing on photo posters).
 */
export function PhotoPosterField({ imageUrl, title, accent, meta, sticker, top, children }: Props & { imageUrl: string }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { isWide } = useLayout();
  const inset = useTopInset();
  const shade = PHOTO_SHADE[theme.isDark ? 'dark' : 'light'];
  const photo = <ExpoImage source={{ uri: imageUrl }} style={[styles.photo, isWide ? styles.photoWide : styles.photoPhone]} contentFit="cover" accessibilityIgnoresInvertColors />;
  return (
    <View style={[styles.field, styles.photoField, { paddingTop: inset + Space.md, paddingBottom: Space.xxxl }]}>
      <View pointerEvents="none" style={styles.clip}>
        <ExpoImage source={{ uri: imageUrl }} style={[StyleSheet.absoluteFill, styles.blur]} contentFit="cover" blurRadius={60} />
        <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(rgba(0, 0, 0, ${shade.top}), rgba(0, 0, 0, ${shade.text}) 45%, rgba(0, 0, 0, ${shade.text}))`)]} />
        <View style={[styles.photoFade, gradient(`linear-gradient(transparent, ${theme.colors.background})`)]} />
      </View>
      {isWide ? (
        <View style={styles.wideRow}>
          <View style={{ flex: 1 }}><Words ink={PHOTO_INK} title={title} accent={accent} meta={meta} top={top} sticker={sticker} wide>{children}</Words></View>
          {photo}
        </View>
      ) : (
        <Words ink={PHOTO_INK} title={title} accent={accent} meta={meta} top={top} sticker={sticker} photo={photo}>{children}</Words>
      )}
    </View>
  );
}

function Words({ ink, title, accent, meta, top, sticker, wide, photo, children }: {
  ink: string; title: string; accent?: string | null; meta?: string; top?: ReactNode; sticker?: ReactNode; wide?: boolean; photo?: ReactNode; children?: ReactNode;
}) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  // Long names shrink to fit (as posters always have), within two lines' height at full size
  const max = wide ? 84 : 38;
  const fit = fitTitle(title, width, max * 0.88 * 2, max, wide ? 44 : 22);
  return (
    <View style={styles.words} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {top}
      {sticker && <View style={styles.sticker}>{sticker}</View>}
      {photo}
      {!!accent && <Text style={[styles.accent, wide && styles.accentWide, { color: ink }]} numberOfLines={1}>{accent}</Text>}
      {/* Fitted first; an ellipsis only if even the smallest size runs past three lines */}
      <Text
        style={[styles.title, { color: ink }, width > 0 && { fontSize: fit.size, lineHeight: Math.round(fit.size * 0.92), letterSpacing: fit.size * -0.02 }]}
        numberOfLines={3}
        accessibilityRole="header"
        accessibilityLabel={title}
      >
        {width > 0 ? fit.lines.join('\n') : title}
      </Text>
      {!!meta && <Text style={[styles.meta, wide && styles.metaWide, { color: ink }]}>{meta}</Text>}
      {children}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  field: { position: 'relative', paddingHorizontal: Space.lg, paddingBottom: Space.xl },
  photoField: { overflow: 'hidden' },
  clip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0 },
  photoFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 38 },
  blur: { transform: [{ scale: 1.15 }] },
  words: { gap: 2, maxWidth: 1040, width: '100%', alignSelf: 'center' },
  wideRow: { flexDirection: 'row', gap: 40, alignItems: 'flex-end', maxWidth: 1040, width: '100%', alignSelf: 'center' },
  // In the flow, above the words, so a long title never runs under it
  sticker: { alignSelf: 'flex-end', zIndex: 3, marginBottom: -Space.xs },
  photo: { borderRadius: Radius.lg, boxShadow: '0px 18px 40px -16px rgba(0, 0, 0, 0.6)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.12)' },
  photoPhone: { width: '100%', aspectRatio: 4 / 3, marginBottom: Space.md, marginTop: Space.xl },
  photoWide: { width: 300, aspectRatio: 4 / 5 },
  accent: { fontFamily: Fonts.serif, fontSize: 20, lineHeight: 24 },
  accentWide: { fontSize: 28, lineHeight: 32 },
  title: { fontFamily: Fonts.poster, fontSize: 38, lineHeight: 36, letterSpacing: -0.8, textTransform: 'uppercase', marginTop: 4, marginBottom: Space.md },
  meta: { fontFamily: Fonts.bodySemiBold, fontSize: 13.5, lineHeight: 20 },
  metaWide: { fontSize: 16, lineHeight: 23 },
}));
