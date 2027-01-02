import { TimeControl, withTime } from '@/components/create/DayTimeField';
import GetPaidCard, { useMyPayid } from '@/components/dues/GetPaidCard';
import { useStartReceipt } from '@/components/money/useStartReceipt';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Chip from '@/components/ui/Chip';
import DayPicker from '@/components/ui/DayPicker';
import EventThumb from '@/components/ui/EventThumb';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import PressableScale from '@/components/ui/PressableScale';
import Sheet from '@/components/ui/Sheet';
import TextField from '@/components/ui/TextField';
import { StoredTheme } from '@/constants/eventThemes';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { billTotal, ParsedBillLine } from '@/lib/billText';
import { createCollection, firstName, MAX_PEOPLE, MAX_PER_PERSON_CENTS } from '@/lib/collections';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { offerPayidSetup } from '@/lib/payidPrompt';
import { formatMoney } from '@/lib/pledges';
import { billMoney, parseCents, SCAN_ELSEWHERE } from '@/lib/receipts';
import { supabase } from '@/lib/supabase';
import ReceiptOcr from '@/modules/receipt-ocr';
import { Ionicons } from '@expo/vector-icons';
import { addDays, format } from 'date-fns';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

const MAX_DAYS = 60;
const EVENT_FIELDS = 'id, title, theme, date, cover_image, host_id, kind';

type AskEvent = { id: string; title: string; theme: StoredTheme; date: string; cover_image: string | null; host_id: string; kind: string };
type Person = { id: string; name: string | null; avatarUrl?: string | null };
// Everyone going on the chosen event (me included when I am)
type Crowd = { eventId: string; people: Person[]; live: boolean };

/** What a command (or Manage) fills in before the sheet opens. */
export type AskPrefill = {
  kind?: 'before' | 'after';
  how?: 'items' | 'split';
  what?: string;
  total?: string;
  lines?: ParsedBillLine[];
};

// Default deadline: 2 days out at 6pm, or a day before the event if that's sooner
function defaultDeadline(eventDate?: string) {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  d.setHours(18, 0, 0, 0);
  if (eventDate) {
    const before = new Date(new Date(eventDate).getTime() - 24 * 3600_000);
    if (before.getTime() > Date.now() + 3600_000 && before < d) return before;
  }
  return d;
}

// "60", "60.50", "$60" → cents (positive only)
const parseAmount = (text: string) => {
  const cents = parseCents(text);
  return cents != null && cents > 0 ? cents : null;
};
const parseCount = (text: string) => {
  const n = Number(text.trim());
  return Number.isInteger(n) && n > 0 ? n : null;
};
const peopleWord = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/**
 * "Ask for money" (M5, J10 #324): the one way to ask. Before is a deposit (a collection:
 * only the host on an event, or anyone without one). After is a bill: tick what you had
 * (a receipt) or split evenly. Without `eventId` the person picks the event here.
 */
