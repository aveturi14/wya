import Card from '@/components/ui/Card';
import { fitTitle } from '@/components/ui/Poster';
import PressableScale from '@/components/ui/PressableScale';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useLargeText } from '@/hooks/useLargeText';
import { makeStyles } from '@/hooks/useTheme';
import { Image as ExpoImage } from 'expo-image';
import { useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';

type Props = {
  title: string;
  imageUrl?: string | null;
  accent?: string | null; // the host's serif line ("Bring your appetite")
  meta: string; // "SAT 19 DEC · 7:30PM · YOU'RE IN"
  accessibilityLabel: string;
  onPress: () => void;
};

const TITLE = 20;
// The title grows with the text size only this far, and is fitted for it, so it never breaks a word (#403)
const TITLE_SCALE = 1.5;

/**
 * The next event you host or are going to: a plain card, the same with or without a
 * photo apart from the photo framed beside the words. No event colour on Home
 * (docs/redesign/HOME-PAGE.md, decision 1).
 */
export default function NextUp({ title, imageUrl, accent, meta, accessibilityLabel, onPress }: Props) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  // At the large text sizes the photo sits above the words, which get the whole card
  const large = useLargeText();
  const scale = Math.min(useWindowDimensions().fontScale || 1, TITLE_SCALE);
  // A long name shrinks instead of breaking inside a word
  const fit = fitTitle(title, width / scale, TITLE * 0.9 * 3, TITLE, 14);

  return (
    <PressableScale onPress={onPress} scaleTo={0.985} haptic={false} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <Card padded={false} style={[styles.card, large && styles.stack]}>
        {!!imageUrl && <ExpoImage testID="next-up-photo" source={{ uri: imageUrl }} style={[styles.photo, large && styles.photoLarge]} contentFit="cover" accessibilityIgnoresInvertColors />}
        <View testID="next-up" style={[styles.words, large && styles.wordsLarge]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {!!accent && <Text style={styles.accent} numberOfLines={large ? undefined : 1}>{accent}</Text>}
          <Text style={[styles.title, width > 0 && { fontSize: fit.size, lineHeight: Math.round(fit.size * 1.05) }]} numberOfLines={3} maxFontSizeMultiplier={TITLE_SCALE}>
            {width > 0 ? fit.lines.join('\n') : title}
          </Text>
          <Text style={styles.meta} numberOfLines={large ? undefined : 2}>{meta}</Text>
        </View>
      </Card>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: Space.md + 2, padding: Space.md + 2, borderRadius: Radius.xl },
  photo: { width: 96, height: 96, borderRadius: Radius.md, backgroundColor: t.colors.surfaceAlt },
  words: { flex: 1, minWidth: 0, gap: Space.xs },
  stack: { flexDirection: 'column', alignItems: 'stretch' },
  photoLarge: { width: '100%', height: 160 },
  wordsLarge: { flex: 0 },
  accent: { ...t.type.accent, color: t.colors.text, fontSize: 18, lineHeight: 22 },
  title: { ...t.type.poster, color: t.colors.text, fontSize: TITLE, lineHeight: 21 },
  meta: { fontFamily: Fonts.bodySemiBold, fontSize: 11.5, letterSpacing: 0.5, textTransform: 'uppercase', color: t.colors.text },
}));
