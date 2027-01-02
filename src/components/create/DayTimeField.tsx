import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import DayPicker from '@/components/ui/DayPicker';
import PressableScale from '@/components/ui/PressableScale';
import { Radius, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { format, startOfDay } from 'date-fns';
import { ReactNode, useState } from 'react';
import { Platform, Text, View } from 'react-native';

let DateTimePicker: any = null;
if (Platform.OS !== 'web') {
  DateTimePicker = require('@react-native-community/datetimepicker').default;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The same day at another time of day. */
export function withTime(day: Date, time: Date) {
  const d = new Date(day);
  d.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return d;
}

/**
 * The time of day, on the system's own picker (MOTION.md: time stays native).
 * Web uses the browser's time input; iPhone a wheel that closes on Done; Android a dialog.
 */
export function TimeControl({ label, value, onChange }: { label: string; value: Date; onChange: (d: Date) => void }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') {
    return (
      <input
        type="time"
        aria-label={`${label} time`}
        value={`${pad(value.getHours())}:${pad(value.getMinutes())}`}
        onChange={(e) => {
          const [h, m] = e.target.value.split(':').map(Number);
          if (Number.isFinite(h) && Number.isFinite(m)) onChange(withTime(value, new Date(2000, 0, 1, h, m)));
        }}
        style={webInput(theme)}
      />
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <PressableScale onPress={() => setOpen((o) => !o)} haptic={false} style={styles.button} accessibilityRole="button" accessibilityLabel={`${label} time, ${format(value, 'h:mm a')}`}>
        <Ionicons name="time-outline" size={16} color={theme.colors.text} />
        <Text style={theme.type.value}>{format(value, 'h:mm a')}</Text>
      </PressableScale>
      {open && DateTimePicker && (
        <View>
          <DateTimePicker
            value={value}
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            themeVariant={theme.isDark ? 'dark' : 'light'}
            onValueChange={(_: unknown, d: Date) => {
              onChange(withTime(value, d));
              // Android's dialog is done after one pick; the iOS wheel fires on every move, so it stays until Done
              if (Platform.OS !== 'ios') setOpen(false);
            }}
            onDismiss={() => setOpen(false)}
          />
          {Platform.OS === 'ios' && <Button title="Done" variant="soft" size="sm" onPress={() => setOpen(false)} style={{ alignSelf: 'flex-end' }} />}
        </View>
      )}
    </View>
  );
}

/**
 * A day and a time of day: the day on wya's one calendar (rule 12), the time on the
 * system picker. Picking a day keeps the time. `min` stops days before it (new events only).
 */
export default function DayTimeField({ label, value, onChange, min, after }: {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
  min?: Date;
  after?: ReactNode; // under the row, e.g. "Not sure yet?"
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <PressableScale
          onPress={() => setOpen((o) => !o)}
          haptic={false}
          style={[styles.button, { flex: 1.3 }]}
          accessibilityRole="button"
          accessibilityLabel={`${label} date, ${format(value, 'EEEE d MMMM')}`}
          accessibilityState={{ expanded: open }}
        >
          <Ionicons name="calendar-clear-outline" size={16} color={theme.colors.text} />
          <Text style={theme.type.value}>{format(value, 'EEE d MMM')}</Text>
        </PressableScale>
        <View style={styles.time}><TimeControl label={label} value={value} onChange={onChange} /></View>
      </View>
      {open && (
        <Card style={styles.calendar}>
          <DayPicker
            value={value}
            min={min ? startOfDay(min) : undefined}
            onChange={(day) => { onChange(withTime(day, value)); setOpen(false); }}
          />
        </Card>
      )}
      {after}
    </View>
  );
}

function webInput(t: ReturnType<typeof useTheme>['theme']) {
  return {
    // iPhone browsers size their own time control as content-box whatever boxSizing says, so it ran off the screen
    appearance: 'none',
    ...t.type.input, backgroundColor: t.colors.surface,
    border: `1px solid ${t.isDark ? t.colors.outline : t.colors.border}`, borderRadius: Radius.md,
    padding: '0 12px', height: 46, width: '100%', minWidth: 0, boxSizing: 'border-box', colorScheme: t.isDark ? 'dark' : 'light', outline: 'none', cursor: 'pointer',
  } as any;
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: Space.sm },
  row: { flexDirection: 'row', gap: Space.sm, alignItems: 'flex-start' },
  button: {
    flexDirection: 'row', alignItems: 'center', gap: Space.sm, backgroundColor: t.colors.surface, borderRadius: Radius.md,
    paddingHorizontal: Space.md + 2, minHeight: 46, borderWidth: 1, borderColor: t.isDark ? t.colors.outline : t.colors.border,
  },
  time: { flex: 1, minWidth: 96 }, // "10:00 PM" on a 320-wide phone
  calendar: { padding: Space.sm },
}));
