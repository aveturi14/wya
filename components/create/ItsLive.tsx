import InvitePeople, { Circle, SHARE_COLOURS } from '@/components/InvitePeople';
import ActionTiles from '@/components/ui/ActionTiles';
import { AvatarStack } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import PosterField from '@/components/ui/PosterField';
import Sticker from '@/components/ui/Sticker';
import { Motion } from '@/constants/motion';
import { StoredTheme } from '@/constants/eventThemes';
import { Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLayout } from '@/hooks/useLayout';
import { TOP_BAR_SPACE, useTabBarSpace } from '@/hooks/useTabBarSpace';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { smsUrl, webUrl, whatsappUrl } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { format } from 'date-fns';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

type Person = { user_id: string; full_name: string | null; avatar_url: string | null };

/**
 * M14 timings. The poster field grows into place over `slow` (ease-out, from a card-sized
 * scale, transform and opacity only) and the sticker and share tiles appear after it, rising
 * 8pt over `base`. With Reduce Motion everything is one `fast` crossfade: no scale, no rise.
 */
export function revealSpec(reduceMotion: boolean) {
  return reduceMotion
    ? { field: Motion.fast, fromScale: 1, body: Motion.fast, bodyDelay: 0, rise: 0 }
    : { field: Motion.slow, fromScale: 0.9, body: Motion.base, bodyDelay: Motion.base, rise: 8 };
}

/**
 * H3 / P3: where Create ends. The event itself, full bleed (a photo poster when it has a
 * cover photo), with an "it's live!" sticker and one job left: send it. WhatsApp, Text and
 * Copy link take the invite link the host always gets (`get_invite_code`); past people open
 * the Invite sheet.
 *
 * M14: Create's preview card grows into the field. Expo Router 57 has no shared-element
 * transition between a screen and its own next state, so the growth is drawn here from the
 * preview's size (a scale from 0.9) rather than measured from the card: the spec's allowed
 * fallback for platforms without a shared transition.
 */
export default function ItsLive({ eventId, title, theme: themeName, imageUrl, accent, date, open, place, onDone }: {
  eventId: string;
  title: string;
  theme: StoredTheme;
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
  const tabBarSpace = useTabBarSpace();
  const reduceMotion = useReducedMotion();
  const spec = revealSpec(reduceMotion);
  const grow = useSharedValue(0);
  const rise = useSharedValue(0);
  useEffect(() => {
    grow.set(withTiming(1, { duration: spec.field, easing: Easing.out(Easing.cubic) }));
    rise.set(withDelay(spec.bodyDelay, withTiming(1, { duration: spec.body, easing: Easing.out(Easing.cubic) })));
  }, [grow, rise, spec.field, spec.body, spec.bodyDelay]);
  const fieldStyle = useAnimatedStyle(() => ({
    opacity: grow.get(),
    transform: [{ scale: spec.fromScale + (1 - spec.fromScale) * grow.get() }],
    transformOrigin: 'top',
  }));
  const bodyStyle = useAnimatedStyle(() => ({ opacity: rise.get(), transform: [{ translateY: spec.rise * (1 - rise.get()) }] }));
  // The invite link: loading, ready or failed (with a way to try again)
  const [code, setCode] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [inviting, setInviting] = useState(false);
  const [copied, setCopied] = useState(false);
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

  const message = async () => {
    if (!code) {
      showAlert('One moment', failed ? "The invite link didn't load. Tap Try again, then send it." : 'The invite link is still loading.');
      return null;
    }
    const { data: me } = user ? await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle() : { data: null };
    const inviter = me?.full_name ? `${me.full_name.split(' ')[0]} invited you` : "You're invited";
    return `${inviter} to ${title}: ${webUrl(`invite/${code}`)}`;
  };

  const handOff = async (channel: 'whatsapp' | 'sms' | 'copy') => {
    const text = await message();
    if (!text) return;
    try {
      if (channel === 'copy') {
        await Clipboard.setStringAsync(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        await Linking.openURL(channel === 'whatsapp' ? whatsappUrl(text) : smsUrl(text));
      }
    } catch (e) {
      showAlert(channel === 'copy' ? 'Could not copy it' : 'Could not open it', channel === 'whatsapp' ? 'Is WhatsApp installed?' : channel === 'sms' ? 'This device has no messages app.' : friendlyError(e, 'Try again.'));
    }
  };

  return (
    <View style={styles.page} testID="its-live">
      {/* Layout styles stay on plain Views; the animated ones only change opacity and transform (a web gotcha, CLAUDE.md) */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: tabBarSpace + Space.xl }}>
        <Animated.View testID="live-field" style={fieldStyle}>
          <PosterField
            theme={themeName}
            imageUrl={imageUrl}
            accent={accent}
            title={title}
            meta={meta}
            top={isWide ? <View style={{ height: TOP_BAR_SPACE }} /> : undefined}
            sticker={<Animated.View style={bodyStyle}><Sticker label="it's live!" tilt={-6} wobble /></Animated.View>}
          />
        </Animated.View>
        <Animated.View testID="live-body" style={bodyStyle}>
          <View style={styles.body}>
            <Text style={styles.heading} accessibilityRole="header">
              Send it to <Text style={styles.serif}>your people</Text>
            </Text>
            <ActionTiles tiles={[
              { label: 'WhatsApp', onPress: () => handOff('whatsapp'), art: <Circle bg={SHARE_COLOURS.whatsapp} icon="logo-whatsapp" /> },
              { label: 'Text', onPress: () => handOff('sms'), art: <Circle bg={SHARE_COLOURS.text} icon="chatbubble" /> },
              { label: copied ? 'Copied' : 'Copy link', onPress: () => handOff('copy'), art: <Circle bg={theme.colors.text} fg={theme.colors.background} icon={copied ? 'checkmark' : 'copy-outline'} /> },
            ]} />
            {failed && (
              <View style={styles.retry}>
                <Text style={theme.type.bodySecondary}>The invite link didn't load.</Text>
                <Button title="Try again" variant="soft" size="sm" onPress={loadCode} />
              </View>
            )}
            {people.length > 0 && (
              <ListGroup>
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
      </ScrollView>
      <InvitePeople eventId={eventId} existing={onTheEvent} visible={inviting} onClose={() => setInviting(false)} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  page: { flex: 1, backgroundColor: t.colors.background },
  body: { gap: Space.md, paddingHorizontal: Space.lg, paddingTop: Space.md, maxWidth: 1040 + Space.lg * 2, width: '100%', alignSelf: 'center' },
  heading: { ...t.type.title, fontSize: 21, lineHeight: 25, fontFamily: Fonts.bodyBold },
  serif: { fontFamily: Fonts.serif, fontSize: 23 },
  retry: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.sm },
}));
