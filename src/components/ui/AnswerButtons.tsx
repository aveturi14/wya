import { Radius, Space, TOUCH } from '@/constants/theme';
import { eventLead, StoredTheme } from '@/constants/eventThemes';
import { useLargeText } from '@/hooks/useLargeText';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Text, View } from 'react-native';
import PressableScale, { HOVER_DIM } from './PressableScale';

export type Answer = 'going' | 'maybe' | 'not_going';

// After a date change the same answers read differently, by what you'd said (#581)
export const answerWords = (said?: 'yes' | 'maybe'): Record<Answer, string> =>
  ({ going: said === 'yes' ? 'Still in' : "I'm in", maybe: said === 'maybe' ? 'Still maybe' : 'Maybe', not_going: "Can't go" });

/**
 * I'm in / Maybe / Can't go (B1, B2). I'm in is the screen's one filled button: in
 * the event's lead colour, or ink on a photo poster (decision 8). The other two are soft.
 * `stacked` is the desktop answer card (G1 desktop): I'm in on its own row, the other two below.
 * `link` is the invite link's sizes (#434): 52 high, 16pt, and one button per row when stacked.
 */
export default function AnswerButtons({ theme: name, photo, onAnswer, busy, stacked, link, said }: {
  theme: StoredTheme;
  photo?: boolean;
  onAnswer: (a: Answer) => void;
  busy?: boolean;
  stacked?: boolean;
  link?: boolean;
  said?: 'yes' | 'maybe'; // asking again after a date change
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const words = answerWords(said);
  const { lead, ink } = eventLead(name);
  // Three side by side can't hold their words at the large text sizes (#403)
  const large = useLargeText();
  const rows = large || (link && stacked);
  const main = photo ? { bg: theme.colors.primary, fg: theme.colors.onPrimary } : { bg: lead, fg: ink };
  const button = (a: Answer, filled: boolean, flex: number) => (
    <PressableScale
      key={a}
      disabled={busy}
      onPress={() => onAnswer(a)}
      style={[styles.btn, link && styles.linkBtn, { flex, backgroundColor: filled ? main.bg : theme.colors.surfaceAlt }, busy && styles.busy]}
      hoverStyle={HOVER_DIM}
    >
      <Text style={[styles.label, link && styles.linkLabel, { color: filled ? main.fg : theme.colors.text }]} numberOfLines={large ? undefined : 1}>{words[a]}</Text>
    </PressableScale>
  );
  const rest = [button('maybe', false, rows ? 0 : 1), button('not_going', false, rows ? 0 : 1)];
  const col = [styles.col, link && styles.linkGap];
  return stacked || large ? (
    <View style={col}>
      {button('going', true, 0)}
      <View style={rows ? col : styles.row}>{rest}</View>
    </View>
  ) : (
    <View style={styles.row}>{button('going', true, link ? 1.3 : 1.35)}{rest}</View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: 7 },
  col: { gap: Space.sm },
  btn: { minHeight: TOUCH + 4, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Space.md },
  label: { ...t.type.button, fontSize: 15.5 },
  // Narrow sides, so "Can't go" still fits on a 320pt phone
  linkBtn: { minHeight: 52, paddingHorizontal: Space.xs },
  linkLabel: { fontSize: 16 },
  linkGap: { gap: 7 },
  busy: { opacity: 0.6 },
}));
