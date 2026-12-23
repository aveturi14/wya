import PosterField from '@/components/ui/PosterField';
import PressableScale, { HOVER_DIM } from '@/components/ui/PressableScale';
import { useTopInset } from '@/components/ui/TabScreen';
import { eventLead, PHOTO_INK, POSTER_PILL } from '@/constants/eventThemes';
import { Space, TOUCH } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { TOP_BAR_SPACE } from '@/hooks/useTabBarSpace';
import { Event, Profile } from '@/lib/types';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { View } from 'react-native';

/** The one line under the title, and in the Chat, Money and Photos title bar. */
export function eventWhen(event: Pick<Event, 'kind' | 'date' | 'end_date'>) {
  if (event.kind === 'open') return 'Time TBD';
  const end = event.end_date ? `–${format(new Date(event.end_date), 'h:mm a')}` : '';
  return `${format(new Date(event.date), 'EEE d MMM · h:mm a')}${end}`;
}

/** The top of the Details tab: back and ••• over the event's full-bleed poster (G7, D2, P2). */
export default function EventPoster({ event, host, isHost, onBack, onMore, endInset }: {
  event: Event;
  host: Profile | null;
  isHost: boolean;
  onBack: () => void;
  onMore?: () => void;
  endInset?: number; // room for the desktop rail
}) {
  const { isWide } = useLayout();
  const inset = useTopInset();
  // On the poster, so the poster's ink (never theme text): white on a photo
  const ink = event.cover_image ? PHOTO_INK : eventLead(event.theme).ink;
  const round = (icon: 'chevron-back' | 'ellipsis-horizontal', label: string, onPress: () => void) => (
    <PressableScale
      onPress={onPress}
      haptic={false}
      accessibilityLabel={label}
      style={{ width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: POSTER_PILL }}
      hoverStyle={HOVER_DIM}
    >
      <Ionicons name={icon} size={20} color={ink} />
    </PressableScale>
  );
  const by = isHost ? null : `by ${host?.full_name?.split(' ')[0] ?? 'the host'}`;

  return (
    // Under the floating top bar on a laptop
    <View style={isWide && { paddingTop: Math.max(0, TOP_BAR_SPACE - Math.max(inset, Space.md)) }}>
    <PosterField
      theme={event.theme}
      imageUrl={event.cover_image}
      title={event.title}
      accent={event.poster_line || (isHost ? "you're hosting" : null)}
      meta={[eventWhen(event), by].filter(Boolean).join(' · ')}
      endInset={endInset}
      top={
        // Clear of the desktop rail so ••• isn't hidden behind it
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingRight: endInset }}>
          {round('chevron-back', 'Back', onBack)}
          {onMore && round('ellipsis-horizontal', 'More', onMore)}
        </View>
      }
    />
    </View>
  );
}
