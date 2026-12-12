import { Motion } from '@/constants/motion';
import { Fonts, Space, TOUCH } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { haptics } from '@/lib/haptics';
import { addDays, addMonths, format, getDaysInMonth, isAfter, isBefore, isSameDay, startOfDay, startOfMonth } from 'date-fns';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import GlassPill from './GlassPill';
import IconButton from './IconButton';

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const KEY_DAYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const KEY_MONTHS: Record<string, number> = { PageUp: -1, PageDown: 1 };

/**
 * wya's one calendar for choosing a day (rule 12, decision 10; MOTION.md "Date picker").
 * Month arrows or a sideways swipe browse; the chosen day keeps the glass pill until
 * another is picked. It rebuilds what the system picker gave for free: full dates for
 * VoiceOver, keyboard arrows and Page Up/Down, 44pt targets. Time stays on the system picker.
 */
export default function DayPicker({ value, onChange, min, max }: {
  value: Date | null;
  onChange: (day: Date) => void;
  min?: Date; // keep each field's existing limits
  max?: Date;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [month, setMonth] = useState(() => startOfMonth(value ?? new Date()));
  const [focus, setFocus] = useState(() => startOfDay(value ?? new Date()));
  const moved = useRef(false); // a keyboard move, so focus should follow
  const refs = useRef<Record<number, View | null>>({});
  const title = format(month, 'MMMM yyyy');

  const off = (d: Date) => (!!min && isBefore(d, startOfDay(min))) || (!!max && isAfter(d, startOfDay(max)));

  const goMonth = (step: number) => {
    const next = addMonths(month, step);
    setMonth(next);
    // Keep the focused day's number where the new month has it
    setFocus(new Date(next.getFullYear(), next.getMonth(), Math.min(focus.getDate(), getDaysInMonth(next))));
  };

  // A new month fades in (the grid itself stays, so keyboard focus survives the change).
  // The month title is a live region on Android and the web; iOS needs telling.
  const enter = useSharedValue(1);
  const fade = useAnimatedStyle(() => ({ opacity: enter.get() }));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    enter.set(0.5);
    enter.set(withTiming(1, { duration: Motion.base }));
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(title);
  }, [title, enter]);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    (refs.current[focus.getDate()] as unknown as { focus?: () => void } | null)?.focus?.();
  }, [focus, month]);

  const onKeyDown = (e: { key: string; preventDefault: () => void }) => {
    const days = KEY_DAYS[e.key];
    const months = KEY_MONTHS[e.key];
    if (days === undefined && months === undefined) return;
    e.preventDefault();
    const target = days !== undefined ? addDays(focus, days) : addMonths(focus, months);
    moved.current = true;
    setMonth(startOfMonth(target));
    setFocus(target);
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onEnd((e) => { if (Math.abs(e.translationX) >= 36) runOnJS(goMonth)(e.translationX < 0 ? 1 : -1); });

  const lead = (month.getDay() + 6) % 7; // Monday first
  const count = getDaysInMonth(month);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={theme.type.cardTitle} accessibilityRole="header" accessibilityLiveRegion="polite" aria-live="polite">{title}</Text>
        <View style={styles.arrows}>
          <IconButton icon="chevron-back" label="Previous month" onPress={() => goMonth(-1)} />
          <IconButton icon="chevron-forward" label="Next month" onPress={() => goMonth(1)} />
        </View>
      </View>
      <View style={styles.grid} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEK.map((d) => <Text key={d} style={[theme.type.micro, styles.week]}>{d}</Text>)}
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.grid, fade]} role="group" aria-label={title} {...({ onKeyDown } as object)}>
          {Array.from({ length: lead }, (_, i) => <View key={`gap${i}`} style={styles.cell} />)}
          {Array.from({ length: count }, (_, i) => {
            const day = new Date(month.getFullYear(), month.getMonth(), i + 1);
            const selected = !!value && isSameDay(day, value);
            const disabled = off(day);
            return (
              <View key={i} style={styles.cell}>
                <Pressable
                  ref={(r) => { refs.current[i + 1] = r; }}
                  onPress={() => { haptics.select(); setFocus(day); onChange(day); }}
                  disabled={disabled}
                  // One day in the tab order (roving focus); arrows move between them
                  {...({ tabIndex: isSameDay(day, focus) ? 0 : -1 } as object)}
                  style={styles.day}
                  accessibilityRole="button"
                  accessibilityLabel={format(day, 'EEEE, d MMMM yyyy')}
                  accessibilityState={{ selected, disabled }}
                  aria-pressed={selected}
                >
                  {selected && <GlassPill />}
                  <Text style={[styles.num, { color: disabled ? theme.colors.textMuted : theme.colors.text }, selected && styles.numOn, disabled && styles.numOff]}>{i + 1}</Text>
                </Pressable>
              </View>
            );
          })}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { gap: Space.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrows: { flexDirection: 'row', gap: Space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  week: { width: `${100 / 7}%`, textAlign: 'center' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 1 },
  day: { width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: Fonts.bodyMedium, fontSize: 16, fontVariant: ['tabular-nums'] },
  // Semibold on glass: thin type loses its edge
  numOn: { fontFamily: Fonts.bodyBold },
  numOff: { textDecorationLine: 'line-through' },
}));
