import { AvatarStack } from '@/components/ui/Avatar';
import Card from '@/components/ui/Card';
import { Space, TOUCH } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

type Face = { id: string; name: string | null; avatarUrl?: string | null };

/** "Who's going" with a few faces and "7 going · 2 maybe"; opens the guest list. */
export default function WhosGoing({ going, maybe, onPress }: { going: Face[]; maybe: number; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Card onPress={onPress} style={{ gap: Space.xs }} accessibilityLabel={`See who's going: ${going.length} going, ${maybe} maybe`}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Space.sm }}>
        <Text style={[theme.type.sectionHeading, { flexShrink: 1 }]}>{"Who's going"}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.xs }}>
          <Text style={theme.type.caption}>See all</Text>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: TOUCH }}>
        {going.length > 0 && <AvatarStack people={going} max={5} size={24} label={false} />}
        <Text style={[theme.type.caption, { flex: 1 }]}>
          <Text style={{ color: theme.colors.text, fontFamily: theme.type.sectionHeading.fontFamily }}>{going.length} going</Text>
          {` · ${maybe} maybe`}
        </Text>
      </View>
    </Card>
  );
}
