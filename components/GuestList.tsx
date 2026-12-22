import { arrive, rise } from '@/components/home/rise';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Chip, { ChipRow } from '@/components/ui/Chip';
import IconButton from '@/components/ui/IconButton';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { Motion } from '@/constants/motion';
import { Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

// One row from get_guest_list: hosts get everyone with notes; guests get Going/Maybe without notes
export type Guest = {
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  // 'requested': asking to join (host view only)
  status: 'invited' | 'requested' | 'yes' | 'maybe' | 'no';
  additional_details: string | null;
  // Host only: said Can't go through the link without an account (J3). user_id is then the decline's
  // own id, never a profile; all the host can do is remove it
  no_account?: boolean | null;
  // Host only: an old no-show mark; the chat's split picker still leaves those people out
  attended?: boolean | null;
};

type Filter = 'all' | 'yes' | 'maybe' | 'invited' | 'no';

const quoted = (note: string | null) => (note ? `"${note}"` : undefined);

/**
 * Everyone on the event by status (H6, and "Who's going" for guests): people asking to
 * join first, then In, Maybe, Waiting and Can't make it, notes under names. People who
 * said no without an account are marked, not hidden: in italics, with a "no account"
 * tag, and "Someone" without a name.
 */
export default function GuestList({ guests, isHost, onRemove, onApprove, onDecline }: {
  guests: Guest[];
  isHost: boolean;
  onRemove?: (guest: Guest) => void;
  // Host: people asking to join through a link that needs approval
  onApprove?: (guest: Guest) => void;
  onDecline?: (guest: Guest) => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const [filter, setFilter] = useState<Filter>('all');
  // M9 on the first load; M10 for anyone who turns up after it
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  let shown = 0;
  const row = (key: string, children: React.ReactNode) => (
    <Animated.View
      key={key}
      entering={entered ? arrive : rise(shown++)}
      exiting={FadeOut.duration(Motion.fast)}
    >
      {children}
    </Animated.View>
  );

  const groups = [
    { status: 'yes', label: 'In', heading: 'In', dot: c.success },
    { status: 'maybe', label: 'Maybe', heading: 'Maybe', dot: c.warning },
    { status: 'invited', label: 'Waiting', heading: 'Waiting', dot: c.chipStrong },
    { status: 'no', label: "Can't", heading: "Can't make it", dot: null },
  ] as const;
  const count = (s: Guest['status']) => guests.filter((g) => g.status === s).length;
  const asking = guests.filter((g) => g.status === 'requested');

  if (guests.length === 0) {
    return (
      <Text style={theme.type.bodySecondary}>
        {isHost ? 'Nobody has opened your invite yet. Share the link to get the party started.' : "Nobody's said they're going yet. Be the first."}
      </Text>
    );
  }

  return (
    <View style={{ gap: Space.md }}>
      {isHost && (
        <ChipRow<Filter>
          options={[{ value: 'all', label: 'All', count: guests.length - asking.length }, ...groups.map((g) => ({ value: g.status, label: g.label, count: count(g.status) }))]}
          value={filter}
          onChange={setFilter}
        />
      )}

      {isHost && asking.length > 0 && filter === 'all' && (
        <View style={{ gap: Space.sm }}>
          <Text style={theme.type.label}>Asked to join</Text>
          <ListGroup tone="alt">
            {asking.map((guest) => row(guest.user_id,
              <ListRow
                leading={<Avatar name={guest.full_name} url={guest.avatar_url} seed={guest.user_id} size={36} />}
                title={guest.full_name ?? 'Unknown'}
                subtitle={quoted(guest.additional_details)}
                trailing={
                  <View style={styles.actions}>
                    {onDecline && <Button title="Decline" variant="ghost" size="sm" accessibilityLabel={`Decline ${guest.full_name ?? ''}`} onPress={() => onDecline(guest)} />}
                    {onApprove && <Button title="Let in" size="sm" onPress={() => onApprove(guest)} />}
                  </View>
                }
              />,
            ))}
          </ListGroup>
        </View>
      )}

      {groups.map((g) => {
        const list = guests.filter((x) => x.status === g.status);
        // Guests only ever receive Going/Maybe rows, so empty groups simply don't show
        if (list.length === 0 || (filter !== 'all' && filter !== g.status)) return null;
        return (
          <View key={g.status} style={{ gap: Space.sm }}>
            <Text style={theme.type.label}>{g.heading} · {list.length}</Text>
            <ListGroup tone={isHost ? 'alt' : 'surface'}>
              {list.map((guest) => {
                const name = guest.full_name ?? (guest.no_account ? 'Someone' : 'Unknown');
                return row(guest.user_id,
                  <ListRow
                    leading={<Avatar name={guest.no_account ? null : guest.full_name} url={guest.avatar_url} seed={guest.user_id} size={36} />}
                    title={guest.no_account ? (
                      <View style={styles.anonTitle}>
                        <Text style={styles.anonName} numberOfLines={1}>{name}</Text>
                        <Chip label="no account" />
                      </View>
                    ) : name}
                    subtitle={quoted(guest.additional_details)}
                    subtitleLines={2}
                    trailing={
                      <View style={styles.actions}>
                        {g.dot && <View style={[styles.dot, { backgroundColor: g.dot }]} />}
                        {isHost && onRemove && (
                          <IconButton icon={guest.no_account ? 'close' : 'person-remove-outline'} label={`Remove ${guest.full_name ?? (guest.no_account ? 'Someone' : 'guest')}`} size={32} onPress={() => onRemove(guest)} />
                        )}
                      </View>
                    }
                  />,
                );
              })}
            </ListGroup>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  actions: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  anonTitle: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  anonName: { ...t.type.value, fontStyle: 'italic', color: t.colors.textSecondary, flexShrink: 1 },
}));
