import { WithTopBar } from '@/components/nav/AppTabBar';
import PersonView, { canRemind, remind } from '@/components/money/PersonView';
import { groupPeople, personName } from '@/components/money/people';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import IconButton from '@/components/ui/IconButton';
import TabScreen from '@/components/ui/TabScreen';
import { Space, TOUCH } from '@/constants/theme';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useDues } from '@/lib/dues';
import { friendlyError } from '@/lib/errors';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

/**
 * One person on a phone (M2): everything between you and them, open and settled, each
 * with its event and reason, a short history, and Remind while they owe you.
 * Reached from a row on the Money tab; the laptop shows the same view beside the list.
 */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { dues, error, reload } = useDues();
  const person = groupPeople(dues ?? []).find((p) => p.id === id);
  const who = person ? personName(person) : null;
  usePageTitle(who ?? 'Money');
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/money'));

  let body;
  if (error && dues == null) {
    body = <EmptyState icon="cloud-offline-outline" title="Couldn't load this" body={friendlyError(error)} action={<Button title="Try again" onPress={reload} />} />;
  } else if (dues == null) {
    body = <View style={styles.loading}><ActivityIndicator color={theme.colors.textSecondary} /></View>;
  } else if (!person) {
    body = <EmptyState icon="people-outline" title="Nothing between you" body="There's no money between you and this person." action={<Button title="Back to Money" onPress={() => router.replace('/(tabs)/money')} />} />;
  } else {
    body = <PersonView person={person} onChange={reload} />;
  }

  return (
    <WithTopBar>
      <TabScreen withTabBar={false} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <IconButton icon="chevron-back" label="Back" onPress={goBack} />
          <View style={styles.who}>
            {person && <Avatar name={person.name} url={person.avatar} seed={person.id} size={26} />}
            <Text style={theme.type.cardTitle} numberOfLines={1} accessibilityRole="header">{who ?? 'Money'}</Text>
          </View>
          <View style={styles.side}>
            {person && canRemind(person) && <Button title="Remind" variant="soft" size="sm" onPress={() => remind(person)} accessibilityLabel={`Remind ${who}`} />}
          </View>
        </View>
        {body}
      </TabScreen>
    </WithTopBar>
  );
}

const useStyles = makeStyles(() => ({
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.sm },
  // At least the back button's width, so the name stays centred
  side: { minWidth: TOUCH, alignItems: 'flex-end' },
  loading: { paddingVertical: Space.xxl, alignItems: 'center' },
}));
