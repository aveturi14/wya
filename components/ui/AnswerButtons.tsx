import { Radius, Space, TOUCH } from '@/constants/theme';
import { eventLead, StoredTheme } from '@/constants/eventThemes';
import { useLargeText } from '@/hooks/useLargeText';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Text, View } from 'react-native';
import PressableScale, { HOVER_DIM } from './PressableScale';

export type Answer = 'going' | 'maybe' | 'not_going';

/**
 * I'm in / Maybe / Can't go (B1, B2). I'm in is the screen's one filled button: in
 * the event's lead colour, or ink on a photo poster (decision 8). The other two are soft.
 * `stacked` is the desktop answer card (G1 desktop): I'm in on its own row, the other two below.
 */
export default function AnswerButtons({ theme: name, photo, onAnswer, busy, stacked }: {
  theme: StoredTheme;
  photo?: boolean;
  onAnswer: (a: Answer) => void;
  busy?: boolean;
  stacked?: boolean;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { lead, ink } = eventLead(name);
  // Three side by side can't hold their words at the large text sizes (#403)
  const large = useLargeText();
  const main = photo ? { bg: theme.colors.primary, fg: theme.colors.onPrimary } : { bg: lead, fg: ink };
  const button = (a: Answer, label: string, filled: boolean, flex: number) => (
    <PressableScale
      key={a}
      disabled={busy}
      onPress={() => onAnswer(a)}
      style={[styles.btn, { flex, backgroundColor: filled ? main.bg : theme.colors.surfaceAlt }, busy && styles.busy]}
      hoverStyle={HOVER_DIM}
    >
      <Text style={[styles.label, { color: filled ? main.fg : theme.colors.text }]} numberOfLines={large ? undefined : 1}>{label}</Text>
    </PressableScale>
  );
  const rest = [button('maybe', 'Maybe', false, large ? 0 : 1), button('not_going', "Can't go", false, large ? 0 : 1)];
  return stacked || large ? (
    <View style={styles.col}>
      {button('going', "I'm in", true, 0)}
      <View style={large ? styles.col : styles.row}>{rest}</View>
    </View>
  ) : (
    <View style={styles.row}>{button('going', "I'm in", true, 1.35)}{rest}</View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: 7 },
  col: { gap: Space.sm },
  btn: { minHeight: TOUCH + 4, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Space.md },
  label: { ...t.type.button, fontSize: 15.5 },
  busy: { opacity: 0.6 },
}));
