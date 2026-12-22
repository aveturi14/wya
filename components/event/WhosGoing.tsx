import { AvatarStack } from '@/components/ui/Avatar';
import PressableScale from '@/components/ui/PressableScale';
import { Space, TOUCH } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { Text } from 'react-native';

type Face = { id: string; name: string | null; avatarUrl?: string | null };

/** "7 going · 2 maybe" with a few faces; opens the guest list. */
export default function WhosGoing({ going, maybe, onPress }: { going: Face[]; maybe: number; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      haptic={false}
      accessibilityLabel={`See who's going: ${going.length} going, ${maybe} maybe`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: TOUCH }}
    >
      {going.length > 0 && <AvatarStack people={going} max={5} size={24} label={false} />}
      <Text style={[theme.type.caption, { flex: 1 }]}>
        <Text style={{ color: theme.colors.text, fontFamily: theme.type.sectionHeading.fontFamily }}>{going.length} going</Text>
        {` · ${maybe} maybe`}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
    </PressableScale>
  );
}