export default function AskSheet({ eventId, visible, onClose, prefill, onDone }: {
  eventId?: string;
  visible: boolean;
  onClose: () => void;
  prefill?: AskPrefill;
  onDone?: () => void; // something was asked for, so lists can reload
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const { payid, loaded: payidLoaded, failed: payidFailed, reload: reloadPayid } = useMyPayid();
  const { start, starting } = useStartReceipt(userId);

  const [events, setEvents] = useState<AskEvent[]>([]);
  const [goingTo, setGoingTo] = useState<Set<string>>(new Set());
  // undefined: not chosen yet (take the default); null: no event
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [choosing, setChoosing] = useState(false);
  const [crowd, setCrowd] = useState<Crowd | null>(null);
  const [failed, setFailed] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const [kind, setKind] = useState<'before' | 'after' | undefined>(prefill?.kind);
  const [how, setHow] = useState<'items' | 'split'>(prefill?.how ?? 'items');
  const [what, setWhat] = useState(prefill?.what ?? '');
  const [amount, setAmount] = useState('');
  const [total, setTotal] = useState(prefill?.total ?? '');
  const [minPeople, setMinPeople] = useState<string | null>(null); // null: everyone being asked
  const [maxPeople, setMaxPeople] = useState('');
  const [note, setNote] = useState('');
  const [due, setDue] = useState<Date | null>(null);
  const [calendar, setCalendar] = useState(false);
  const [more, setMore] = useState(false);
  const [out, setOut] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  // A command fills the sheet each time it opens it
  useEffect(() => {
    if (!prefill) return;
    setKind(prefill.kind);
    setHow(prefill.how ?? 'items');
    setWhat(prefill.what ?? '');
    setTotal(prefill.total ?? '');
    setOut(new Set());
  }, [prefill]);

  // Each time it opens: a fresh PayID check (they may have just added one) and the event(s)
  useEffect(() => { if (visible) reloadPayid(); }, [visible, reloadPayid]);
  useEffect(() => {
    if (!visible || !userId) return;
    let stale = false;
    (async () => {
      // shortcut: without an event the picker lists the newest 50; search it if anyone hosts more
      const query = supabase.from('events').select(EVENT_FIELDS);
      const [found, mine] = await Promise.all([
        eventId ? query.eq('id', eventId).maybeSingle() : query.neq('kind', 'collection').order('date', { ascending: false }).limit(50),
        eventId ? null : supabase.from('rsvps').select('event_id').eq('user_id', userId).eq('status', 'yes'),
      ]);
      if (stale) return;
      setFailed(found.error ?? mine?.error ?? null);
      setEvents([found.data ?? []].flat() as AskEvent[]);
      setGoingTo(new Set((mine?.data ?? []).map((r) => r.event_id)));
    })();
    return () => { stale = true; };
  }, [visible, userId, eventId, attempt]);

  const hosted = events.filter((e) => e.host_id === userId);
  // A deposit comes before the night, so the next one you host is the likeliest
  const nextHosted = [...hosted].reverse().find((e) => e.kind === 'open' || new Date(e.date).getTime() > Date.now());
  const onBills = events.filter((e) => e.host_id === userId || goingTo.has(e.id));
  const fixed = eventId ? events.find((e) => e.id === eventId) : undefined;
  const wantedKind = kind ?? (fixed && (fixed.host_id !== userId || new Date(fixed.date).getTime() < Date.now()) ? 'after' : 'before');
  const pickable = wantedKind === 'before' ? hosted : onBills;
  const fallback = wantedKind === 'before' ? nextHosted : onBills[0];
  const pickedId = eventId ?? (chosen === undefined ? fallback?.id ?? null : chosen);
  const event = fixed ?? pickable.find((e) => e.id === pickedId);

  useEffect(() => {
    if (!visible || !event) return;
    let stale = false;
    (async () => {
      const [guests, host, live] = await Promise.all([
        supabase.rpc('get_guest_list', { p_event_id: event.id }),
        supabase.from('profiles').select('full_name, avatar_url').eq('id', event.host_id).maybeSingle(),
        supabase.from('collections').select('id').eq('event_id', event.id).in('status', ['open', 'funded']).limit(1),
      ]);
      if (stale) return;
      setFailed(guests.error ?? null);
      if (guests.error) return;
      setCrowd({
        eventId: event.id,
        live: !!live.data?.length,
        people: [
          { id: event.host_id, name: host.data?.full_name ?? null, avatarUrl: host.data?.avatar_url },
          ...((guests.data ?? []) as { user_id: string; full_name: string | null; avatar_url: string | null; status: string; attended?: boolean | null }[])
            .filter((g) => g.status === 'yes' && g.attended !== false && g.user_id !== event.host_id)
            .map((g) => ({ id: g.user_id, name: g.full_name, avatarUrl: g.avatar_url })),
        ],
      });
    })();
    return () => { stale = true; };
  }, [visible, event?.id, event?.host_id, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const here = crowd && crowd.eventId === event?.id ? crowd : null;
  const others = here?.people.filter((p) => p.id !== userId) ?? [];
  const amGoing = !!here?.people.some((p) => p.id === userId);
  // Only the host collects before an event (decision 18); anyone going adds a bill after
  const canBefore = eventId ? !!event && event.host_id === userId : true;
  const canAfter = eventId ? amGoing || event?.host_id === userId : onBills.length > 0;
  const mode = canBefore && (wantedKind === 'before' || !canAfter) ? 'before' : 'after';
  const loading = !!eventId && !failed && (!event || !here);

  const cents = parseAmount(amount);
  const minText = minPeople ?? (others.length ? String(others.length) : '');
  const min = parseCount(minText);
  const max = maxPeople.trim() ? parseCount(maxPeople) : null;
  const maxBad = maxPeople.trim() !== '' && (max == null || max > MAX_PEOPLE || (min != null && max < min));
  const amountBad = amount.trim() !== '' && (cents == null || cents < 100 || cents > MAX_PER_PERSON_CENTS);
  const deadline = due ?? defaultDeadline(event && event.kind !== 'open' ? event.date : undefined);
  const tooFar = deadline.getTime() > Date.now() + MAX_DAYS * 24 * 3600_000;
  const past = deadline.getTime() <= Date.now();
  const taken = mode === 'before' && !!here?.live;
  const ready = !!what.trim() && cents != null && !amountBad && min != null && min <= MAX_PEOPLE && !maxBad && !past && !tooFar && !taken && !loading;

  const sharing = here?.people.filter((p) => p.id === userId || !out.has(p.id)) ?? [];
  const totalCents = parseAmount(total);
  const totalBad = total.trim() !== '' && (totalCents == null || totalCents > 1_000_000);
  const each = totalCents && sharing.length ? Math.round(totalCents / sharing.length) : 0;

  const reset = () => {
    setKind(undefined); setHow('items'); setWhat(''); setAmount(''); setTotal(''); setMinPeople(null);
    setMaxPeople(''); setNote(''); setDue(null); setCalendar(false); setMore(false); setOut(new Set()); setChosen(undefined);
  };

  const collect = async () => {
    if (!ready || cents == null || min == null) return;
    setSaving(true);
    try {
      const id = await createCollection({ eventId: event?.id, title: what.trim(), perPersonCents: cents, minPeople: min, maxPeople: max, deadline, note: note.trim() || null });
      haptics.success();
      reset();
      onClose();
      onDone?.();
      router.push(`/collect/${id}`);
    } catch (e) {
      showAlert("Couldn't start collecting", friendlyError(e));
    }
    setSaving(false);
  };

  const split = async () => {
    if (!event || !totalCents || totalBad || sharing.length < 2) return;
    setSaving(true);
    const { error } = await supabase.rpc('create_split', {
      p_event_id: event.id, p_description: what.trim() || 'Shared cost', p_total_cents: totalCents,
      // Everyone ticked: the database uses whoever is going
      p_participants: sharing.length === here?.people.length ? undefined : sharing.map((p) => p.id),
    });
    setSaving(false);
    if (error) {
      if (error.hint === 'payid_required') { onClose(); offerPayidSetup(error.message); }
      else showAlert('Could not split the bill', error.message);
      return;
    }
    haptics.success();
    reset();
    onClose();
    onDone?.();
  };

  // The lines typed after /bill become a draft the payer checks before anyone sees it
  const lines = prefill?.lines;
  const typed = async () => {
    if (!event || !lines) return;
    setSaving(true);
    const { data, error } = await supabase.rpc('create_bill', {
      p_event_id: event.id, p_items: lines, p_total_cents: billTotal(lines), p_description: what.trim() || undefined,
    });
    setSaving(false);
    if (error) { showAlert("Couldn't start the bill", error.message); return; }
    reset();
    onClose();
    onDone?.();
    router.push(`/receipt/${data}`);
  };

  const receipt = (way: 'camera' | 'library' | 'manual') =>
    event && start(event.id, way, what.trim(), () => { reset(); onClose(); onDone?.(); });

  // A failed read isn't "no PayID": the form stays, and the database still refuses if there's none
  const needsPayid = mode === 'before' && payidLoaded && !payidFailed && !payid;
  const toggle = (id: string) => setOut((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });

  let footer;
  if (failed || loading || (!canBefore && !canAfter) || needsPayid) footer = undefined;
  else if (mode === 'before') {
    footer = (
      <Button
        title={cents && !amountBad ? (others.length ? `Ask ${peopleWord(others.length)} for ${billMoney(cents)}` : `Ask for ${billMoney(cents)} each`) : 'Ask for money'}
        disabled={!ready}
        loading={saving}
        onPress={collect}
      />
    );
  } else if (!event) footer = undefined;
  else if (how === 'split') {
    const asked = sharing.length - 1;
    footer = (
      <Button
        title={asked < 1 ? 'Pick at least one other person' : totalCents && !totalBad ? `Ask ${peopleWord(asked)} for about ${billMoney(each)}` : 'Ask for money'}
        disabled={asked < 1 || !totalCents || totalBad}
        loading={saving}
        onPress={split}
      />
    );
  } else if (lines) {
    footer = <Button title="Check the bill" loading={saving} onPress={typed} />;
  } else {
    footer = (
      <>
        {ReceiptOcr ? (
          <>
            <Button title="Scan a receipt" icon="camera-outline" loading={starting} onPress={() => receipt('camera')} />
            <Button title="Type it in" icon="create-outline" variant="soft" onPress={() => receipt('manual')} />
            <Button title="Use a photo you took" variant="ghost" size="sm" onPress={() => receipt('library')} />
          </>
        ) : (
          // Web and Android don't read photos (#139): one can still go on the bill for others to see
          <>
            <Text style={theme.type.caption}>{SCAN_ELSEWHERE}</Text>
            <Button title="Type it in" icon="create-outline" onPress={() => receipt('manual')} />
            <Button title="Add a receipt photo" icon="image-outline" variant="soft" loading={starting} onPress={() => receipt('library')} />
          </>
        )}
      </>
    );
  }

  const chosenEvent = (
    <>
      {event && <EventThumb title={event.title} theme={event.theme} imageUrl={event.cover_image} />}
      <Text style={[theme.type.value, { flex: 1 }]} numberOfLines={2}>
        {event ? `${event.title}${here ? ` · ${here.people.length} going` : ''}` : mode === 'before' ? 'No event: share a link' : 'Pick an event'}
      </Text>
    </>
  );
  const eventRow = (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>Event</Text>
      {eventId ? <View style={styles.eventRow}>{chosenEvent}</View> : (
        <PressableScale haptic={false} onPress={() => setChoosing((v) => !v)} style={styles.eventRow}
          accessibilityRole="button" accessibilityLabel={`Event: ${event?.title ?? 'No event'}`} accessibilityState={{ expanded: choosing }}>
          {chosenEvent}
          <Ionicons name={choosing ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.textMuted} />
        </PressableScale>
      )}
      {choosing && !eventId && (
        <ListGroup tone="alt">
          {mode === 'before' && <ListRow title="No event: share a link" onPress={() => { setChosen(null); setChoosing(false); }} />}
          {pickable.map((e) => (
            <ListRow key={e.id} title={e.title} subtitle={e.kind === 'open' ? 'Time TBD' : format(new Date(e.date), 'EEE d MMM')}
              onPress={() => { setChosen(e.id); setOut(new Set()); setChoosing(false); }} />
          ))}
        </ListGroup>
      )}
    </View>
  );

  let body;
  if (failed) {
    body = (
      <View style={{ gap: Space.md }}>
        <Text style={theme.type.body}>{friendlyError(failed)}</Text>
        <Button title="Try again" variant="soft" onPress={() => { setFailed(null); setAttempt((n) => n + 1); }} />
      </View>
    );
  } else if (loading) {
    body = <Text style={theme.type.bodySecondary}>Loading…</Text>;
  } else if (!canBefore && !canAfter) {
    body = <Text style={theme.type.body}>Say you&apos;re in to add a bill here.</Text>;
  } else {
    body = (
      <View style={{ gap: Space.md }}>
        {canBefore && canAfter && (
          <View style={styles.chips} accessibilityRole="tablist">
            <Chip label="Before: a deposit" on={mode === 'before'} onPress={() => setKind('before')} />
            <Chip label="After: a bill" on={mode === 'after'} onPress={() => setKind('after')} />
          </View>
        )}
        {needsPayid ? (
          <View style={{ gap: Space.md }}>
            <Text style={theme.type.body}>First, add your PayID. That&apos;s where everyone sends their share.</Text>
            <GetPaidCard />
            <Button title="Done, carry on" variant="soft" onPress={reloadPayid} />
          </View>
        ) : mode === 'before' ? (
          <>
            <TextField label="For" value={what} onChangeText={setWhat} placeholder="Deposit for the table" maxLength={80} />
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <TextField label="Each" value={amount} onChangeText={setAmount} placeholder="$20.00" keyboardType="decimal-pad"
                  hint={amountBad ? `Between $1 and ${formatMoney(MAX_PER_PERSON_CENTS)}` : undefined} />
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.fieldLabel}>Due</Text>
                <PressableScale haptic={false} onPress={() => setCalendar((v) => !v)} style={styles.dueButton}
                  accessibilityRole="button" accessibilityLabel={`Due ${format(deadline, 'EEEE d MMMM, h:mm a')}`} accessibilityState={{ expanded: calendar }}>
                  <Text style={theme.type.value}>{format(deadline, 'EEE d MMM')}</Text>
                </PressableScale>
              </View>
            </View>
            {calendar && (
              <Card style={{ padding: Space.sm, gap: Space.sm }}>
                <DayPicker value={deadline} min={new Date()} max={addDays(new Date(), MAX_DAYS)} onChange={(day) => setDue(withTime(day, deadline))} />
                <TimeControl label="Due" value={deadline} onChange={setDue} />
              </Card>
            )}
            {(past || tooFar) && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]}>Pick a time in the next {MAX_DAYS} days</Text>}
            {eventRow}
            <TextField label="Need at least" value={minText} onChangeText={setMinPeople} placeholder="6 people" keyboardType="number-pad" hint="Not counting you" />
            {more ? (
              <>
                <TextField label="At most" optional value={maxPeople} onChangeText={setMaxPeople} placeholder="No limit" keyboardType="number-pad"
                  hint={maxBad ? (max != null && max > MAX_PEOPLE ? `Can't be more than ${MAX_PEOPLE}` : "Can't be less than the minimum") : 'Joins stop once it fills up'} />
                <TextField label="Where you'll book" optional value={note} onChangeText={setNote} placeholder="kartworld.com.au, Saturday 2pm" maxLength={200} />
              </>
            ) : (
              <Button title="More options" variant="ghost" size="sm" onPress={() => setMore(true)} style={{ alignSelf: 'flex-start' }} />
            )}
            {taken && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]}>There&apos;s already a collection going on this event.</Text>}
            {cents != null && min != null && (
              <View style={styles.summary}>
                <Ionicons name="information-circle-outline" size={16} color={theme.colors.textSecondary} style={{ marginTop: 1 }} />
                <Text style={[theme.type.caption, { flex: 1 }]}>
                  Funded once {min} {min === 1 ? 'person has' : 'people have'} paid you and you&apos;ve confirmed it: {formatMoney(cents * min)}.
                  If that hasn&apos;t happened by the deadline, it closes, and you sort it out with anyone who paid. The amount can&apos;t change once someone joins.
                </Text>
              </View>
            )}
          </>
        ) : (
          <>
            {!lines && (
              <View style={styles.chips} accessibilityRole="tablist">
                <Chip label="Tick what you had" on={how === 'items'} onPress={() => setHow('items')} />
                <Chip label="Split evenly" on={how === 'split'} onPress={() => setHow('split')} />
              </View>
            )}
            <TextField label="For" optional value={what} onChangeText={setWhat} placeholder="Lucio's bill" maxLength={80} />
            {how === 'split' && !lines && (
              <TextField label="Total you paid" value={total} onChangeText={setTotal} placeholder="$120.00" keyboardType="decimal-pad"
                hint={totalBad ? 'Between $0.01 and $10,000' : undefined} />
            )}
            {eventRow}
            {lines ? (
              <ListGroup tone="alt">
                {lines.map((l, i) => <ListRow key={i} title={l.quantity > 1 ? `${l.name} ×${l.quantity}` : l.name} trailing={<Text style={styles.amount}>{billMoney(l.amount_cents)}</Text>} />)}
              </ListGroup>
            ) : how === 'split' && here && (
              <>
                <ListGroup tone="alt">
                  {here.people.map((p) => {
                    const me = p.id === userId;
                    const on = me || !out.has(p.id);
                    return (
                      <ListRow
                        key={p.id}
                        onPress={me ? undefined : () => toggle(p.id)}
                        accessibilityLabel={`${p.name ?? 'Someone'}, ${me ? 'you paid, always in' : on ? 'in' : 'not in'}`}
                        leading={<Avatar name={p.name} url={p.avatarUrl} seed={p.id} size={36} />}
                        title={me ? `${firstName(p.name, 'You')} (you)` : p.name ?? 'Someone'}
                        subtitle={me ? 'You paid, so you share it' : on ? (each ? `About ${billMoney(each)}` : 'In') : 'Not in this one'}
                        trailing={<Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? theme.colors.text : theme.colors.textMuted} />}
                      />
                    );
                  })}
                </ListGroup>
                <Text style={theme.type.caption}>Untick anyone who had none of it. They won&apos;t be asked to pay.</Text>
              </>
            )}
          </>
        )}
      </View>
    );
  }

  const title = (
    <Text style={theme.type.heading} accessibilityRole="header">
      Ask for <Text style={{ fontFamily: Fonts.serif }}>money</Text>
    </Text>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={title} footer={footer}>
      {body}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: Space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  fieldLabel: { fontFamily: Fonts.bodySemiBold, fontSize: 13, color: t.colors.textSecondary },
  dueButton: { minHeight: 46, justifyContent: 'center', paddingHorizontal: Space.md, borderRadius: Radius.md, backgroundColor: t.colors.surfaceAlt },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, minHeight: 52, padding: 4, paddingHorizontal: Space.sm, borderRadius: Radius.md, backgroundColor: t.colors.surfaceAlt },
  amount: { fontFamily: Fonts.mono, fontSize: 14, color: t.colors.text },
  summary: { flexDirection: 'row', gap: Space.sm, padding: Space.md, borderRadius: Radius.md, backgroundColor: t.colors.surfaceAlt },
}));
