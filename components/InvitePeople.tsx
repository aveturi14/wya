import ActionTiles from '@/components/ui/ActionTiles';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import Sheet from '@/components/ui/Sheet';
import TextField from '@/components/ui/TextField';
import { Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { smsUrl, webUrl, whatsappUrl } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

type Person = { user_id: string; full_name: string | null; avatar_url: string | null; events_together: number };
type Circle = { id: string; name: string; members: string[] };

const REASONS: Record<string, string> = {
  removed: 'removed from this event',
  unavailable: "can't be invited right now",
  not_connected: "hasn't been to an event with you",
  already_on: 'already on the event',
};

/**
 * "Invite your people" (8.8), as a sheet over the event: pick from people you've been
 * to events with (and your circles), or hand a message to WhatsApp / your messages
 * app. Nobody is invited until you tap the button, which makes one call
 * (`invite_people`: the database re-checks who may be invited); anything sent outside
 * wya is sent by you, from your phone, with the link from `get_invite_code`.
 */
export default function InvitePeople({ eventId, existing, visible, onClose }: {
  eventId: string;
  existing: string[];
  visible: boolean;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const styles = useStyles();
  const [copied, setCopied] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [circles, setCircles] = useState<Circle[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [circleName, setCircleName] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [{ data: rows }, { data: cs }, { data: members }] = await Promise.all([
      supabase.rpc('get_recent_people', { p_limit: 60 }),
      supabase.from('circles').select('id, name').order('created_at'),
      supabase.from('circle_members').select('circle_id, user_id'),
    ]);
    setPeople(((rows ?? []) as Person[]).filter((p) => !existing.includes(p.user_id)));
    setCircles((cs ?? []).map((ci) => ({ ...ci, members: (members ?? []).filter((m) => m.circle_id === ci.id).map((m) => m.user_id) })));
  }, [existing]);
  useEffect(() => { if (visible) load(); }, [visible, load]);

  const toggle = (id: string) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const invite = async () => {
    setBusy(true);
    const run = await supabase.rpc('invite_people', { p_event_id: eventId, p_user_ids: [...picked] });
    setBusy(false);
    if (run.error) { showAlert('Could not invite', friendlyError(run.error, 'Try again in a moment.')); return; }
    const result = run.data as { invited: string[]; skipped: { user_id: string; reason: string }[] };
    const nameOf = (id: string) => people?.find((p) => p.user_id === id)?.full_name?.split(' ')[0] ?? 'Someone';
    haptics.success();
    showAlert(
      result.invited.length === 1 ? '1 person invited' : `${result.invited.length} people invited`,
      result.skipped.length ? result.skipped.map((s) => `${nameOf(s.user_id)}: ${REASONS[s.reason] ?? s.reason}`).join('\n') : "They'll see it in Activity.",
    );
    setPicked(new Set());
    onClose();
  };

  const saveCircle = async () => {
    const { data: id, error } = await supabase.rpc('create_circle', { p_name: circleName });
    if (error) { showAlert('Could not save', friendlyError(error, 'Try again in a moment.')); return; }
    for (const member of picked) await supabase.rpc('add_circle_member', { p_circle_id: id, p_user_id: member });
    setCircleName('');
    load();
  };

  // WhatsApp, a text or Copy link: wya prepares the message and link; the person chooses the chat and sends it.
  // The link comes from get_invite_code, which applies the same "may this person invite?" rule.
  const handOff = async (channel: 'whatsapp' | 'sms' | 'other') => {
    const [{ data: code, error }, { data: event }, { data: me }] = await Promise.all([
      supabase.rpc('get_invite_code', { p_event_id: eventId }),
      supabase.from('events').select('title').eq('id', eventId).maybeSingle(),
      user ? supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    if (error || !code) { showAlert('Could not share', error ? friendlyError(error, "You can't share the link for this event.") : "You can't share the link for this event."); return; }
    const inviter = me?.full_name ? `${me.full_name.split(' ')[0]} invited you` : "You're invited";
    const message = `${inviter} to ${event?.title ?? 'an event'}: ${webUrl(`invite/${code}`)}`;
    try {
      if (channel === 'other') {
        await Clipboard.setStringAsync(message);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        await Linking.openURL(channel === 'whatsapp' ? whatsappUrl(message) : smsUrl(message));
      }
    } catch {
      showAlert(
        channel === 'other' ? 'Could not copy it' : 'Could not open it',
        channel === 'other' ? 'Copy the link from the event page instead.' : channel === 'whatsapp' ? 'Is WhatsApp installed?' : 'This device has no messages app.',
      );
    }
  };

  // First names, in the order they appear in the list, for the button
  const pickedNames = (people ?? []).filter((p) => picked.has(p.user_id)).map((p) => p.full_name?.split(' ')[0] ?? 'Someone');

  // Circles add their members to the picked set (minus anyone already on the event)
  const pickCircle = (ci: Circle) => setPicked((prev) => new Set([...prev, ...ci.members.filter((m) => !existing.includes(m))]));

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={<Text style={theme.type.heading}>Invite <Text style={styles.serif}>your people</Text></Text>}
      footer={
        <>
          <Button title={inviteLabel(pickedNames)} disabled={!picked.size} loading={busy} onPress={invite} />
          <Text style={[theme.type.caption, { textAlign: 'center' }]}>They'll get it in Activity. Nobody is invited until you tap the button.</Text>
        </>
      }
    >
      <ActionTiles tiles={[
        { label: 'WhatsApp', onPress: () => handOff('whatsapp'), art: <Circle bg={theme.colors.shareWhatsapp} icon="logo-whatsapp" /> },
        { label: 'Text', onPress: () => handOff('sms'), art: <Circle bg={theme.colors.shareText} icon="chatbubble" /> },
        { label: copied ? 'Copied' : 'Copy link', onPress: () => handOff('other'), art: <Circle bg={theme.colors.text} fg={theme.colors.background} icon={copied ? 'checkmark' : 'copy-outline'} /> },
      ]} />
      {people !== null && people.length > 0 && <Text style={theme.type.label}>People you've been out with</Text>}
      {circles.length > 0 && (
        <View style={styles.circleRow}>
          {circles.map((ci) => <Chip key={ci.id} label={ci.name} count={ci.members.length} onPress={() => pickCircle(ci)} />)}
        </View>
      )}
      {people === null ? null : people.length === 0 ? (
        <Text style={theme.type.bodySecondary}>Once you've been to events with people, they'll show up here. Until then, send the link.</Text>
      ) : (
        <ListGroup tone="alt">
          {people.map((p) => {
            const on = picked.has(p.user_id);
            return (
              <ListRow
                key={p.user_id}
                onPress={() => toggle(p.user_id)}
                accessibilityLabel={`${p.full_name ?? 'Someone'}, ${on ? 'picked' : 'not picked'}`}
                leading={<Avatar name={p.full_name} url={p.avatar_url} seed={p.user_id} size={36} />}
                title={p.full_name ?? 'Someone'}
                subtitle={p.events_together === 1 ? '1 event together' : `${p.events_together} events together`}
                trailing={<Tick on={on} />}
              />
            );
          })}
        </ListGroup>
      )}
      {picked.size > 1 && (
        <View style={styles.saveCircle}>
          <View style={{ flex: 1 }}><TextField value={circleName} onChangeText={setCircleName} placeholder="Save as a circle, e.g. Uni friends" /></View>
          <Button title="Save" size="sm" variant="line" disabled={!circleName.trim()} onPress={saveCircle} />
        </View>
      )}
    </Sheet>
  );
}

/** "Invite Gus and Mia": the button says exactly who gets invited. */
export function inviteLabel(names: string[]) {
  if (names.length === 0) return 'Pick people to invite';
  if (names.length === 1) return `Invite ${names[0]}`;
  if (names.length === 2) return `Invite ${names[0]} and ${names[1]}`;
  if (names.length === 3) return `Invite ${names[0]}, ${names[1]} and ${names[2]}`;
  return `Invite ${names[0]}, ${names[1]} and ${names.length - 2} others`;
}

// WhatsApp and Text keep their brand colours on the share circles (the mockup's H3, H4); Copy link is ink

/** The round icon on a share tile. */
export function Circle({ bg, fg, icon }: { bg: string; fg?: string; icon: keyof typeof Ionicons.glyphMap }) {
  const { theme } = useTheme();
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={19} color={fg ?? theme.colors.onShare} />
    </View>
  );
}

/** A square tick box: filled with the text colour when on. */
export function Tick({ on, color }: { on: boolean; color?: string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <View style={{
      width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center',
      ...(on ? { backgroundColor: color ?? c.text } : { borderWidth: 1.5, borderColor: c.lineStrong }),
    }}>
      {on && <Ionicons name="checkmark" size={16} color={color ? c.thumb : c.background} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  serif: { fontFamily: Fonts.serif, fontSize: 22 },
  circleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  saveCircle: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
}));
