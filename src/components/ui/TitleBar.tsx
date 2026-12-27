import { Space, TOUCH } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { ReactNode } from 'react';
import { Text, View } from 'react-native';
import IconButton from './IconButton';

/**
 * The plain bar inside an event's Chat, Money and Photos (rule 2, decision 7): back,
 * the event's name and date centred, and one action. No poster, no event colour.
 */
export default function TitleBar({ title, date, onBack, action }: {
  title: string;
  date?: string;
  onBack: () => void;
  action?: ReactNode; // one IconButton or small Button; the space stays even without one
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.bar}>
      <IconButton icon="chevron-back" label="Back" onPress={onBack} />
      <View style={styles.middle}>
        <Text style={[theme.type.cardTitle, styles.centre]} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {!!date && <Text style={[theme.type.mono, styles.centre]} numberOfLines={1}>{date}</Text>}
      </View>
      <View style={styles.side}>{action}</View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  bar: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingHorizontal: Space.lg, paddingVertical: Space.sm },
  middle: { flex: 1, alignItems: 'center' },
  centre: { textAlign: 'center' },
  // Same width as the back button, so the title stays centred
  side: { minWidth: TOUCH, alignItems: 'flex-end' },
}));
