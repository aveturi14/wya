import { Motion } from '@/constants/motion';
import { Fonts, Space, TOUCH } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { addDays, addMonths, format, getDaysInMonth, isAfter, isBefore, isSameDay, isSameMonth, startOfDay, startOfMonth } from 'date-fns';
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
 * No haptic on picking a day: MOTION.md keeps haptics to answers, swatches and tabs.
 */
export default function DayPicker({ value, onChange, min, max }: {
  value: Date | null;
  onChange: (day: Date) => void;
  min?: Date; // keep each field's existing limits
  max?: Date;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const earliest = min && startOfDay(min);
  const latest = max && startOfDay(max);
  const outOfRange = (d: Date) => (!!earliest && isBefore(d, earliest)) || (!!latest && isAfter(d, latest));
  // Keyboard moves stop at the field's limits instead of landing on a day that can't be picked
  const withinRange = (d: Date) => (earliest && isBefore(d, earliest) ? earliest : latest && isAfter(d, latest) ? latest : d);

  // Opens on the chosen day, or on today moved inside the limits (a field whose first day is months away)
  const [focusDay, setFocusDay] = useState(() => withinRange(startOfDay(value ?? new Date())));
  const [month, setMonth] = useState(() => startOfMonth(value ?? focusDay));
  const keyboardMoved = useRef(false); // a keyboard move, so focus should follow
  const dayRefs = useRef<Record<number, View | null>>({});
  const title = format(month, 'MMMM yyyy');
  const blanks = (month.getDay() + 6) % 7; // empty cells before day 1, Monday first
  const daysInMonth = getDaysInMonth(month);

  // The one day in the tab order (roving focus): the focused day if this month can pick it,
  // otherwise the month's first pickable day, so the calendar is never unreachable by keyboard
  const days = Array.from({ length: daysInMonth }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1));
  const tabDay = isSameMonth(focusDay, month) && !outOfRange(focusDay) ? focusDay : days.find((d) => !outOfRange(d));

  const goMonth = (step: number) => {
    const next = addMonths(month, step);
    setMonth(next);
    // Keep the focused day's number where the new month has it
    setFocusDay(new Date(next.getFullYear(), next.getMonth(), Math.min(focusDay.getDate(), getDaysInMonth(next))));
  };

  // A new month fades in (the grid itself stays, so keyboard focus survives the change).
  // The month title is a live region on Android and the web; iOS needs telling.
  const monthOpacity = useSharedValue(1);
  const monthFade = useAnimatedStyle(() => ({ opacity: monthOpacity.get() }));
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    monthOpacity.set(Motion.monthFadeFrom);
    monthOpacity.set(withTiming(1, { duration: Motion.base }));
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(title);
  }, [title, monthOpacity]);

  useEffect(() => {
    if (!keyboardMoved.current) return;
    keyboardMoved.current = false;
    (dayRefs.current[focusDay.getDate()] as unknown as { focus?: () => void } | null)?.focus?.();
  }, [focusDay, month]);

  const onKeyDown = (e: { key: string; preventDefault: () => void }) => {
    const byDays = KEY_DAYS[e.key];
    const byMonths = KEY_MONTHS[e.key];
    if (byDays === undefined && byMonths === undefined) return;
    e.preventDefault();
    const from = tabDay ?? focusDay;
    const target = withinRange(byDays !== undefined ? addDays(from, byDays) : addMonths(from, byMonths));
    keyboardMoved.current = true;
    setMonth(startOfMonth(target));
    setFocusDay(target);
  };

  const swipe = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onEnd((e) => { if (Math.abs(e.translationX) >= 36) runOnJS(goMonth)(e.translationX < 0 ? 1 : -1); });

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
      {/* On the web a gesture blocks scrolling that starts on it unless told which way the browser may still pan */}
      <GestureDetector gesture={swipe} touchAction="pan-y">
        <Animated.View style={[styles.grid, monthFade]} role="group" aria-label={title} {...({ onKeyDown } as object)}>
          {Array.from({ length: blanks }, (_, i) => <View key={`blank${i}`} style={styles.cell} />)}
          {days.map((day, i) => {
            const selected = !!value && isSameDay(day, value);
            const disabled = outOfRange(day);
            return (
              <View key={i} style={styles.cell}>
                <Pressable
                  ref={(r) => { dayRefs.current[i + 1] = r; }}
                  onPress={() => { setFocusDay(day); onChange(day); }}
                  disabled={disabled}
                  {...({ tabIndex: tabDay && isSameDay(day, tabDay) ? 0 : -1 } as object)}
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

const useStyles = makeStyles((t) => ({
  wrap: { gap: Space.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrows: { flexDirection: 'row', gap: Space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  week: { width: `${100 / 7}%`, textAlign: 'center' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 1 },
  day: { width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  num: { ...t.type.value, fontSize: 16, lineHeight: 20, fontVariant: ['tabular-nums'] },
  // Bold on glass: thin type loses its edge
  numOn: { fontFamily: Fonts.bodyBold },
  numOff: { textDecorationLine: 'line-through' },
}));
