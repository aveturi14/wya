import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import EventThumb, { EVENT_THUMB_SIZE } from '@/components/ui/EventThumb';
import ListRow from '@/components/ui/ListRow';
import { Fonts, Radius } from '@/constants/theme';
import { EventWithRole, standing, when } from '@/hooks/useMyEvents';
import { makeStyles } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { format } from 'date-fns';
import { Text, View } from 'react-native';

/**
 * One event in a list on Home or All events: its photo, or the day and weekday (no
 * colour tiles with a word there). `parts` replaces the "when · where you stand" line.
 */
export default function EventRow({ event, parts, answer = event.rsvpStatus === 'invited', onPress }: {
  event: EventWithRole;
  parts?: string[];
  answer?: boolean;
  onPress: () => void;
}) {
  const line = parts ?? [when(event), standing(event)];
  return (
    <ListRow
      leading={event.cover_image
        ? <EventThumb title={event.title} theme={event.theme} imageUrl={event.cover_image} />
        : <DateBlock date={event.date} open={event.kind === 'open'} />}
      title={event.title}
      subtitle={line.join(' · ')}
      subtitleLines={2}
      onPress={onPress}
      accessibilityLabel={[event.title, ...line].join(', ')}
      // Event colour stays on event pages (rule 3): Answer is a quiet button here
      trailing={answer ? <Button title="Answer" size="sm" variant="soft" onPress={onPress} accessibilityLabel={`Answer: ${event.title}`} /> : undefined}
      chevron={!answer}
    />
  );
}

// Decorative: the row's own line says the date
function DateBlock({ date, open }: { date: string; open: boolean }) {
  const styles = useStyles();
  const d = new Date(date);
  return (
    <View style={styles.date} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text allowFontScaling={false} style={styles.day}>{open ? '?' : format(d, 'dd')}</Text>
      <Text allowFontScaling={false} style={styles.weekday}>{open ? 'TBD' : format(d, 'EEE').toUpperCase()}</Text>
    </View>
  );
}

/** A failed read says so: it must not look like "nothing planned" (HOME-E4). */
export function EventsFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <EmptyState
      icon="cloud-offline-outline"
      title="Couldn't load your events"
      body={friendlyError(error)}
      action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={onRetry} />}
    />
  );
}

const useStyles = makeStyles((t) => ({
  date: { width: EVENT_THUMB_SIZE, height: EVENT_THUMB_SIZE, borderRadius: Radius.md, backgroundColor: t.colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  day: { fontFamily: Fonts.bodyBold, fontSize: 18, lineHeight: 21, color: t.colors.text },
  weekday: { fontFamily: Fonts.bodyBold, fontSize: 10, lineHeight: 13, color: t.colors.textSecondary },
}));
