import { arrive, rise } from '@/components/home/rise';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Chip, { ChipRow } from '@/components/ui/Chip';
import IconButton from '@/components/ui/IconButton';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { Motion } from '@/constants/motion';
import type { Safety } from '@/hooks/useSafety';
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
export default function GuestList({ guests, isHost, onRemove, onApprove, onDecline, safety, host, onMore }: {
  guests: Guest[];
  isHost: boolean;
  onRemove?: (guest: Guest) => void;
  // Host: people asking to join through a link that needs approval
  onApprove?: (guest: Guest) => void;
  onDecline?: (guest: Guest) => void;
  // Report, hide and remove (#565): ••• on everyone but you
  safety?: Safety;
  host?: Guest; // on the list with their own ••• (they have no RSVP row)
  onMore?: (guest: Guest) => void;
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

  const more = (guest: Guest) => onMore && guest.user_id !== safety?.userId && (
    <IconButton icon="ellipsis-horizontal" tone="plain" label={`More for ${guest.full_name ?? 'Unknown'}`} onPress={() => onMore(guest)} />
  );
  // Your own row says so; the host's says what they turned off
  const about = (guest: Guest) => {
    const off = isHost ? safety?.blockedFrom(guest.user_id) ?? [] : [];
    if (off.length) return `Removed from ${off.join(' and ')}`;
    return quoted(guest.additional_details) ?? (!isHost && guest.user_id === safety?.userId ? 'You' : undefined);
  };
  const hiddenChip = (guest: Guest) => safety?.isHidden(guest.user_id) && <Chip label="Hidden" style={styles.chip} />;
  const hostRow = host && (
    <ListGroup tone={isHost ? 'alt' : 'surface'}>
      <ListRow
        leading={<Avatar name={host.full_name} url={host.avatar_url} seed={host.user_id} size={36} />}
        title={host.full_name ?? 'Unknown'}
        titleLines={0}
        trailing={<View style={styles.actions}>{hiddenChip(host)}<Chip label="host" style={styles.chip} />{more(host)}</View>}
      />
    </ListGroup>
  );

  if (guests.length === 0) {
    return (
      <View style={{ gap: Space.md }}>
        {hostRow}
        <Text style={theme.type.bodySecondary}>
          {isHost ? 'Nobody has opened your invite yet. Share the link to get the party started.' : "Nobody's said they're going yet. Be the first."}
        </Text>
      </View>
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

      {filter === 'all' && hostRow}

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
                    titleLines={0}
                    subtitle={about(guest)}
                    subtitleLines={2}
                    trailing={
                      <View style={styles.actions}>
                        {hiddenChip(guest)}
                        {g.dot && <View style={[styles.dot, { backgroundColor: g.dot }]} />}
                        {guest.no_account
                          ? isHost && onRemove && <IconButton icon="close" label={`Remove ${guest.full_name ?? 'Someone'}`} size={32} onPress={() => onRemove(guest)} />
                          : more(guest)}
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
  chip: { alignSelf: 'center' },
  anonTitle: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  anonName: { ...t.type.value, fontStyle: 'italic', color: t.colors.textSecondary, flexShrink: 1 },
}));
