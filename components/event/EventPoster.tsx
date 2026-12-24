import { fitTitle, PAGE_TRACKING } from '@/components/ui/Poster';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { makeStyles } from '@/hooks/useTheme';
import { Event, Profile } from '@/lib/types';
import { format } from 'date-fns';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';

/** The one line under the title, in the Chat, Money and Photos pill, and on Manage. */
export function eventWhen(event: Pick<Event, 'kind' | 'date' | 'end_date'>) {
  if (event.kind === 'open') return 'Time TBD';
  const end = event.end_date ? `–${format(new Date(event.end_date), 'h:mm a')}` : '';
  return `${format(new Date(event.date), 'EEE d MMM · h:mm a')}${end}`;
}

const MAX_TITLE = 38;
const TALL_PHOTO_MAX_HEIGHT = 420;

type Props = {
  event: Pick<Event, 'title' | 'cover_image' | 'poster_line' | 'kind' | 'date' | 'end_date'>;
  host: Pick<Profile, 'full_name'> | null;
  isHost: boolean;
  meta?: string; // the invite's own lines (place and full name), instead of "when · by"
  maxTitle?: number;
};

/**
 * The top of the event page (#394) and the invite: the photo in a rounded frame if there is one,
 * then the words on the plain page. No colour card and no backdrop, so both kinds look the same.
 */
export default function EventPoster({ event, host, isHost, meta, maxTitle = MAX_TITLE }: Props) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const { isWide, height: screenHeight } = useLayout();
  const [loaded, setLoaded] = useState<{ uri: string; ratio: number } | null>(null); // the photo's width ÷ height
  // A tall photo (a flyer) is shown whole so its words aren't cut off (#408); the rest fill a 4:3 frame
  const ratio = loaded && loaded.uri === event.cover_image ? loaded.ratio : 1;
  // On a phone, never more than half the screen, so the invite's answer buttons stay in view
  const maxHeight = isWide ? TALL_PHOTO_MAX_HEIGHT : Math.min(TALL_PHOTO_MAX_HEIGHT, screenHeight / 2);
  const tallWidth = ratio < 1 ? Math.min(width, maxHeight * ratio) : 0;
  const accent = event.poster_line || (isHost ? "you're hosting" : null);
  const by = isHost ? null : `by ${host?.full_name?.split(' ')[0] ?? 'the host'}`;
  const fit = fitTitle(event.title, width, maxTitle * 0.88 * 2, maxTitle, 22, PAGE_TRACKING);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {!!event.cover_image && (
        <Image
          testID="event-photo"
          source={{ uri: event.cover_image }}
          style={[styles.photo, tallWidth > 0 && { width: tallWidth, aspectRatio: ratio, alignSelf: 'center' }]}
          contentFit="cover"
          onLoad={({ source }) => setLoaded({ uri: event.cover_image!, ratio: source.width / source.height })}
          accessibilityIgnoresInvertColors
        />
      )}
      {!!accent && <Text style={styles.accent} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.5}>{accent}</Text>}
      {/* Fitted first; an ellipsis only if even the smallest size runs past three lines */}
      <Text
        style={[styles.title, width > 0 && { fontSize: fit.size, lineHeight: Math.round(fit.size * 0.92), letterSpacing: fit.size * PAGE_TRACKING }]}
        numberOfLines={3}
        allowFontScaling={false}
        accessibilityRole="header"
        accessibilityLabel={event.title}
      >
        {width > 0 && fit.fits ? fit.lines.join('\n') : event.title}
      </Text>
      <Text style={styles.meta}>{meta ?? [eventWhen(event), by].filter(Boolean).join(' · ')}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: Radius.lg, marginBottom: Space.md },
  accent: { ...t.type.accent, fontSize: 20, lineHeight: 24, color: t.colors.text },
  // theme.type.poster has no colour of its own (#391)
  title: { ...t.type.poster, color: t.colors.text, fontSize: MAX_TITLE, lineHeight: 36, letterSpacing: -0.8, marginTop: Space.xs, marginBottom: Space.sm },
  meta: { ...t.type.value, fontFamily: Fonts.bodySemiBold, fontSize: 13.5, lineHeight: 20 },
}));
