import { cardShadow, EventMini, EventPhoto, EventTitle, LinkColumns, QuietLink, SenderLine } from '@/components/LinkParts';
import AnswerButtons, { Answer } from '@/components/ui/AnswerButtons';
import { MAX_CONTENT_WIDTH } from '@/components/ui/Screen';
import { useTopInset } from '@/components/ui/TabScreen';
import { Fonts, Space } from '@/constants/theme';
import { useLargeText } from '@/hooks/useLargeText';
import { useLayout } from '@/hooks/useLayout';
import { makeStyles } from '@/hooks/useTheme';
import { formatDayTime } from '@/lib/collections';
import { formatMoney } from '@/lib/pledges';
import { format, isSameDay } from 'date-fns';
import { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** What get_invite_preview_v3 returns (the deposit_* fields are legacy pledges and never shown): never the address or who's going. */
export type InvitePreview = {
  event_id: string; title: string; date: string; host_name: string | null; cover_image: string | null; theme: string;
  // Phase 8.1: the host approves new people; the link may have expired or run out of uses.
  // Phase 9.3: 'full' once the guest limit is reached
  requires_approval: boolean; link_status: 'open' | 'expired' | 'used_up' | 'full';
  poster_line: string | null; stickers: string[] | null; venue_name: string | null; kind: 'fixed' | 'open';
  invite_note: string | null;
  going_count: number; maybe_count: number; deposit_mode: 'none' | 'pledge'; deposit_cents: number; cutoff_hours: number;
  // The live deposit (#432); the generated types say non-null, but both are null without one
  collect_cents: number | null; collect_deadline: string | null;
};

/** The date in one line. An open event's stored date is a placeholder and is never shown. */
export const whenLine = (p: Pick<InvitePreview, 'kind' | 'date'>) => (p.kind === 'open' ? 'Date not set yet' : formatDayTime(new Date(p.date)));

/** One row of the card; large text puts the value under its label. */
function Row({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  const large = useLargeText();
  return (
    <View style={[styles.row, large && styles.rowLarge]} accessible>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, large && { textAlign: 'left' }]}>{value}</Text>
    </View>
  );
}

/**
 * The invite (V1 to V9): who invited you, the plan, then I'm in / Maybe / Can't go; nothing is asked
 * until an answer is chosen. Without a photo the plan is one card with rows; with one, the photo and
 * the words on the plain page. On a laptop the answers sit in a card beside the plan.
 * `after` takes the answer's place (waiting, Can't go, a stopped link): on a phone the plan shrinks
 * to the small card, on a laptop it stays unless `small`. `onSignIn` is absent once signed in.
 * `member` is someone the host already invited or let in.
 */
