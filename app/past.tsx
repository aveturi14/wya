import EventRows from '@/components/home/EventRows';
import { WithTopBar } from '@/components/nav/AppTabBar';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import IconButton from '@/components/ui/IconButton';
import Screen from '@/components/ui/Screen';
import TabScreen from '@/components/ui/TabScreen';
import { Space } from '@/constants/theme';
import { pastEvents, useMyEvents } from '@/hooks/useMyEvents';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

/** Past events, opened from Home (pushed on top of the tabs, no tab bar). */
export default function PastEventsScreen() {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { events, loading, error, reload } = useMyEvents();
  usePageTitle('Past events');
  const past = pastEvents(events);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'));

  return (
    <WithTopBar>
      {loading ? (
        <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>
      ) : (
        <TabScreen withTabBar={false} contentContainerStyle={styles.content}>
          <View style={styles.topRow}>
            <IconButton icon="chevron-back" label="Back" onPress={goBack} />
            <Text style={[theme.type.heading, styles.heading]} accessibilityRole="header">Past events</Text>
            <View style={styles.side} />
          </View>
          {error ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="Couldn't load your events"
              body={friendlyError(error)}
              action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={reload} />}
            />
          ) : past.length === 0 ? (
            <EmptyState icon="calendar-clear-outline" title="Nothing yet" body="Events you host or go to show up here afterwards." />
          ) : (
            <EventRows events={past} />
          )}
        </TabScreen>
      )}
    </WithTopBar>
  );
}

const useStyles = makeStyles(() => ({
  center: { justifyContent: 'center', alignItems: 'center' },
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  heading: { flex: 1, textAlign: 'center' },
  side: { width: 44 },
}));
