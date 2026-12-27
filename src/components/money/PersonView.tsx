import { ConfirmPaymentSheet } from '@/components/dues/ConfirmPayments';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import EventThumb from '@/components/ui/EventThumb';
import Money from '@/components/ui/Money';
import PressableScale from '@/components/ui/PressableScale';
import { Radius, Space } from '@/constants/theme';
import { useObligations } from '@/hooks/useObligations';
import { useLargeText } from '@/hooks/useLargeText';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { Due, isSettledDue } from '@/lib/dues';
import { webUrl } from '@/lib/links';
import { billMoney, firstName } from '@/lib/receipts';
import * as Clipboard from 'expo-clipboard';
import { format } from 'date-fns';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { AmountSwap } from './PeopleList';
import { direction, history, Person, personName, remindText } from './people';

/** Remind is offered while they owe you something they haven't said they paid. */
export const canRemind = (p: Person) => p.dues.some((d) => d.direction === 'owed' && (d.state === 'owed' || d.state === 'disputed'));

/** Remind: wya sends nothing itself. It hands a filled-in message to the share sheet, or copies it on the web. */
export const remind = (p: Person) => shareReminder(remindText(p, (id) => webUrl(`pay/${id}`)), personName(p));

export async function shareReminder(message: string, who: string) {
  if (Platform.OS !== 'web') { await Share.share({ message }).catch(() => {}); return; }
  try {
    await Share.share({ message });
  } catch {
    // Most desktop browsers have no share sheet
    await Clipboard.setStringAsync(message);
    showAlert('Reminder copied', `Paste it to ${who} wherever you usually talk.`);
  }
}

/**
 * One person (M2, D6's right side): the netted amount big in Geist Mono with words, then
 * the open items and the settled ones, each naming its event and what it was for, then
 * a short history. No event colour beyond each item's thumbnail (rule 8).
 */
export default function PersonView({ person: p, onChange, header }: { person: Person; onChange?: () => void; header?: boolean }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const who = personName(p);
  const open = p.dues.filter((d) => !isSettledDue(d));
  const settled = p.dues.filter(isSettledDue);
  const lines = history(p);
  const words = p.net > 0 ? `${who} owes you` : p.net < 0 ? `You owe ${who}` : `You and ${who} are square`;
  const { obligations, reload } = useObligations();
  const [checking, setChecking] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);

  return (
    <View style={styles.wrap}>
      <View style={[styles.hero, header && styles.heroRow]}>
        {header && (
          <View style={styles.who}>
            <Avatar name={p.name} url={p.avatar} seed={p.id} size={40} />
            <View>
              <Text style={theme.type.cardTitle}>{who}</Text>
              <Text style={theme.type.caption}>{direction(p.net)}</Text>
            </View>
          </View>
        )}
        <View style={header ? styles.amountRight : styles.amountCentre}>
          {!header && <Text style={theme.type.caption}>{words}</Text>}
          <AmountSwap cents={Math.abs(p.net)} good={p.net > 0} size={header ? 36 : 44} align={header ? 'right' : 'center'} />
        </View>
      </View>

      {open.length > 0 && (
        <Section title="Open">
          {open.map((d, i) => <Item key={d.key} due={d} last={i === open.length - 1} onCheck={(id) => { setChecking(id); setSheet(true); }} />)}
        </Section>
      )}
      {settled.length > 0 && (
        <Section title="Settled">
          {settled.map((d, i) => <Item key={d.key} due={d} last={i === settled.length - 1} />)}
        </Section>
      )}
      {lines.length > 0 && (
        <View style={styles.history} accessibilityLabel={`History: ${lines.map((l) => l.text).join('. ')}`}>
          {lines.map((l) => (
            <View key={l.key} style={styles.historyLine}>
              <View style={styles.dot} />
              <Text style={theme.type.caption}>{l.text} · {format(new Date(l.at), 'd MMM')}</Text>
            </View>
          ))}
        </View>
      )}
      {header && canRemind(p) && <Button title={`Remind ${who}`} variant="soft" size="sm" onPress={() => remind(p)} style={{ alignSelf: 'flex-end' }} />}
      <ConfirmPaymentSheet
        obligation={obligations.find((o) => o.id === checking) ?? null}
        visible={sheet}
        onClose={() => setSheet(false)}
        onConfirmed={() => { reload(); onChange?.(); }}
        onDisputed={() => { reload(); onChange?.(); }}
      />
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { theme } = useTheme();
  const styles = useStyles();
  return (
    <View style={{ gap: Space.sm }}>
      <Text style={theme.type.label} accessibilityRole="header">{title}</Text>
      <View style={styles.list}>{children}</View>
    </View>
  );
}

