import { Guest } from '@/components/GuestList';
import { arrive } from '@/components/home/rise';
import ActionTiles from '@/components/ui/ActionTiles';
import AnswerCounts from '@/components/ui/AnswerCounts';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { StoredTheme } from '@/constants/eventThemes';
import { Motion } from '@/constants/motion';
import { Space, TOUCH } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

const REQUEST_CARDS = 3; // more than this would push the tabs off the screen

/**
 * The host's tools (H5): Invite · Remind · Manage, then who's coming at a glance.
 */
export default function HostTools({ guests, maxGuests, theme: eventTheme, newDate, onInvite, onRemind, onRemindNewDate, onManage, onGuests }: {
  guests: Guest[];
  maxGuests: number | null;
  theme?: StoredTheme;
  newDate?: { waiting: string[]; answered: number } | null;
  onInvite: () => void;
  onRemind: () => void;
  onRemindNewDate: (waiting: string[]) => void;
  onManage: () => void;
  onGuests: () => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const n = (s: Guest['status']) => guests.filter((g) => g.status === s).length;
  const counts = { going: n('yes'), maybe: n('maybe'), waiting: n('invited'), notGoing: n('no') };
  const label = `Who's coming: ${counts.going} in, ${counts.maybe} maybe, ${counts.waiting} waiting, ${counts.notGoing} can't. Open the guest list`;

  const waiting = newDate?.waiting.length ?? 0;
  const who = (
    <Card onPress={onGuests} raised={!waiting} style={{ gap: Space.sm }} accessibilityLabel={label}>
      <View style={styles.head}>
        <Text style={[theme.type.sectionHeading, { flexShrink: 1 }]}>{"Who's coming"}</Text>
        <View style={styles.headEnd}>
          {maxGuests != null && <Text style={theme.type.caption}>Full at {maxGuests}</Text>}
          <Text style={theme.type.caption}>See all</Text>
          <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
        </View>
      </View>
      <AnswerCounts counts={counts} />
    </Card>
  );

  return (
    <View style={{ gap: Space.md }}>
      <ActionTiles
        theme={eventTheme}
        tiles={[
          { label: 'Invite', icon: 'person-add-outline', onPress: onInvite, main: true },
          { label: 'Remind', icon: 'megaphone-outline', onPress: onRemind },
          { label: 'Manage', icon: 'settings-outline', onPress: onManage },
        ]}
      />
      {/* Its own button, so it sits beside the tappable counts and not inside them (#581) */}
      {newDate && waiting > 0 ? (
        <Card padded={false}>
          {who}
          <View style={styles.newDate}>
            <View style={{ flex: 1 }}>
              <Text style={theme.type.value}>{waiting === 1 ? "1 hasn't" : `${waiting} haven't`} answered the new date</Text>
              <Text style={theme.type.caption}>{newDate.answered} of {newDate.answered + waiting} {newDate.answered === 1 ? 'has' : 'have'}</Text>
            </View>
            <Button title={`Remind ${waiting}`} variant="soft" size="sm" accessibilityLabel={`Remind ${waiting} about the new date`} onPress={() => onRemindNewDate(newDate.waiting)} />
          </View>
        </Card>
      ) : who}
    </View>
  );
}

/** Each person asking to join gets a card of their own, with Decline and Let in. */
export function JoinRequests({ guests, onApprove, onDecline, onMore }: {
  guests: Guest[];
  onApprove: (guest: Guest) => void;
  onDecline: (guest: Guest) => void;
  onMore: () => void;
}) {
  const styles = useStyles();
  const asking = guests.filter((g) => g.status === 'requested');
  if (asking.length === 0) return null;
  const more = asking.length - REQUEST_CARDS;
  return (
    <View style={{ gap: Space.sm }}>
      {asking.slice(0, REQUEST_CARDS).map((g) => (
        // M10: a new request fades in and rises; an answered one fades out
        <Animated.View key={g.user_id} entering={arrive} exiting={FadeOut.duration(Motion.fast)}>
          <Card style={styles.request}>
            <Avatar name={g.full_name} url={g.avatar_url} seed={g.user_id} size={32} />
            <Text style={styles.asked} numberOfLines={2}>
              <Text style={styles.name}>{g.full_name ?? 'Someone'}</Text> asked to join
            </Text>
            <Button title="Decline" variant="ghost" size="sm" accessibilityLabel={`Decline ${g.full_name ?? 'request'}`} onPress={() => onDecline(g)} />
            <Button title="Let in" variant="soft" size="sm" accessibilityLabel={`Let in ${g.full_name ?? 'them'}`} onPress={() => onApprove(g)} />
          </Card>
        </Animated.View>
      ))}
      {more > 0 && <Button title={`${more} more asking to join`} variant="ghost" size="sm" onPress={onMore} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: Space.sm, minHeight: TOUCH / 2 },
  headEnd: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  newDate: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingHorizontal: Space.lg, paddingVertical: Space.md, borderTopWidth: 1, borderTopColor: t.colors.border },
  request: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, padding: Space.md },
  asked: { ...t.type.value, flex: 1, minWidth: 0 },
  name: { fontFamily: t.type.sectionHeading.fontFamily },
}));
