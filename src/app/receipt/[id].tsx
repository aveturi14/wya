import SplitPeople from '@/components/chat/SplitPeople';
import { WithTopBar } from '@/components/nav/AppTabBar';
import { ClaimedBar, ClaimList, PeopleStatus, ShareCard } from '@/components/receipts/ClaimView';
import DraftEditor, { Draft, draftCheck, draftFrom } from '@/components/receipts/DraftEditor';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import IconButton from '@/components/ui/IconButton';
import ImageLightbox from '@/components/ui/ImageLightbox';
import TabScreen from '@/components/ui/TabScreen';
import TextField from '@/components/ui/TextField';
import { Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { confirmAction, showAlert } from '@/lib/alert';
import { canUseDemoReceipt, DEMO_RECEIPT } from '@/lib/demoReceipt';
import { parseReceiptRows } from '@/lib/receiptRows';
import ReceiptOcr from '@/modules/receipt-ocr';
import { haptics } from '@/lib/haptics';
import { freshChannel } from '@/lib/realtime';
import {
  billMoney, firstName, getReceipt, parseCents, Receipt, ReceiptLine, receiptPhotoUrl, saveDraft, scanReceipt, ScanResult,
} from '@/lib/receipts';
import { errorHint, friendlyError } from '@/lib/errors';
import { offerPayidSetup } from '@/lib/payidPrompt';
import { supabase } from '@/lib/supabase';
import * as Crypto from 'expo-crypto';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

/**
 * A bill split by what each person had (Phase 8.18; docs/PHASE8.md).
 * - draft (payer only): check the lines wya read from the photo, then send
 * - claiming (everyone going): tick what you had, confirm your share; the payer locks it
 * - locked: each share is a split debt, paid through the pay page like any other
 */
export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();

  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanProblem, setScanProblem] = useState<Exclude<ScanResult, { ok: true }> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  // `line` is the one being changed (none when adding)
  const [lineEdit, setLineEdit] = useState<{ line: ReceiptLine | null; name: string; amount: string; kind: ReceiptLine['kind'] } | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  // Where the draft's lines came from, saved with the bill
  const [source, setSource] = useState<'model' | 'demo' | 'manual' | null>(null);
  const [viewer, setViewer] = useState<number | null>(null);
  const scanStarted = useRef(false);
  // Ticks still being saved: they go one at a time, and a reload mustn't undo the later ones
  const saving = useRef({ count: 0, queue: Promise.resolve() });

  usePageTitle(receipt?.description ?? 'Split the bill');
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(receipt ? `/event/${receipt.event_id}?tab=bills` : '/(tabs)/home'));

  const load = useCallback(async () => {
    try {
      const r = await getReceipt(id);
      if (saving.current.count) return;
      setReceipt(r);
      // The draft editor works on its own copy, refreshed only when the lines change underneath it (a scan)
      if (r?.status === 'draft') setDraft((d) => (d && d.lines.length > 0 ? d : draftFrom(r)));
      setLoadError(null);
    } catch (e) {
      // Keep what's on screen if a refresh fails; say why if there's nothing to show
      setLoadError(e);
    }
    setLoaded(true);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Ticks, confirmations and edits from other people's phones
  useEffect(() => {
    if (!receipt?.event_id || receipt.status === 'draft') return;
    const filter = `receipt_id=eq.${id}`;
    const channel = freshChannel(`receipt:${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_claims', filter }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_confirmations', filter }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_items', filter }, () => load())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'receipts', filter: `id=eq.${id}` }, () => load())
      // DELETEs can't be filtered (an unticked item); reloading is cheap
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'receipt_claims' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, receipt?.event_id, receipt?.status, load]);

  useEffect(() => {
    if (receipt?.image_path) receiptPhotoUrl(receipt.image_path).then(setPhoto);
  }, [receipt?.image_path]);

  // A fresh bill with a photo: read it straight away
  const runScan = useCallback(async () => {
    setScanning(true);
    setScanProblem(null);
    // On iPhone the photo is read on the phone; elsewhere (and without a build that has it) on the server
    if (ReceiptOcr) {
      try {
        const path = (await getReceipt(id))?.image_path;
        const url = path ? await receiptPhotoUrl(path) : null;
        if (!url) throw new Error('no photo');
        const read = parseReceiptRows(await ReceiptOcr.readRows(url));
        if (read.lines.length === 0) {
          setScanProblem({ ok: false, code: 'no_items', message: "Couldn't find any prices. Try a flatter, closer photo, or type the lines in." });
        } else {
          haptics.success();
          setSource('model');
          setDraft((d) => ({
            description: d?.description ?? '',
            lines: read.lines.map((l) => ({ ...l, key: Crypto.randomUUID() })),
            subtotal: read.subtotalCents == null ? '' : (read.subtotalCents / 100).toFixed(2),
            total: read.totalCents == null ? '' : (read.totalCents / 100).toFixed(2),
          }));
        }
      } catch {
        setScanProblem({ ok: false, code: 'failed', message: "Couldn't read it this time." });
      }
      setScanning(false);
      return;
    }
    const result = await scanReceipt(id);
    setScanning(false);
    if (!result.ok) { setScanProblem(result); return; }
    haptics.success();
    setSource('model');
    const r = await getReceipt(id);
    setReceipt(r);
    if (r) setDraft(draftFrom(r));
  }, [id]);
  useEffect(() => {
    if (receipt?.status === 'draft' && receipt.is_payer && receipt.image_path && !receipt.scan_source && receipt.lines.length === 0 && !scanStarted.current) {
      scanStarted.current = true;
      runScan();
    }
  }, [receipt, runScan]);

  const fillDemo = () => {
    setScanProblem(null);
    setSource('demo');
    setDraft({
      description: DEMO_RECEIPT.description,
      lines: DEMO_RECEIPT.lines.map((l) => ({ ...l, key: Crypto.randomUUID() })),
      subtotal: (DEMO_RECEIPT.subtotalCents / 100).toFixed(2),
      total: (DEMO_RECEIPT.totalCents / 100).toFixed(2),
    });
  };
  const typeItIn = () => {
    setScanProblem(null);
    setSource('manual');
    setDraft((d) => d ?? (receipt ? draftFrom(receipt) : null));
  };

  const send = async () => {
    if (!receipt || !draft) return;
    const check = draftCheck(draft);
    if (!check.ok || check.total == null) return;
    setBusy('send');
    try {
      await saveDraft(receipt.id, draft.lines, check.total, check.subtotal, draft.description, source ?? receipt.scan_source ?? 'manual');
      const { error } = await supabase.rpc('send_receipt', { p_receipt_id: receipt.id });
      if (error) throw error;
      haptics.success();
      setDraft(null);
      await load();
    } catch (e) {
      if (errorHint(e) === 'payid_required') offerPayidSetup(friendlyError(e));
      else showAlert("Couldn't send it", friendlyError(e, 'Try again'));
    } finally {
      setBusy(null);
    }
  };

  // Your ticks and how many of each you had, saved together (sending only the ticks would
  // turn "I had 2" back into "shared" on your other lines)
  const myClaims = (r: Receipt) => {
    const ids: string[] = [];
    const units: Record<string, number> = {};
    for (const l of r.lines) {
      if (l.kind !== 'item' || !user || !l.claimers.includes(user.id)) continue;
      ids.push(l.id);
      const u = l.claims?.find((c) => c.user_id === user.id)?.units;
      if (u != null) units[l.id] = u;
    }
    return { ids, units };
  };
  const saveClaims = (ids: string[], units: Record<string, number>) => {
    if (!receipt) return;
    const receiptId = receipt.id;
    saving.current.count += 1;
    saving.current.queue = saving.current.queue.then(async () => {
      const { error } = await supabase.rpc('set_receipt_claims', { p_receipt_id: receiptId, p_item_ids: ids, p_units: units });
      saving.current.count -= 1;
      if (error) {
        showAlert(error.hint === 'receipt_locked' ? 'This bill is locked'
          : error.hint === 'too_many_units' ? 'Someone just claimed those' : "Couldn't save that", error.message);
      }
      if (!saving.current.count) await load();
    });
    return saving.current.queue;
  };

  // Ticking is instant on screen; the database has the final say (and the share)
  const toggle = async (line: ReceiptLine) => {
    if (!receipt || !user) return;
    const { ids, units } = myClaims(receipt);
    const had = ids.includes(line.id);
    const next = had ? ids.filter((x) => x !== line.id) : [...ids, line.id];
    if (had) delete units[line.id];
    setReceipt({
      ...receipt,
      lines: receipt.lines.map((l) => (l.id !== line.id ? l : {
        ...l,
        claimers: had ? l.claimers.filter((c) => c !== user.id) : [...l.claimers, user.id],
        claims: had ? (l.claims ?? []).filter((c) => c.user_id !== user.id) : [...(l.claims ?? []), { user_id: user.id, units: null }],
      })),
    });
    await saveClaims(next, units);
  };

  // "3 wines: I had 2" (null: share whatever nobody else claimed)
  const setUnits = async (line: ReceiptLine, n: number | null) => {
    if (!receipt || !user) return;
    const { ids, units } = myClaims(receipt);
    if (!ids.includes(line.id)) ids.push(line.id);
    if (n == null) delete units[line.id]; else units[line.id] = n;
    setReceipt({
      ...receipt,
      lines: receipt.lines.map((l) => (l.id !== line.id ? l : {
        ...l, claims: (l.claims ?? []).map((c) => (c.user_id === user.id ? { ...c, units: n } : c)),
      })),
    });
    await saveClaims(ids, units);
  };

  const confirm = async (cents: number) => {
    setBusy('confirm');
    const { error } = await supabase.rpc('confirm_receipt_share', { p_receipt_id: id, p_expected_cents: cents });
    setBusy(null);
    if (error) showAlert(error.hint === 'share_changed' ? 'Your share just changed' : "Couldn't confirm", error.message);
    else haptics.success();
    load();
  };

  const payerCall = async (fn: 'lock_receipt' | 'unlock_receipt' | 'cancel_receipt', title: string) => {
    setBusy(fn);
    const { error } = await supabase.rpc(fn, { p_receipt_id: id });
    setBusy(null);
    if (error?.hint === 'payid_required') { offerPayidSetup(error.message); return false; }
    if (error) { showAlert(title, error.message); return false; }
    haptics.success();
    load();
    return true;
  };

  const lock = () => payerCall('lock_receipt', "Couldn't lock it");
  const unlock = async () => {
    const ok = await confirmAction('Reopen the bill?', "Everyone's ticks stay. Anyone whose share changes confirms again.", 'Reopen');
    if (ok) payerCall('unlock_receipt', "Couldn't reopen it");
  };
  const cancel = async () => {
    const ok = await confirmAction('Cancel this bill?', receipt?.status === 'locked'
      ? 'Anything still owed is let off. People who already paid you keep that between you.'
      : 'Nobody will owe anything for it.', 'Cancel bill', true);
    if (!ok) return;
    if (await payerCall('cancel_receipt', "Couldn't cancel it") && receipt?.status === 'draft') goBack();
  };

  const saveLine = async (remove = false) => {
    if (!lineEdit) return;
    const cents = parseCents(lineEdit.amount);
    if (!remove && (!lineEdit.name.trim() || cents == null || (lineEdit.kind === 'item' && cents <= 0))) {
      showAlert('Almost', 'A line needs a name and an amount.');
      return;
    }
    setBusy('line');
    const { error } = await supabase.rpc('edit_receipt_item', {
      p_receipt_id: id, p_item_id: lineEdit.line?.id, p_name: lineEdit.name, p_quantity: lineEdit.line?.quantity ?? 1,
      p_amount_cents: cents ?? undefined, p_kind: lineEdit.kind, p_delete: remove,
      // A percentage surcharge keeps following the items unless someone types a new amount
      p_rate_bp: cents === lineEdit.line?.amount_cents ? lineEdit.line.rate_bp ?? undefined : undefined,
    });
    setBusy(null);
    if (error) { showAlert("Couldn't change the bill", error.message); return; }
    setLineEdit(null);
    load();
  };

  let body;
  if (!loaded) {
    body = <View style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></View>;
  } else if (!receipt) {
    body = loadError
      ? <EmptyState icon="cloud-offline-outline" title="Couldn't load this bill" body={friendlyError(loadError)}
          action={<Button title="Try again" icon="refresh" variant="soft" onPress={load} />} />
      : <EmptyState icon="receipt-outline" title="Bill not found" body="It may have been cancelled, or it isn't shared with you yet." />;
  } else if (receipt.status === 'cancelled') {
    // Cancelling lets off what's owed; money already paid (or reported) stays between the two people
    const paid = !!receipt.split?.some((r) => !r.is_payer && r.status === 'paid');
    body = <EmptyState icon="close-circle-outline" title="This bill was cancelled" body={!paid ? 'Nobody owes anything for it.'
      : receipt.is_payer ? 'Nothing more is owed. Sort out payments already made with the people who paid you.'
      : `Nothing more is owed. Payments already made are sorted out with ${firstName(receipt.payer_name)}, who paid the bill.`} />;
  } else if (receipt.status === 'draft') {
    const check = draft ? draftCheck(draft) : null;
    const others = receipt.people.filter((p) => !p.is_payer).length;
    body = (
      <>
        <Header receipt={receipt} title="Split the bill" subtitle={`${receipt.event_title} · paid by you`} />
        {photo && <Button title="See the photo" icon="image-outline" variant="soft" size="sm" onPress={() => setViewer(0)} style={{ alignSelf: 'flex-start' }} />}
        {scanning ? (
          <Card style={styles.scanning}>
            <ActivityIndicator color={theme.colors.textSecondary} />
            <Text style={theme.type.value}>Reading the receipt…</Text>
            <Text style={theme.type.caption}>This takes a few seconds.</Text>
          </Card>
        ) : scanProblem ? (
          <Card style={{ gap: Space.md }}>
            <Text style={theme.type.cardTitle}>
              {scanProblem.code === 'not_configured' ? "Scanning isn't set up yet" : scanProblem.code === 'not_a_receipt' ? "That doesn't look like a receipt" : "Couldn't read it"}
            </Text>
            <Text style={theme.type.bodySecondary}>
              {scanProblem.code === 'not_configured' ? 'You can type the lines in instead.' : scanProblem.message || 'Try again, or type the lines in.'}
            </Text>
            {scanProblem.code !== 'not_configured' && <Button title="Try again" icon="refresh" variant="soft" onPress={runScan} />}
            <Button title="Type the lines in" variant="soft" onPress={typeItIn} />
            {canUseDemoReceipt(user?.email) && <Button title="Use the demo receipt" variant="ghost" onPress={fillDemo} />}
          </Card>
        ) : draft ? (
          <>
            {!receipt.image_path && draft.lines.length === 0 && canUseDemoReceipt(user?.email) && (
              <Button title="Use the demo receipt" variant="ghost" size="sm" onPress={fillDemo} style={{ alignSelf: 'flex-start' }} />
            )}
            <DraftEditor draft={draft} onChange={setDraft} />
            <Button
              title={others === 0 ? 'Nobody else is going yet' : `Send to the ${others === 1 ? '1 other person' : `${others} others`} who came`}
              icon="paper-plane"
              disabled={!check?.ok || others === 0}
              loading={busy === 'send'}
              onPress={send}
            />
          </>
        ) : null}
        <Button title="Cancel" variant="ghost" onPress={cancel} style={{ alignSelf: 'flex-start' }} />
      </>
    );
  } else {
    const locked = receipt.status === 'locked';
    const me = receipt.people.find((p) => p.user_id === user?.id);
    const myDebt = receipt.split?.find((r) => r.user_id === user?.id && r.obligation_id);
    const nobodyPaid = !!receipt.split?.every((r) => r.is_payer || r.status === 'owed');
    body = (
      <>
        <Header
          receipt={receipt}
          title={locked ? receipt.description : receipt.is_payer ? 'What did you have?' : `What did you have, ${firstName(me?.name, 'there')}?`}
          subtitle={locked
            ? `${billMoney(receipt.total_cents)} · locked · paid by ${receipt.is_payer ? 'you' : firstName(receipt.payer_name)}`
            : `Shared items split between everyone who ticks them. ${receipt.is_payer ? 'You' : firstName(receipt.payer_name)} paid ${billMoney(receipt.total_cents)}.`}
        />
        {/* The photo up top, so anyone can check the paper against the lines */}
        {photo && <Button title="See the receipt" icon="receipt-outline" variant="soft" size="sm" onPress={() => setViewer(0)} style={{ alignSelf: 'flex-start' }} />}

        {locked && receipt.split && (
          <Card style={{ gap: Space.sm }}>
            <SplitPeople rows={receipt.split} myId={user?.id} />
            {myDebt && (myDebt.status === 'owed' || myDebt.status === 'disputed') && (
              <Button title={`Pay ${firstName(receipt.payer_name)} ${billMoney(myDebt.share_cents)}`} icon="cash-outline" onPress={() => router.push(`/pay/${myDebt.obligation_id}`)} />
            )}
          </Card>
        )}

        {editing && receipt.is_payer && !locked && (
          <Card style={{ gap: Space.sm }}>
            <Text style={theme.type.cardTitle}>Edit the bill</Text>
            <Text style={theme.type.caption}>Tap a line to fix it. Ticks on other lines stay; anyone whose share changes confirms again.</Text>
            {lineEdit ? (
              <View style={{ gap: Space.sm }}>
                <TextField label={lineEdit.kind === 'item' ? 'Item' : 'Surcharge or discount'} value={lineEdit.name} onChangeText={(name) => setLineEdit({ ...lineEdit, name })} maxLength={80} />
                <TextField label="Amount" value={lineEdit.amount} onChangeText={(amount) => setLineEdit({ ...lineEdit, amount })} keyboardType="numbers-and-punctuation" placeholder="0.00" />
                <View style={styles.row}>
                  <Button title="Save" size="sm" onPress={() => saveLine()} loading={busy === 'line'} />
                  {lineEdit.line && <Button title="Remove" size="sm" variant="danger" onPress={() => saveLine(true)} />}
                  <Button title="Never mind" size="sm" variant="ghost" onPress={() => setLineEdit(null)} />
                </View>
              </View>
            ) : (
              <View style={styles.row}>
                <Button title="Add an item" icon="add" size="sm" variant="soft" onPress={() => setLineEdit({ line: null, name: '', amount: '', kind: 'item' })} />
                <Button title="Done" size="sm" variant="ghost" onPress={() => setEditing(false)} />
              </View>
            )}
          </Card>
        )}

        {!locked && <ClaimedBar receipt={receipt} />}
        <ClaimList
          receipt={receipt}
          myId={user?.id}
          editable={!locked}
          onToggle={toggle}
          onSetUnits={setUnits}
          onEditLine={editing && !locked ? (l) => setLineEdit({ line: l, name: l.name, amount: (l.amount_cents / 100).toFixed(2), kind: l.kind }) : undefined}
        />

        {!locked && (
          <>
            <ShareCard receipt={receipt} myId={user?.id} onConfirm={confirm} busy={busy === 'confirm'} />
            <Text style={theme.type.sectionHeading}>Who's confirmed</Text>
            <PeopleStatus receipt={receipt} myId={user?.id} />
          </>
        )}

        {receipt.is_payer && (
          <View style={{ gap: Space.sm }}>
            {!locked && (
              <>
                <Button title="Lock the split" icon="lock-closed" onPress={lock} disabled={receipt.blockers.length > 0} loading={busy === 'lock_receipt'} />
                {receipt.blockers.length > 0 && <Text style={theme.type.caption}>Not yet: {receipt.blockers.join(' · ')}.</Text>}
                {!editing && <Button title="Edit the bill" icon="create-outline" variant="soft" onPress={() => setEditing(true)} />}
              </>
            )}
            {locked && nobodyPaid && <Button title="Reopen the bill" icon="lock-open-outline" variant="soft" onPress={unlock} loading={busy === 'unlock_receipt'} />}
            <Button title="Cancel the bill" variant="ghost" onPress={cancel} style={{ alignSelf: 'flex-start' }} />
          </View>
        )}
        <Text style={theme.type.caption}>Once it's locked, everyone pays {receipt.is_payer ? 'you' : firstName(receipt.payer_name)} their exact share by PayID, straight from their bank.</Text>
      </>
    );
  }

  const page = (
    <TabScreen withTabBar={false} keyboardAvoiding contentContainerStyle={styles.content}>
      <View style={{ alignSelf: 'flex-start' }}><IconButton icon="chevron-back" label="Back" onPress={goBack} /></View>
      {body}
      <ImageLightbox images={photo ? [photo] : []} startIndex={viewer} onClose={() => setViewer(null)} />
    </TabScreen>
  );
  return <WithTopBar>{page}</WithTopBar>;
}

function Header({ receipt, title, subtitle }: { receipt: Receipt; title: string; subtitle: string }) {
  const { theme } = useTheme();
  // The last word in the serif, like the mockups ("Split the *bill*")
  const words = title.split(' ');
  const last = words.pop();
  return (
    <View style={{ gap: 4 }}>
      <Text style={theme.type.label}>Bill · {receipt.event_title}</Text>
      <Text style={theme.type.title} accessibilityRole="header">
        {words.join(' ')} <Text style={{ fontFamily: Fonts.serif, fontSize: 31 }}>{last}</Text>
      </Text>
      <Text style={theme.type.bodySecondary}>{subtitle}</Text>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  center: { paddingVertical: Space.xxxl, alignItems: 'center' },
  scanning: { alignItems: 'center', gap: Space.sm, paddingVertical: Space.xl },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, alignItems: 'center' },
}));
