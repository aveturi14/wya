import EventPoster from '@/components/event/EventPoster';
import PopSticker from '@/components/invite/PopSticker';
import { Avatar } from '@/components/ui/Avatar';
import AnswerButtons, { Answer } from '@/components/ui/AnswerButtons';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import PressableScale from '@/components/ui/PressableScale';
import { Fonts, Radius, Space, TOUCH } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTopInset } from '@/components/ui/TabScreen';

/** What get_invite_preview returns (the deposit fields are legacy and never shown): enough to draw the poster, never the address or who's going. */
export type InvitePreview = {
  event_id: string; title: string; date: string; host_name: string | null; cover_image: string | null; theme: string;
  // Phase 8.1: the host approves new people; the link may have expired or run out of uses.
  // Phase 9.3: 'full' once the guest limit is reached
  requires_approval: boolean; link_status: 'open' | 'expired' | 'used_up' | 'full';
  poster_line: string | null; stickers: string[] | null; venue_name: string | null; kind: 'fixed' | 'open';
  invite_note: string | null;
  going_count: number; maybe_count: number; deposit_mode: 'none' | 'pledge'; deposit_cents: number; cutoff_hours: number;
};

const RAIL = 340; // the desktop answer card (D1)

/**
 * The invite (G1, D1): the event page's plain header (photo in a frame, no colour or backdrop),
 * then I'm in / Maybe / Can't go first; nothing is asked until an answer is chosen.
 * On a laptop the answer card sits beside the event. The one sticker says who invited you.
 * `onSignIn` is only for visitors who already have an account (it is absent once signed in).
 * `after` takes the answer's place once one is given without an account (G6, J3).
 */
export default function InviteView({ preview, busy, onAnswer, onSignIn, after }: {
  preview: InvitePreview;
  busy?: boolean;
  onAnswer: (a: Answer) => void;
  onSignIn?: () => void;
  after?: ReactNode;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { isWide, width } = useLayout();
  const inset = useTopInset();
  const bottomInset = useSafeAreaInsets().bottom;
  const hostFirst = preview.host_name?.split(' ')[0] ?? 'the host';
  const photo = !!preview.cover_image;
  const when = preview.kind === 'open' ? 'Time TBD' : format(new Date(preview.date), 'EEE d MMM · h:mm a');
  const meta = [when, [preview.venue_name, `by ${preview.host_name ?? 'someone'}`].filter(Boolean).join(' · ')].join('\n');
  const lock = preview.requires_approval ? `${hostFirst} approves new guests. The address shows once you're in.` : "The address shows once you're in.";

  const answers = <AnswerButtons theme={preview.theme} photo={photo} busy={busy} stacked={isWide} onAnswer={onAnswer} />;
  const notes = (
    <View style={styles.lock}>
      <Ionicons name="lock-closed" size={13} color={theme.colors.textSecondary} />
      <Text style={[theme.type.caption, { flex: 1 }]}>{lock}</Text>
    </View>
  );
  const note = preview.invite_note?.trim();
  const noteCard = !!note && (
    <Card style={{ gap: Space.xs }}>
      <Text style={theme.type.caption}>From {hostFirst}</Text>
      <Text style={theme.type.body}>{note}</Text>
    </Card>
  );
  // Counts only: names and addresses stay behind the answer (get_invite_preview never returns them)
  const counts = (preview.going_count > 0 || preview.maybe_count > 0) && (
    <Text style={theme.type.caption}>
      <Text style={{ color: theme.colors.text, fontFamily: Fonts.bodySemiBold }}>{preview.going_count} going</Text>
      {` · ${preview.maybe_count} maybe`}
    </Text>
  );

  const poster = (
    <EventPoster
      event={{ ...preview, end_date: null }}
      host={null}
      isHost={false}
      meta={meta}
      maxTitle={isWide ? 44 : 38}
    />
  );

  if (!isWide) {
    return (
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: Math.max(Space.xxl, bottomInset + Space.sm) }} showsVerticalScrollIndicator={false}>
        <View style={[styles.body, { paddingTop: inset + Space.md }]}>
          <PopSticker label={`${hostFirst} invited you`} />
          {poster}
          {after ?? (
            <>
              {counts}
              {noteCard}
              {/* The answers sit at the foot, by your thumb; a long page just scrolls to them */}
              <View style={styles.foot}>
                {answers}
                {notes}
                {onSignIn && <Button title="I already have an account" variant="ghost" onPress={onSignIn} />}
              </View>
            </>
          )}
        </View>
      </ScrollView>
    );
  }

  const row = Math.min(880, width - 64);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: Space.xxl, paddingTop: inset + Space.md, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
      <View style={{ width: row, gap: Space.lg }}>
        <View style={styles.topBar}>
          <Text style={styles.logo} accessibilityRole="header" accessibilityLabel="wya">wya.</Text>
          {onSignIn && (
            <PressableScale onPress={onSignIn} haptic={false} style={styles.signIn} accessibilityLabel="Sign in">
              <Text style={styles.signInText}>Sign in</Text>
            </PressableScale>
          )}
        </View>
        <View style={styles.columns}>
          <View style={{ flex: 1, gap: Space.md }}>
            {poster}
            {counts}
            {noteCard}
          </View>
          <View style={[styles.rail, STICKY]}>
            <View style={styles.inviter}>
              <Avatar name={preview.host_name} seed={preview.event_id} size={28} />
              <Text style={[theme.type.value, { flex: 1 }]}>
                <Text style={{ fontFamily: Fonts.bodySemiBold }}>{hostFirst}</Text>
                <Text style={{ color: theme.colors.textSecondary }}> invited you</Text>
              </Text>
            </View>
            {after ?? (
              <>
                <Text style={styles.ask}>Are you coming?</Text>
                {answers}
                {notes}
              </>
            )}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  body: { flexGrow: 1, paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.md },
  foot: { marginTop: 'auto', gap: Space.md },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH },
  logo: { fontFamily: Fonts.display, fontSize: 24, letterSpacing: -1, color: t.colors.text },
  signIn: { minHeight: TOUCH, paddingHorizontal: Space.lg, borderRadius: Radius.pill, borderWidth: 1.5, borderColor: t.colors.border, alignItems: 'center', justifyContent: 'center' },
  signInText: { fontFamily: Fonts.bodySemiBold, fontSize: 14, color: t.colors.text },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 40 },
  rail: { width: RAIL, gap: Space.md, padding: Space.xl - 4, borderRadius: Radius.xl, backgroundColor: t.colors.surface, boxShadow: '0px 14px 40px -18px rgba(0, 0, 0, 0.35)' },
  inviter: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  ask: { ...t.type.heading, fontSize: 21 },
}));

// Sticky is a web style (iPad and phones keep the card in place); the card never moves on hover (M17)
const STICKY = { position: 'sticky', top: 24 } as any;
