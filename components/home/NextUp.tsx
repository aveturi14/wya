import Card from '@/components/ui/Card';
import { fitTitle } from '@/components/ui/Poster';
import PressableScale from '@/components/ui/PressableScale';
import { Fonts, Radius, Space } from '@/constants/theme';
import { makeStyles } from '@/hooks/useTheme';
import { Image as ExpoImage } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';

type Props = {
  title: string;
  imageUrl?: string | null;
  accent?: string | null; // the host's serif line ("Bring your appetite")
  meta: string; // "SAT 19 DEC · 7:30PM · YOU'RE IN"
  accessibilityLabel: string;
  onPress: () => void;
};

const TITLE = 20;

/**
 * The next event you host or are going to: a plain card, the same with or without a
 * photo apart from the photo framed beside the words. No event colour on Home
 * (docs/redesign/HOME-PAGE.md, decision 1).
 */
export default function NextUp({ title, imageUrl, accent, meta, accessibilityLabel, onPress }: Props) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  // A long name shrinks instead of breaking inside a word
  const fit = fitTitle(title, width, TITLE * 0.9 * 3, TITLE, 14);

  return (
    <PressableScale onPress={onPress} scaleTo={0.985} haptic={false} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <Card padded={false} style={styles.card}>
        {!!imageUrl && <ExpoImage testID="next-up-photo" source={{ uri: imageUrl }} style={styles.photo} contentFit="cover" accessibilityIgnoresInvertColors />}
        <View testID="next-up" style={styles.words} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {!!accent && <Text style={styles.accent} numberOfLines={1}>{accent}</Text>}
          <Text style={[styles.title, width > 0 && { fontSize: fit.size, lineHeight: Math.round(fit.size * 1.05) }]} numberOfLines={3}>
            {width > 0 ? fit.lines.join('\n') : title}
          </Text>
          <Text style={styles.meta} numberOfLines={2}>{meta}</Text>
        </View>
      </Card>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: Space.md + 2, padding: Space.md + 2, borderRadius: Radius.xl },
  photo: { width: 96, height: 96, borderRadius: Radius.md, backgroundColor: t.colors.surfaceAlt },
  words: { flex: 1, minWidth: 0, gap: Space.xs },
  accent: { ...t.type.accent, color: t.colors.text, fontSize: 18, lineHeight: 22 },
  title: { ...t.type.poster, color: t.colors.text, fontSize: TITLE, lineHeight: 21 },
  meta: { fontFamily: Fonts.bodySemiBold, fontSize: 11.5, letterSpacing: 0.5, textTransform: 'uppercase', color: t.colors.text },
}));
