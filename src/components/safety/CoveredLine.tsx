import Button from '@/components/ui/Button';
import { Radius, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

/** Where a hidden or reported message was (R3, R4): a line, with a way to open it there. */
export default function CoveredLine({ words, action, onPress }: { words: string; action: 'Show' | 'Hide'; onPress: () => void }) {
  const { theme } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.line}>
      <Ionicons name="eye-off-outline" size={18} color={theme.colors.textSecondary} />
      <Text style={[theme.type.caption, { flex: 1 }]}>{words}</Text>
      <Button title={action} variant="ghost" size="sm" onPress={onPress} accessibilityLabel={`${action}: ${words}`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  line: {
    flexDirection: 'row', alignItems: 'center', gap: Space.sm, marginHorizontal: Space.lg, paddingLeft: Space.md, paddingRight: Space.xs,
    minHeight: 44, borderRadius: Radius.md, borderWidth: 1, borderColor: t.isDark ? t.colors.outline : t.colors.border,
  },
}));
