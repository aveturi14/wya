import { rise } from '@/components/home/rise';
import Button from '@/components/ui/Button';
import EventThumb, { EVENT_THUMB_SIZE } from '@/components/ui/EventThumb';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import type { MyEvent } from '@/hooks/useMyEvents';
import { makeStyles } from '@/hooks/useTheme';
import { Event } from '@/lib/types';
import { format } from 'date-fns';
import { useRouter } from 'expo-router';
import { Fragment } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

// Where you stand with an event, in a few words
export function standing(e: MyEvent) {
  if (e.role === 'host') return 'Hosting';
  return { yes: "You're in", maybe: 'Maybe', no: "Can't go", requested: 'Asked to join' }[e.rsvpStatus ?? ''] ?? 'Invited';
}

// "Sat 9 Jan · 8 PM", or "Time TBD" while an open event is still picking a time
export function when(e: Pick<Event, 'date' | 'kind'>) {
  if (e.kind === 'open') return 'Time TBD';
  const d = new Date(e.date);
  return format(d, d.getMinutes() ? 'EEE d MMM · h:mm a' : 'EEE d MMM · h a');
}

/** Events as rows with a 48pt thumbnail (rule 7), on Home and Past events. `animate` is M9's first load. */
export default function EventRows({ events, animate }: { events: MyEvent[]; animate?: boolean }) {
  const styles = useStyles();
  const router = useRouter();
  const { isWide } = useLayout();
  const items = events.map((e, i) => {
    const invited = e.rsvpStatus === 'invited';
    const open = () => router.push(`/event/${e.id}`);
    return (
      <Animated.View key={e.id} entering={animate ? rise(i) : undefined}>
        <ListRow
          leading={<EventThumb title={e.title} theme={e.theme} imageUrl={e.cover_image} />}
          title={e.title}
          subtitle={`${when(e)} · ${standing(e)}`}
          subtitleLines={2}
          onPress={open}
          style={!isWide && { paddingHorizontal: 0 }}
          accessibilityLabel={`${e.title}, ${when(e)}, ${standing(e)}`}
          // Event colour stays on event pages (rule 3): Answer is a quiet button here
          trailing={invited ? <Button title="Answer" size="sm" variant="soft" onPress={open} accessibilityLabel={`Answer: ${e.title}`} /> : undefined}
          chevron={!invited}
        />
      </Animated.View>
    );
  });
  // Desktop: rows sit on a card (D5). Phones: straight on the page with hairlines (K1).
  return isWide ? <ListGroup>{items}</ListGroup> : (
    <View>{items.map((row, i) => <Fragment key={row.key}>{i > 0 && <View style={styles.hairline} />}{row}</Fragment>)}</View>
  );
}

const useStyles = makeStyles((t) => ({
  hairline: { height: 1, backgroundColor: t.colors.border, marginLeft: EVENT_THUMB_SIZE + Space.md },
}));
