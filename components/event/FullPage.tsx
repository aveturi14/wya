import { eventWhen } from '@/components/event/EventPoster';
import PressableScale from '@/components/ui/PressableScale';
import { useTopInset } from '@/components/ui/TabScreen';
import { Motion } from '@/constants/motion';
import { Radius, Space, TOUCH } from '@/constants/theme';
import { makeStyles } from '@/hooks/useTheme';
import { Event } from '@/lib/types';
import { Image } from 'expo-image';
import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, SlideInDown, SlideOutDown } from 'react-native-reanimated';

/**
 * Chat, Money or Photos on a phone (M22): a full page that slides up over the event. A pill
 * names the event and goes back; Reanimated skips the slide under Reduce Motion.
 */
export default function FullPage({ event, onClose, children }: { event: Event; onClose: () => void; children: ReactNode }) {
  const styles = useStyles();
  const inset = useTopInset();
  return (
    <Animated.View
      entering={SlideInDown.duration(Motion.slow).easing(Easing.out(Easing.cubic))}
      exiting={SlideOutDown.duration(Motion.base).easing(Easing.in(Easing.cubic))}
      style={[StyleSheet.absoluteFill, styles.page]}
    >
      <View style={{ paddingTop: inset + Space.sm, paddingBottom: Space.sm, alignItems: 'center', paddingHorizontal: Space.lg }}>
        <PressableScale onPress={onClose} haptic={false} style={styles.pill} accessibilityLabel={`Back to ${event.title}`}>
          {!!event.cover_image && <Image source={{ uri: event.cover_image }} style={styles.photo} contentFit="cover" accessibilityIgnoresInvertColors />}
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.title} numberOfLines={1}>{event.title}</Text>
            <Text style={styles.date} numberOfLines={1}>{eventWhen({ ...event, end_date: null })}</Text>
          </View>
        </PressableScale>
      </View>
      {children}
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  page: { backgroundColor: t.colors.background },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: Space.sm, maxWidth: '100%', minHeight: TOUCH,
    paddingVertical: Space.xs, paddingLeft: Space.xs + 2, paddingRight: Space.lg, borderRadius: Radius.pill,
    backgroundColor: t.colors.surface, ...t.shadow(2),
  },
  photo: { width: 36, height: 36, borderRadius: 18, marginRight: Space.xs },
  // The extra left padding stands in for the photo when there is none
  title: { ...t.type.value, fontFamily: t.type.sectionHeading.fontFamily, paddingLeft: Space.xs },
  date: { ...t.type.micro, paddingLeft: Space.xs },
}));
