import { Fonts, Radius, Space, TOUCH } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Text, View } from 'react-native';
import { Answer } from './AnswerButtons';
import PressableScale from './PressableScale';

const WORDS: Record<Answer, string> = { going: "You're in", maybe: "You're a maybe", not_going: "You can't make it" };

/**
 * After answering, one neutral line says where you stand (B3): "You're in · Change".
 * Neutral, not the event colour, so it never looks like a button. The dot is paired
 * with words, so the colour never carries the meaning on its own. Without onChange there's no Change.
 */
export default function StatusLine({ answer, onChange }: { answer: Answer; onChange?: () => void }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const dot = { going: c.success, maybe: c.warning, not_going: c.danger }[answer];
  return (
    <View style={styles.line}>
      <View style={styles.left}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <Text style={styles.words}>{WORDS[answer]}</Text>
      </View>
      {/* No haptic: MOTION.md keeps them to answers, swatches and tabs; the answer buttons that follow have one */}
      {onChange && (
        <PressableScale onPress={onChange} haptic={false} style={styles.change} hitSlop={4} accessibilityLabel={`Change your answer: ${WORDS[answer]}`}>
          <Text style={styles.changeText}>Change</Text>
        </PressableScale>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', rowGap: Space.xs, borderRadius: Radius.pill, backgroundColor: t.colors.surfaceAlt, paddingVertical: 5, paddingLeft: Space.lg, paddingRight: 5 },
  // As tall as Change, so the line keeps its height without it
  left: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minHeight: TOUCH - 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  words: { ...t.type.button, color: t.colors.text, flexShrink: 1 },
  change: { minHeight: TOUCH - 8, paddingHorizontal: 14, borderRadius: Radius.pill, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  changeText: { ...t.type.button, fontFamily: Fonts.bodySemiBold, fontSize: 13, color: t.colors.text },
}));