export default function InviteView({ preview, busy, onAnswer, onSignIn, after, line = 'invited you', small, member }: {
  preview: InvitePreview;
  busy?: boolean;
  onAnswer: (a: Answer) => void;
  onSignIn?: () => void;
  after?: ReactNode;
  line?: string; // under the sender's name
  small?: boolean;
  member?: boolean;
}) {
  const styles = useStyles();
  const { isWide } = useLayout();
  const inset = useTopInset();
  const bottomInset = useSafeAreaInsets().bottom;

  const hostFirst = preview.host_name?.split(' ')[0] ?? 'the host';
  const Host = preview.host_name ? hostFirst : 'The host';
  const open = preview.kind === 'open';
  const photo = !!preview.cover_image;
  const counts = [preview.going_count > 0 && `${preview.going_count} going`, preview.maybe_count > 0 && `${preview.maybe_count} maybe`].filter(Boolean).join(', ');
  const deposit = preview.collect_cents != null && preview.collect_deadline
    ? {
      amount: formatMoney(preview.collect_cents),
      by: isSameDay(new Date(preview.collect_deadline), new Date()) ? 'today' : format(new Date(preview.collect_deadline), 'EEE d MMM'),
    }
    : null;
  const note = preview.invite_note?.trim();
  const accent = !!preview.poster_line && <Text style={styles.accent}>{preview.poster_line}</Text>;

  const plan = photo ? (
    <>
      <EventPhoto uri={preview.cover_image!} />
      {accent}
      <EventTitle title={preview.title} size={isWide ? 42 : 33} leading={0.94} tracking={-0.03} />
      <View>
        <Text style={styles.photoLine}>{open ? "Date not set yet. You'll vote once you're in" : whenLine(preview)}</Text>
        {!!(preview.venue_name || counts) && (
          <Text style={styles.photoLine}>
            {preview.venue_name}
            {!!counts && <Text style={styles.counts}>{preview.venue_name ? `  ${counts}` : counts}</Text>}
          </Text>
        )}
      </View>
    </>
  ) : (
    <View style={styles.card}>
      {accent}
      <View style={{ marginBottom: 22 }}>
        <EventTitle title={preview.title} size={47} leading={0.9} tracking={-0.04} />
      </View>
      <Row label="When" value={open ? "Not set yet. You'll\nvote once you're in" : whenLine(preview)} />
      {!!preview.venue_name && <Row label="Where" value={preview.venue_name} />}
      {!!counts && <Row label="Who's coming" value={counts} />}
      {deposit && <Row label="Deposit" value={`${deposit.amount} by ${deposit.by}`} />}
    </View>
  );

  const bubble = !!note && <View testID="host-note" style={styles.bubble}><Text style={styles.bubbleText}>{note}</Text></View>;
  const approval = preview.requires_approval && !member && (
    <View style={styles.note}>
      <Text style={styles.noteText}><Text style={styles.noteBold}>{Host} approves each guest.</Text> Say you&apos;re in and they&apos;ll get a note to let you in.</Text>
    </View>
  );
  const answers = <AnswerButtons link theme={preview.theme} photo={photo} busy={busy} stacked={isWide} onAnswer={onAnswer} />;
  const address = <Text style={styles.address}>The address shows once you&apos;re in.</Text>;
  const sender = <SenderLine name={preview.host_name} line={line} seed={preview.event_id} />;
  const mini = <EventMini title={preview.title} imageUrl={preview.cover_image} when={whenLine(preview)} />;

  if (isWide) {
    return (
      <LinkColumns
        onSignIn={onSignIn}
        aside={after ?? (
          <>
            <Text style={styles.ask} accessibilityRole="header">Are you coming?</Text>
            {/* Before the buttons, so nobody answers without seeing it. Without a photo it's a row in the card */}
            {photo && deposit && (
              <View style={styles.note}>
                <Text style={styles.noteText}><Text style={styles.noteBold}>{deposit.amount} deposit.</Text> Pay {hostFirst} by {deposit.by}, once you&apos;re in.</Text>
              </View>
            )}
            {approval}
            {answers}
            {address}
          </>
        )}
      >
        {sender}
        {small ? mini : <>{plan}{bubble}</>}
      </LinkColumns>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingTop: inset + 10, paddingBottom: Math.max(34, bottomInset) }]}
      showsVerticalScrollIndicator={false}
    >
      {sender}
      {after ? <>{mini}{after}</> : (
        <>
          {plan}
          {bubble}
          {photo && deposit && (
            <View style={styles.deposit} accessible>
              <View style={{ flex: 1 }}>
                <Text style={styles.depositTitle}>Deposit</Text>
                <Text style={styles.depositLine}>Pay {hostFirst} by {deposit.by}, once you&apos;re in</Text>
              </View>
              <Text style={styles.amount}>{deposit.amount}</Text>
            </View>
          )}
          {approval}
          {/* The answers sit at the foot, by your thumb; a long page just scrolls to them */}
          <View style={styles.foot}>
            {answers}
            {address}
            {onSignIn && <View style={{ paddingTop: Space.xs }}><QuietLink title="I already have an account" onPress={onSignIn} /></View>}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  page: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 20, gap: Space.md },
  card: { paddingTop: Space.xl, paddingHorizontal: 22, paddingBottom: Space.sm, borderRadius: 26, backgroundColor: t.colors.surface, boxShadow: cardShadow(t.isDark) },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: Space.lg, paddingVertical: 14, borderTopWidth: 1, borderTopColor: t.colors.outline },
  rowLarge: { flexDirection: 'column', gap: 2 },
  label: { ...t.type.bodySecondary, fontSize: 17, lineHeight: 23, flexShrink: 0 }, // only the value wraps
  value: { ...t.type.value, fontFamily: Fonts.bodySemiBold, fontSize: 17, lineHeight: 23, flexShrink: 1, textAlign: 'right' },
  accent: { ...t.type.accent, fontSize: 20, lineHeight: 24 },
  photoLine: { ...t.type.value, fontFamily: Fonts.bodySemiBold, lineHeight: 21 },
  counts: { fontFamily: Fonts.body, color: t.colors.textSecondary },
  bubble: { alignSelf: 'flex-start', maxWidth: '88%', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, borderBottomLeftRadius: 5, backgroundColor: t.colors.surfaceAlt },
  bubbleText: { ...t.type.body, fontSize: 16 },
  note: { borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: t.colors.surfaceAlt },
  noteText: { ...t.type.bodySecondary, fontSize: 14, lineHeight: 19 },
  noteBold: { fontFamily: Fonts.bodySemiBold, color: t.colors.text },
  deposit: { flexDirection: 'row', alignItems: 'center', gap: Space.md, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 14, backgroundColor: t.colors.surface, boxShadow: cardShadow(t.isDark) },
  depositTitle: { ...t.type.value, fontFamily: Fonts.bodySemiBold, lineHeight: 20 },
  depositLine: { ...t.type.caption },
  amount: { fontFamily: Fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: -0.6, color: t.colors.text },
  foot: { marginTop: 'auto', gap: 10 },
  address: { ...t.type.bodySecondary, fontSize: 14, lineHeight: 19, textAlign: 'center' },
  ask: { ...t.type.heading, fontSize: 23, lineHeight: 27, letterSpacing: -0.8 },
}));
