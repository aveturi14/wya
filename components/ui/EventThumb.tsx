import { eventTheme, leadColour } from '@/constants/eventThemes';
import { Fonts } from '@/constants/theme';
import { gradient } from '@/lib/gradient';
import { Image as ExpoImage } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { fitTitle } from './Poster';

/**
 * An event as a row thumbnail (rule 7: one poster per page, the rest are rows): 48pt,
 * radius 12, the lead colour with the side colour in the corner and the first word of
 * the name. A photo event shows its photo, cropped square. Decorative: the row says the name.
 */
export default function EventThumb({ title, theme: name, imageUrl, size = 48 }: {
  title: string;
  theme: string | null | undefined;
  imageUrl?: string | null;
  size?: number;
}) {
  const t = eventTheme(name);
  const { lead, side } = leadColour(t);
  const word = title.trim().split(/\s+/)[0] ?? '';
  const fit = fitTitle(word, size - 10, size * 0.4, size * 0.2, 6);
  const box = { width: size, height: size, borderRadius: Math.round(size / 4) };
  if (imageUrl) {
    return <ExpoImage source={{ uri: imageUrl }} style={box} contentFit="cover" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
  }
  return (
    <View
      style={[box, styles.box, { backgroundColor: lead }, gradient(`radial-gradient(70% 70% at 100% 0%, ${side}, transparent 70%)`)]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[styles.word, { color: t.posterInk, fontSize: fit.size }]} numberOfLines={1} ellipsizeMode="clip">{word}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', justifyContent: 'flex-end', padding: 5 },
  word: { fontFamily: Fonts.poster, textTransform: 'uppercase', includeFontPadding: false } as object,
});
