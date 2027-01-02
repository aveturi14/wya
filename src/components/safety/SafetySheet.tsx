import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import ListRow, { IconSquare, ListGroup } from '@/components/ui/ListRow';
import PressableScale from '@/components/ui/PressableScale';
import Sheet from '@/components/ui/Sheet';
import TextField from '@/components/ui/TextField';
import { Space } from '@/constants/theme';
import { Place, ReportKind, ReportType, Safety } from '@/hooks/useSafety';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { friendlyError, isOffline } from '@/lib/errors';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { hidePerson, letBack, removeFrom, stopHiding } from './actions';

export type SafetyTarget = {
  kind: ReportKind;
  id: string; // the message, photo or person
  userId: string; // who it's from
  name: string;
  time?: string;
  text?: string; // a message's own words, quoted on the report
  start?: 'report'; // the photo viewer has its own menu
};

const TYPES: [ReportType, string][] = [
  ['spam', 'Spam'], ['harassment', 'Harassment'], ['nudity', 'Nudity'], ['hate', 'Hate or threats'], ['other', 'Something else'],
];

/**
 * The menu behind ••• on someone else's message or name, and the report (R1, R2, R7).
 * Mount it with a `key` per target.
 */
export default function SafetySheet({ safety, target, visible, onClose, onRemoveFromEvent }: {
  safety: Safety;
  target: SafetyTarget;
  visible: boolean;
  onClose: () => void;
  onRemoveFromEvent?: () => void; // the guest list's host, as the row's old button did
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [stage, setStage] = useState<'menu' | 'report' | 'done'>(target.start ?? 'menu');
  const [type, setType] = useState<ReportType>();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  // Opened again: back to the start (closing keeps what's shown while it slides away)
  const [was, setWas] = useState(visible);
  if (visible !== was) {
    setWas(visible);
    if (visible) { setStage(target.start ?? 'menu'); setType(undefined); setNote(''); setError(''); }
  }
  const { kind, name, userId } = target;
  const hidden = safety.isHidden(userId);
  const blocked = safety.blockedFrom(userId);
  const thing = kind === 'person' ? name : kind;

  // Every menu row closes the sheet once its change is saved
  const then = async (done: Promise<boolean>) => { if (await done) onClose(); };
  const send = async () => {
    if (!type) return;
    setSending(true);
    setError('');
    const failed = await safety.report(kind, target.id, type, note);
    setSending(false);
    if (!failed) setStage('done');
    else setError(isOffline(failed) ? 'You’re offline. Your report hasn’t been sent.' : friendlyError(failed));
  };

  const row = (icon: keyof typeof Ionicons.glyphMap, title: string, sub?: string, onPress?: () => void, danger?: boolean) => (
    <ListRow
      key={title}
      leading={<IconSquare icon={icon} color={danger ? theme.colors.dangerText : undefined} />}
      title={<Text style={[theme.type.value, danger && { color: theme.colors.dangerText }]}>{title}</Text>}
      subtitle={sub}
      subtitleLines={0}
      onPress={onPress}
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
    />
  );
  const placeRow = (place: Place) => blocked.includes(place)
    ? row('arrow-undo-outline', `Let ${name} back into ${place}`, undefined, () => then(letBack(safety, target, place)))
    : row('remove-circle-outline', kind === 'person' ? `Remove from ${place}` : `Remove ${name} from ${place}`, 'For everyone', () => then(removeFrom(safety, target, place)), true);

  let title = kind === 'person' ? name : `${name}’s ${kind}`;
  let subtitle: string | undefined = blocked.length ? `Removed from ${blocked.join(' and ')}` : undefined;
  if (stage === 'report') {
    title = `Report ${thing}`;
    subtitle = userId === safety.hostId
      ? `Only the wya team sees this. ${safety.hostName} hosts this event and won't see it.`
      : safety.isHost
        ? `The wya team reviews it within 24 hours. You can also remove ${name} yourself.`
        : "The wya team reviews it within 24 hours. The host won't know it was you.";
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={stage === 'done' ? undefined : title}
      subtitle={stage === 'done' ? undefined : subtitle}
      footer={stage === 'report'
        ? <Button title={error ? 'Try again' : 'Send report'} loading={sending} disabled={!type} onPress={send} />
        : stage === 'done' ? <Button title="Done" onPress={onClose} /> : undefined}
    >
      {stage === 'menu' && (
        <ListGroup tone="alt">
          {safety.reported(kind, target.id)
            ? row('checkmark-circle', 'You’ve reported this', 'The wya team has it')
            : row('flag-outline', `Report ${thing}`, undefined, () => setStage('report'))}
          {hidden
            ? row('eye-outline', `Stop hiding ${name}`, 'You’ll see their messages and photos again, in every event', () => then(stopHiding(safety, target)))
            : row('eye-off-outline', `Hide ${name}`, 'Only for you, in every event', () => then(hidePerson(safety, target)))}
          {safety.isHost && (kind === 'person' || kind === 'message') && placeRow('chat')}
          {safety.isHost && (kind === 'person' || kind === 'photo') && placeRow('photos')}
          {onRemoveFromEvent && row('person-remove-outline', 'Remove from event', 'They lose access to all of it', () => { onClose(); onRemoveFromEvent(); }, true)}
        </ListGroup>
      )}

      {stage === 'report' && (
        <>
          {kind === 'message' && (
            <Card tone="alt" style={{ gap: Space.xs }}>
              <Text style={theme.type.mono}>{`${name} · ${target.time}`}</Text>
              {!!target.text && <Text style={theme.type.body} numberOfLines={3}>{target.text}</Text>}
            </Card>
          )}
          <View accessibilityRole="radiogroup" accessibilityLabel="What's wrong?">
            <ListGroup tone="alt">
              {TYPES.map(([value, label]) => (
                <PressableScale
                  key={value}
                  onPress={() => setType(value)}
                  scaleTo={0.99}
                  style={styles.option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: type === value }}
                  accessibilityLabel={label}
                >
                  <Text style={[theme.type.value, { flex: 1 }]}>{label}</Text>
                  <Ionicons name={type === value ? 'radio-button-on' : 'radio-button-off'} size={22} color={type === value ? theme.colors.text : theme.colors.textMuted} />
                </PressableScale>
              ))}
            </ListGroup>
          </View>
          <TextField value={note} onChangeText={setNote} placeholder="Add a note (optional)" accessibilityLabel="Add a note (optional)" maxLength={500} />
          {!!error && (
            <View style={styles.error} accessibilityRole="alert">
              <Ionicons name="cloud-offline-outline" size={18} color={theme.colors.dangerText} />
              <Text style={[theme.type.caption, { color: theme.colors.dangerText, flex: 1 }]}>{error}</Text>
            </View>
          )}
        </>
      )}

      {stage === 'done' && (
        <>
          <EmptyState
            icon="checkmark-circle"
            title="Report sent"
            body={kind === 'person'
              ? 'The wya team reviews it within 24 hours.'
              : 'The wya team reviews it within 24 hours. It’s hidden for you now. Others can still see it while we check.'}
          />
          {kind === 'person' && !hidden && (
            <Button title={`Hide ${name} for me`} variant="soft" onPress={() => then(hidePerson(safety, target, false))} />
          )}
        </>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  option: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.md + 2, minHeight: 48 },
  error: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
}));
