import { Guest } from '@/components/GuestList';
import { arrive } from '@/components/home/rise';
import ActionTiles from '@/components/ui/ActionTiles';
import AnswerCounts from '@/components/ui/AnswerCounts';
import { Avatar, AvatarStack } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import PressableScale from '@/components/ui/PressableScale';
import { StoredTheme } from '@/constants/eventThemes';
import { Motion } from '@/constants/motion';
import { Space, TOUCH } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

const FACES = 5;
const REQUEST_CARDS = 3; // more than this would push the tabs off the screen

/**
 * The host's tools (H5): Invite · Remind · Manage, then who's coming at a glance.
 * In the desktop rail (D4) the count sits flat, with a few faces under the bar.
 */
export default function HostTools({ guests, maxGuests, theme: eventTheme, onInvite, onRemind, onManage, onGuests }: {
  guests: Guest[];
  maxGuests: number | null;
  theme?: StoredTheme;
  onInvite: () => void;
  onRemind: () => void;
  onManage: () => void;
  onGuests: () => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { isWide } = useLayout();
  const c = theme.colors;
  const n = (s: Guest['status']) => guests.filter((g) => g.status === s).length;
  const counts = { going: n('yes'), maybe: n('maybe'), waiting: n('invited'), notGoing: n('no') };
  const faces = guests.filter((g) => g.status === 'yes').map((g) => ({ id: g.user_id, name: g.full_name, avatarUrl: g.avatar_url }));

  const body = (
    <>
      <View style={styles.head}>
        <Text style={theme.type.sectionHeading}>{"Who's coming"}</Text>
        <View style={styles.headEnd}>
          {maxGuests != null && <Text style={theme.type.caption}>Full at {maxGuests}</Text>}
          {isWide && <Text style={theme.type.caption}>See all</Text>}
          <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
        </View>
      </View>
      <AnswerCounts counts={counts} />
      {isWide && faces.length > 0 && (
        <View style={styles.faces}>
          <AvatarStack people={faces} max={FACES} size={24} label={false} />
          {faces.length > FACES && <Text style={theme.type.caption}>and {faces.length - FACES} more in</Text>}
        </View>
      )}
    </>
  );
  const label = `Who's coming: ${counts.going} in, ${counts.maybe} maybe, ${counts.waiting} waiting, ${counts.notGoing} can't. Open the guest list`;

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
      {isWide ? (
        <PressableScale onPress={onGuests} haptic={false} scaleTo={0.98} style={{ gap: Space.sm }} accessibilityLabel={label}>{body}</PressableScale>
      ) : (
        <Card onPress={onGuests} style={{ gap: Space.sm }} accessibilityLabel={label}>{body}</Card>
      )}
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
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Space.sm, minHeight: TOUCH / 2 },
  headEnd: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  faces: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  request: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, padding: Space.md },
  asked: { ...t.type.value, flex: 1, minWidth: 0 },
  name: { fontFamily: t.type.sectionHeading.fontFamily },
}));
