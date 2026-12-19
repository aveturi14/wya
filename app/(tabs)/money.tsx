import DuesPanel from '@/components/dues/DuesPanel';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import TabScreen from '@/components/ui/TabScreen';
import { MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import { Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useTheme } from '@/hooks/useTheme';
import { useDues } from '@/lib/dues';
import { friendlyError } from '@/lib/errors';
import { ActivityIndicator, Text, View } from 'react-native';

/**
 * The Money tab (M1): what you owe and are owed across every event, and why
 * (get_my_dues). Old `/dues` links land here. J8 (#322) rebuilds the page itself
 * (totals, Needs you, people); J1 only gives it its place in the navigation.
 */
export default function MoneyScreen() {
  const { theme } = useTheme();
  const { isWide } = useLayout();
  const { dues, error, reload } = useDues();
  usePageTitle('Money');

  return (
    <TabScreen
      maxWidth={isWide ? MAX_WIDE_CONTENT_WIDTH : undefined}
      contentContainerStyle={{ paddingHorizontal: isWide ? Space.xxl : Space.lg, paddingTop: isWide ? 0 : Space.md, gap: Space.lg }}
    >
      <View style={{ gap: Space.xs }}>
        <Text style={[theme.type.title, isWide && theme.type.display]} accessibilityRole="header">Money</Text>
        <Text style={theme.type.bodySecondary}>Who you owe, who owes you, and why. Tap any row to see the items behind it.</Text>
      </View>
      {error && dues == null
        ? <EmptyState icon="cloud-offline-outline" title="Couldn't load your dues" body={friendlyError(error)} action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={reload} />} />
        : dues == null
        ? <View style={{ paddingVertical: Space.xxl, alignItems: 'center' }}><ActivityIndicator color={theme.colors.textSecondary} /></View>
        : <DuesPanel dues={dues} onPaid={reload} />}
      <Text style={theme.type.caption}>Pay by PayID from your bank. It counts once the person you paid confirms it.</Text>
    </TabScreen>
  );
}
