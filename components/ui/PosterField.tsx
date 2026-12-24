import { Motion } from '@/constants/motion';
import { eventLead, PHOTO_FRAME, PHOTO_INK, PHOTO_SHADE, POSTER_FADE, StoredTheme } from '@/constants/eventThemes';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { gradient } from '@/lib/gradient';
import { Image as ExpoImage } from 'expo-image';
import { ReactNode, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { fitTitle, PAGE_TRACKING } from './Poster';
import { useTopInset } from './TabScreen';

/** What the header says: the same words on a colour poster and a photo poster. */
export type PosterWords = {
  title: string;
  accent?: string | null; // the italic serif line above the title
  meta?: string; // date, place, host; '\n' breaks a line
  sticker?: ReactNode; // at most one, and only for news (rule 5)
  top?: ReactNode; // back and ••• over the field
  children?: ReactNode; // anything else that is part of the event
  endInset?: number; // room kept clear on the right, for a card that sits over the field (the desktop invite's answer card)
};

type Props = PosterWords & { theme: StoredTheme; imageUrl?: string | null };

/**
 * The full-bleed header on It's live. The event page and the invite are plain (EventPoster).
 * Colour posters: the lead colour with the side colour glowing in the top corner,
 * fading into the page (56pt on phones, 90 on desktop). Text only sits on the lead.
 * With a cover photo it hands over to PhotoPosterField (decision 8).
 */
export default function PosterField({ theme, imageUrl, ...words }: Props) {
  if (imageUrl) return <PhotoPosterField imageUrl={imageUrl} {...words} />;
  return <ColourField theme={theme} {...words} />;
}

function ColourField({ theme: name, ...words }: PosterWords & { theme: StoredTheme }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { isWide } = useLayout();
  const inset = useTopInset();
  const { lead, side, ink } = eventLead(name);
  const fade = isWide ? POSTER_FADE.desktop : POSTER_FADE.phone;

  // M6: the corner glow breathes; still with Reduce Motion
  const reduceMotion = useReducedMotion();
  const breathe = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) breathe.set(withRepeat(withTiming(1, { duration: Motion.glowBreathe / 2, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [reduceMotion, breathe]);
  const glow = useAnimatedStyle(() => ({ opacity: 0.85 + 0.15 * breathe.get(), transform: [{ scale: 1 + 0.06 * breathe.get() }] }));

  return (
    <View testID="poster-field" style={[styles.field, { backgroundColor: lead, marginBottom: fade, paddingTop: inset + Space.md }]}>
      <View pointerEvents="none" style={styles.clip}>
        <Animated.View style={[StyleSheet.absoluteFill, gradient(`radial-gradient(70% 55% at 100% 0%, ${side}, transparent 70%)`), glow]} />
      </View>
      <View pointerEvents="none" testID="poster-fade" style={[styles.fade, { height: fade, bottom: -fade }, gradient(`linear-gradient(${lead}, ${theme.colors.background})`)]} />
      <Words ink={ink} wide={isWide} words={words} />
    </View>
  );
}

/**
 * A photo poster (decision 8): the photo as a framed card on a blurred copy of itself,
 * under a fixed dark shade, fading into the page. White text sits on the shade, never
 * on the photo. The blur stays still (no breathing on photo posters).
 */
export function PhotoPosterField({ imageUrl, ...words }: PosterWords & { imageUrl: string }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { isWide } = useLayout();
  const inset = useTopInset();
  const shade = PHOTO_SHADE[theme.isDark ? 'dark' : 'light'];
  const hasAnswerRail = isWide && !!words.endInset;
  const photo = <ExpoImage testID="poster-photo" source={{ uri: imageUrl }} style={[styles.photo, isWide ? styles.photoWide : styles.photoPhone, hasAnswerRail && styles.invitePhoto]} contentFit="cover" accessibilityIgnoresInvertColors />;
  return (
    <View testID="poster-field" style={[styles.field, styles.photoField, { paddingTop: inset + Space.md, paddingBottom: Space.xxxl }]}>
      <View pointerEvents="none" style={styles.clip}>
        {/* The one blur in the app: decision 8 turns any photo into soft colour behind the text */}
        <ExpoImage source={{ uri: imageUrl }} style={[StyleSheet.absoluteFill, styles.blur]} contentFit="cover" blurRadius={60} />
        <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(rgba(0, 0, 0, ${shade.top}), rgba(0, 0, 0, ${shade.text}) 45%, rgba(0, 0, 0, ${shade.text}))`)]} />
        <View testID="poster-fade" style={[styles.photoFade, gradient(`linear-gradient(transparent, ${theme.colors.background})`)]} />
      </View>
      {isWide ? (
        <>
          {hasAnswerRail && <View style={styles.words}>{words.top}</View>}
          <View style={[styles.wideRow, hasAnswerRail && { paddingRight: words.endInset, gap: 28 }]}>
            {hasAnswerRail && photo}
            <View style={styles.wideWords}>
              <Words ink={PHOTO_INK} wide words={{ ...words, top: hasAnswerRail ? undefined : words.top, endInset: 0 }} />
            </View>
            {!hasAnswerRail && photo}
          </View>
        </>
      ) : (
        <Words ink={PHOTO_INK} words={words} photo={photo} />
      )}
    </View>
  );
}

function Words({ ink, wide, photo, words: { title, accent, meta, top, sticker, children, endInset } }: { ink: string; wide?: boolean; photo?: ReactNode; words: PosterWords }) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  // Long names shrink to fit (as posters always have), within two lines' height at full size
  const max = wide ? 84 : 38;
  // The words keep clear of a card on the right; top and sticker still reach the edge
  const keepClear = wide && endInset ? { marginRight: endInset } : null;
  const fit = fitTitle(title, width - (endInset && wide ? endInset : 0), max * 0.88 * 2, max, 22, PAGE_TRACKING);
  return (
    <View style={styles.words} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {top}
      {sticker && <View style={styles.sticker}>{sticker}</View>}
      {photo}
      {!!accent && <Text style={[styles.accent, wide && styles.accentWide, keepClear, { color: ink }]} numberOfLines={1}>{accent}</Text>}
      {/* Fitted first; an ellipsis only if even the smallest size runs past three lines */}
      <Text
        style={[styles.title, keepClear, { color: ink }, width > 0 && { fontSize: fit.size, lineHeight: Math.round(fit.size * 0.92), letterSpacing: fit.size * PAGE_TRACKING }]}
        numberOfLines={3}
        accessibilityRole="header"
        accessibilityLabel={title}
      >
        {/* Too long even at the smallest size: let it wrap on its own, or each forced line wraps again */}
        {width > 0 && fit.fits ? fit.lines.join('\n') : title}
      </Text>
      {!!meta && <Text style={[styles.meta, wide && styles.metaWide, keepClear, { color: ink }]}>{meta}</Text>}
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  field: { position: 'relative', paddingHorizontal: Space.lg, paddingBottom: Space.xl },
  photoField: { overflow: 'hidden' },
  clip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0 },
  photoFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: POSTER_FADE.photo },
  blur: { transform: [{ scale: 1.15 }] },
  words: { gap: 2, maxWidth: 1040, width: '100%', alignSelf: 'center' },
  wideRow: { flexDirection: 'row', gap: 40, alignItems: 'flex-end', maxWidth: 1040, width: '100%', alignSelf: 'center' },
  wideWords: { flex: 1 },
  // In the flow, above the words, so a long title never runs under it
  sticker: { alignSelf: 'flex-end', zIndex: 3, marginBottom: -Space.xs },
  photo: { borderRadius: Radius.lg, boxShadow: PHOTO_FRAME.shadow, borderWidth: 1, borderColor: PHOTO_FRAME.edge },
  photoPhone: { width: '100%', aspectRatio: 4 / 3, marginBottom: Space.md, marginTop: Space.xl },
  photoWide: { width: 300, aspectRatio: 4 / 5 },
  invitePhoto: { width: 260 },
  accent: { ...t.type.accent, fontSize: 20, lineHeight: 24 },
  accentWide: { fontSize: 28, lineHeight: 32 },
  title: { ...t.type.poster, fontSize: 38, lineHeight: 36, letterSpacing: -0.8, marginTop: 4, marginBottom: Space.md },
  meta: { ...t.type.value, fontFamily: Fonts.bodySemiBold, fontSize: 13.5, lineHeight: 20 },
  metaWide: { fontSize: 16, lineHeight: 23 },
}));
