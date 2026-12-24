import { eventLead, StoredTheme } from '@/constants/eventThemes';
import { makeStyles } from '@/hooks/useTheme';
import { gradient } from '@/lib/gradient';
import { Image as ExpoImage } from 'expo-image';
import { Text, View } from 'react-native';
import { fitTitle } from './Poster';

export const EVENT_THUMB_SIZE = 48;
const SIZE = EVENT_THUMB_SIZE;

/**
 * An event as a row thumbnail (rule 7: one poster per page, the rest are rows): 48pt,
 * radius 12, the lead colour with the side colour in the corner and the first word of
 * the name. A photo event shows its photo, cropped square. Decorative: the row says the name.
 */
export default function EventThumb({ title, theme: name, imageUrl }: { title: string; theme: StoredTheme; imageUrl?: string | null }) {
  const styles = useStyles();
  if (imageUrl) {
    return <ExpoImage source={{ uri: imageUrl }} style={styles.box} contentFit="cover" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
  }
  const { lead, side, ink } = eventLead(name);
  const word = title.trim().split(/\s+/)[0] ?? '';
  const fit = fitTitle(word, SIZE - 10, SIZE * 0.4, SIZE * 0.2, 6);
  return (
    <View
      style={[styles.box, styles.colour, { backgroundColor: lead }, gradient(`radial-gradient(70% 70% at 100% 0%, ${side}, transparent 70%)`)]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[styles.word, { color: ink, fontSize: fit.size, lineHeight: Math.round(fit.size * 1.1) }]} numberOfLines={1} ellipsizeMode="clip" allowFontScaling={false}>{word}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  box: { width: SIZE, height: SIZE, borderRadius: SIZE / 4 },
  colour: { overflow: 'hidden', justifyContent: 'flex-end', padding: 5 },
  word: { ...t.type.poster, letterSpacing: 0, includeFontPadding: false } as object,
}));
