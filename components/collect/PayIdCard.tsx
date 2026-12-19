import { Avatar } from '@/components/ui/Avatar';
import { otherName, reasonLine } from '@/components/dues/payText';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Money from '@/components/ui/Money';
import PressableScale from '@/components/ui/PressableScale';
import { Fonts, Radius, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { getProvider, ProviderId } from '@/lib/payments';
import { Obligation } from '@/lib/pledges';
import { billMoney } from '@/lib/receipts';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Text, View } from 'react-native';

type Instructions = { host_name: string | null; provider: ProviderId | null; payid: string | null; reference: string };

/**
 * "Pay Hana" (M3): the amount and what it was for, the PayID and reference to copy into
 * the bank app, then one ink button: "I've paid". Money looks the same everywhere, so no
 * event colour. The payer can only report; it counts once the person owed confirms. The
 * PayID comes from get_payment_instructions, which only answers the payer, and only while
 * they owe.
 */
export default function PayIdCard({ obligation, onChange }: { obligation: Obligation; onChange: () => void | Promise<void> }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [result, setResult] = useState<{ key: string; info: Instructions | null; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const who = otherName(obligation);
  const disputed = obligation.status === 'disputed';

  const key = `${obligation.id}:${obligation.status}:${attempt}`;
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('get_payment_instructions', { p_obligation_id: obligation.id });
        if (current) setResult({ key, info: (data?.[0] ?? null) as Instructions | null, error: !!error });
      } catch {
        if (current) setResult({ key, info: null, error: true });
      }
    })();
    return () => { current = false; };
  }, [key, obligation.id]);
  const settledResult = result?.key === key ? result : null;
  const info = settledResult?.info ?? null;

  const provider = getProvider(info?.provider ?? undefined);

  const claim = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('claim_paid', { p_obligation_id: obligation.id });
    if (error) showAlert("Couldn't save that", friendlyError(error));
    else await onChange();
    setBusy(false);
  };

  return (
    <View style={styles.page}>
      <Card style={styles.amount}>
        <Avatar name={obligation.other_name} seed={obligation.other_user_id} size={40} />
        <Money value={billMoney(obligation.amount_cents)} size={44} />
        <Text style={[theme.type.bodySecondary, styles.centre]}>{reasonLine(obligation)}</Text>
        {disputed && (
          <Text style={[theme.type.caption, styles.centre]}>
            {who} hasn't received your payment. Check the transfer went through, then tell them again.
          </Text>
        )}
      </Card>

      {!settledResult ? (
        <View style={styles.fetching}><ActivityIndicator color={theme.colors.textSecondary} /><Text style={theme.type.bodySecondary}>Loading payment details…</Text></View>
      ) : settledResult.error ? (
        <View style={styles.group}>
          <Text style={theme.type.bodySecondary}>Couldn't load payment details. Check your connection and try again.</Text>
          <Button title="Try again" variant="soft" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      ) : info?.payid ? (
        <View style={styles.group}>
          <Text style={theme.type.label} accessibilityRole="header">In your bank app, pay by {provider.label}</Text>
          <CopyRow label={provider.label} accessibleLabel={`Copy ${who}'s ${provider.label}`} value={provider.format(info.payid)} copyValue={info.payid} />
          <CopyRow label="Reference" accessibleLabel="Copy reference" value={info.reference} />
          <Text style={theme.type.caption}>The reference lets {who} match your payment.</Text>
          {/* Scam check (1.1b): the name the bank shows has to be the organiser's */}
          <View style={styles.check}>
            <Ionicons name="shield-checkmark-outline" size={16} color={theme.colors.text} style={{ marginTop: 1 }} />
            <Text style={[theme.type.caption, { flex: 1 }]}>
              Check your bank shows <Text style={styles.strong}>{obligation.other_name ?? who}</Text> before you send. If it doesn't, don't pay.
            </Text>
          </View>
        </View>
      ) : (
        <Text style={theme.type.bodySecondary}>Ask {who} for their PayID.</Text>
      )}

      <View style={[styles.group, styles.actions]}>
        <Button title={`I've paid ${who}`} size="lg" loading={busy} onPress={claim} />
        <Text style={[theme.type.caption, styles.centre]}>
          {who} confirms once it arrives, and it counts then. wya never holds the money.
        </Text>
      </View>
    </View>
  );
}

function CopyRow({ label, accessibleLabel, value, copyValue }: { label: string; accessibleLabel: string; value: string; copyValue?: string }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(copyValue ?? value);
    } catch {
      showAlert("Couldn't copy", 'Select the text and copy it yourself.');
      return;
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };

  return (
    <PressableScale scaleTo={0.98} haptic={false} onPress={copy} style={styles.copyRow} hoverStyle={styles.copyHover} accessibilityLabel={accessibleLabel}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={theme.type.caption}>{label}</Text>
        <Text style={[theme.type.money, { fontFamily: Fonts.mono }]}>{value}</Text>
      </View>
      <View style={styles.pill}>
        <Text style={theme.type.caption}>{copied ? 'Copied' : 'Copy'}</Text>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  page: { flexGrow: 1, gap: Space.lg },
  actions: { marginTop: 'auto' },
  fetching: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingVertical: Space.md },
  amount: { alignItems: 'center', gap: Space.sm, paddingVertical: Space.lg },
  centre: { textAlign: 'center' },
  group: { gap: Space.sm },
  copyRow: {
    flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.md, borderRadius: Radius.md, minHeight: 56,
    backgroundColor: t.colors.surfaceAlt,
  },
  copyHover: { opacity: 0.85 },
  pill: { paddingHorizontal: Space.md, paddingVertical: 7, borderRadius: Radius.pill, backgroundColor: t.colors.surface },
  check: { flexDirection: 'row', gap: Space.sm, padding: Space.md, borderRadius: Radius.md, borderWidth: 1, borderColor: t.colors.border },
  strong: { color: t.colors.text, fontFamily: Fonts.bodySemiBold },
}));
