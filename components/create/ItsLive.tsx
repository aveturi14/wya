import InvitePeople, { Circle } from '@/components/InvitePeople';
import ActionTiles from '@/components/ui/ActionTiles';
import { AvatarStack } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import PopSticker from '@/components/invite/PopSticker';
import EventPoster from '@/components/event/EventPoster';
import { useTopInset } from '@/components/ui/TabScreen';
import { Motion } from '@/constants/motion';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLayout } from '@/hooks/useLayout';
import { TOP_BAR_SPACE, useTabBarSpace } from '@/hooks/useTabBarSpace';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { ShareChannel, useInviteHandOff } from '@/lib/inviteHandOff';
import { supabase } from '@/lib/supabase';
import { format } from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

type Person = { user_id: string; full_name: string | null; avatar_url: string | null };

/** M14: the fallback fades in the event, followed by the sticker and share controls. */
export function revealSpec(reduceMotion: boolean) {
  return reduceMotion
    ? { field: Motion.fast, body: Motion.fast, bodyDelay: 0, rise: 0 }
    : { field: Motion.base, body: Motion.base, bodyDelay: Motion.base, rise: 8 };
}

/** H3 / P3: the event is live, with the event's plain header, sharing options and past guests. */
export default function ItsLive({ eventId, title, imageUrl, accent, date, open, place, onDone }: {
  eventId: string;
  title: string;
  imageUrl?: string | null;
  accent?: string | null;
  date: string;
  open?: boolean;
  place?: string | null;
  onDone: () => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { user } = useAuth();
  const { isWide } = useLayout();
  const inset = useTopInset();
  const tabBarSpace = useTabBarSpace();
  const reduceMotion = useReducedMotion();
  const spec = revealSpec(reduceMotion);
  const field = useSharedValue(0);
  const rise = useSharedValue(0);
  useEffect(() => {
    field.set(withTiming(1, { duration: spec.field, reduceMotion: ReduceMotion.Never }));
    rise.set(withDelay(spec.bodyDelay, withTiming(1, { duration: spec.body, reduceMotion: ReduceMotion.Never })));
  }, [field, rise, spec.field, spec.body, spec.bodyDelay]);
  const fieldStyle = useAnimatedStyle(() => ({ opacity: field.get() }));
  const bodyStyle = useAnimatedStyle(() => ({ opacity: rise.get(), transform: [{ translateY: spec.rise * (1 - rise.get()) }] }));
  // The invite link: loading, ready or failed (with a way to try again)
  const [code, setCode] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [inviting, setInviting] = useState(false);
  const { copied, send } = useInviteHandOff();
  // Stable, so the Invite sheet doesn't reload its people on every render here
  const userId = user?.id;
  const onTheEvent = useMemo(() => (userId ? [userId] : []), [userId]);

  const loadCode = useCallback(async () => {
    setFailed(false);
    const { data, error } = await supabase.rpc('get_invite_code', { p_event_id: eventId });
    if (error || !data) setFailed(true);
    else setCode(data as string);
  }, [eventId]);
  useEffect(() => { loadCode(); }, [loadCode]);
  useEffect(() => {
    supabase.rpc('get_recent_people', { p_limit: 3 }).then(({ data }) => setPeople((data ?? []) as Person[]));
  }, []);

  const when = open ? 'Time to be decided' : format(new Date(date), 'EEE d MMM · h:mm a');
  const meta = [when, place].filter(Boolean).join(' · ');

  const handOff = async (channel: ShareChannel) => {
    if (!code) {
      showAlert('One moment', failed ? "The invite link didn't load. Tap Try again, then send it." : 'The invite link is still loading.');
      return;
    }
    await send(channel, code, title);
  };

  return (
    <View style={styles.page} testID="its-live">
      {/* Layout styles stay on plain Views; the animated ones only change opacity and transform (a web gotcha, CLAUDE.md) */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: inset + Space.md + (isWide ? TOP_BAR_SPACE : 0), paddingBottom: tabBarSpace + Space.xl }}>
        <View testID="live-columns" style={isWide ? styles.columns : styles.stack}>
          <View style={isWide ? styles.event : styles.pad}>
            <Animated.View testID="live-field" style={fieldStyle}>
              <View style={styles.header}>
                <PopSticker label="it's live!" tone={null} delay={spec.bodyDelay} wobble />
                <EventPoster
                  event={{ title, cover_image: imageUrl ?? null, poster_line: accent ?? null, kind: open ? 'open' : 'fixed', date, end_date: null }}
                  host={null}
                  isHost={false}
                  meta={meta}
                  maxTitle={isWide ? 44 : 38}
                />
              </View>
            </Animated.View>
          </View>
          <View style={isWide && styles.rail}>
            <Animated.View testID="live-body" style={bodyStyle}>
              <View style={[styles.body, isWide && styles.card]}>
                <Text style={styles.heading} accessibilityRole="header">
                  Send it to <Text style={styles.serif}>your people</Text>
                </Text>
                <ActionTiles tiles={[
                  { label: 'WhatsApp', onPress: () => handOff('whatsapp'), art: <Circle bg={theme.colors.shareWhatsapp} icon="logo-whatsapp" /> },
                  { label: 'Text', onPress: () => handOff('sms'), art: <Circle bg={theme.colors.shareText} icon="chatbubble" /> },
                  { label: copied ? 'Copied' : 'Copy link', onPress: () => handOff('copy'), art: <Circle bg={theme.colors.text} fg={theme.colors.background} icon={copied ? 'checkmark' : 'copy-outline'} /> },
                ]} />
                {failed && (
                  <View style={styles.retry}>
                    <Text style={theme.type.bodySecondary}>The invite link didn't load.</Text>
                    <Button title="Try again" variant="soft" size="sm" onPress={loadCode} />
                  </View>
                )}
                {people.length > 0 && (
                  <ListGroup tone={isWide ? 'alt' : undefined}>
                    <ListRow
                      leading={<AvatarStack people={people.map((p) => ({ id: p.user_id, name: p.full_name, avatarUrl: p.avatar_url }))} size={26} label={false} />}
                      title="Pick from past events"
                      chevron
                      onPress={() => setInviting(true)}
                    />
                  </ListGroup>
                )}
                <Button title="Go to the event" variant="ghost" onPress={onDone} />
              </View>
            </Animated.View>
          </View>
        </View>
      </ScrollView>
      <InvitePeople eventId={eventId} existing={onTheEvent} visible={inviting} onClose={() => setInviting(false)} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  page: { flex: 1, backgroundColor: t.colors.background },
  stack: { gap: Space.md },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 40, width: '100%', maxWidth: 880 + Space.xxl * 2, paddingHorizontal: Space.xxl, alignSelf: 'center' },
  event: { flex: 1 },
  pad: { paddingHorizontal: Space.lg },
  header: { gap: Space.md },
  rail: { width: 340 },
  body: { gap: Space.md, paddingHorizontal: Space.lg },
  card: { padding: Space.xl - 4, borderRadius: Radius.xl, backgroundColor: t.colors.surface, boxShadow: '0px 14px 40px -18px rgba(0, 0, 0, 0.35)' },
  heading: { ...t.type.title, fontSize: 21, lineHeight: 25, fontFamily: Fonts.bodyBold },
  serif: { fontFamily: Fonts.serif, fontSize: 23 },
  retry: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.sm },
}));