/** What a line says under its name: event, then where it stands. */
function statusOf(d: Due) {
  const who = firstName(d.other_name, 'them');
  const owe = d.direction === 'owe';
  switch (d.state) {
    case 'pending': return d.claimed ? 'Bill still being split' : owe ? 'Tick what you had' : `${who} hasn't ticked yet`;
    case 'awaiting': return owe ? `Waiting for ${who} to confirm` : `${who} says they paid`;
    case 'disputed': return owe ? `${who} hasn't got it yet` : 'You said not yet';
    case 'excuse_pending': return 'Excuse sent';
    case 'paid': return d.paid_at ? `Paid ${format(new Date(d.paid_at), 'd MMM')}` : 'Paid';
    case 'waived': return 'Let off';
    default: return d.receipt_id ? 'From the receipt' : d.kind === 'collect' ? 'Collection' : d.kind === 'split' ? 'Split evenly' : 'Owed';
  }
}

function Item({ due: d, last, onCheck }: { due: Due; last: boolean; onCheck?: (obligationId: string) => void }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const large = useLargeText();
  const settled = isSettledDue(d);
  const words = settled ? (d.state === 'waived' ? 'let off' : 'paid') : d.direction === 'owe' ? 'you owe' : 'owes you';
  const sub = [d.description !== d.event_title ? d.event_title : null, statusOf(d)].filter(Boolean).join(' · ');

  const open = () => {
    if (d.collection_id) router.push(`/collect/${d.collection_id}`);
    else if (d.direction === 'owed' && d.state === 'awaiting' && d.obligation_id) onCheck?.(d.obligation_id);
    else if (d.receipt_id) router.push(`/receipt/${d.receipt_id}`);
    else if (d.direction === 'owe' && d.obligation_id) router.push(`/pay/${d.obligation_id}`);
    else router.push(`/event/${d.event_id}?tab=bills`);
  };

  const amount = (
    <View style={{ alignItems: large ? 'flex-start' : 'flex-end' }}>
      <Money value={`${d.state === 'pending' ? '≈ ' : ''}${billMoney(d.amount_cents)}`} tone={settled ? 'secondary' : 'text'} />
      <Text style={theme.type.caption}>{words}</Text>
    </View>
  );

  return (
    <PressableScale onPress={open} haptic={false} scaleTo={0.99} style={[styles.item, !last && styles.divider]}
      accessibilityLabel={`${d.description}, ${sub}: ${d.state === 'pending' ? 'about ' : ''}${billMoney(d.amount_cents)} ${words}`}>
      <EventThumb title={d.event_title} theme={d.event_theme} />
      <View style={styles.text}>
        <Text style={theme.type.value} numberOfLines={large ? undefined : 2}>{d.description}</Text>
        <Text style={theme.type.caption} numberOfLines={large ? undefined : 2}>{sub}</Text>
        {large && amount}
      </View>
      {!large && amount}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: Space.lg },
  hero: { backgroundColor: t.colors.surface, borderRadius: Radius.lg, padding: Space.lg, ...t.shadow(1) },
  heroRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: Space.md, flexShrink: 1 },
  amountCentre: { alignItems: 'center', gap: Space.xs },
  amountRight: { alignItems: 'flex-end', minWidth: 160 },
  list: { backgroundColor: t.colors.surface, borderRadius: Radius.lg, overflow: 'hidden', ...t.shadow(1) },
  item: { flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.md },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.border },
  text: { flex: 1, minWidth: 0, gap: 2 },
  history: { gap: 6, paddingHorizontal: Space.xs },
  historyLine: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.colors.border },
}));
