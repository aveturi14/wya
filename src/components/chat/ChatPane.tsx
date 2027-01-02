import ChatTab from '@/components/event/ChatTab';
import { eventWhen } from '@/components/event/EventPoster';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { Space } from '@/constants/theme';
import { useEventChat } from '@/hooks/useEventChat';
import { useEventPage } from '@/hooks/useEventPage';
import { useSafety } from '@/hooks/useSafety';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

/**
 * One event's chat beside the desktop chat list (D7). Mount it with `key={eventId}`:
 * a fresh one per chat means messages and Realtime channels can't cross over.
 */
export default function ChatPane({ eventId, active, drafts, onMessages }: {
  eventId: string;
  active: boolean; // the Chats page is the one on screen
  drafts: Map<string, string>;
  onMessages: () => void; // something new arrived, so the list's preview is stale
}) {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useStyles();
  const { user, event, host, guests, loading, loadError, focusTick, reload, isHost, isGoing, canChat, nameOf } = useEventPage(eventId);
  const openEvent = () => router.push({ pathname: '/event/[id]', params: { id: eventId } });
  const safety = useSafety(eventId, { isHost, hostId: event?.host_id, hostName: host?.full_name?.split(' ')[0] ?? 'The host', version: focusTick });
  const chat = useEventChat({ id: eventId, userId: user?.id, isHost, active: active && canChat && !safety.off.chat, drafts, onRefused: safety.reload });

  const latest = chat.messages[chat.messages.length - 1]?.id;
  // Hiding or reporting changes the list's preview too
  useEffect(() => { if (latest || safety.revision) onMessages(); }, [latest, safety.revision, onMessages]);

  if (loading) return <ActivityIndicator style={styles.wait} color={theme.colors.textSecondary} size="large" />;
  if (!event) return loadError ? (
    <EmptyState
      icon="cloud-offline-outline"
      title="Couldn't load this chat"
      body={friendlyError(loadError)}
      action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={reload} />}
    />
  ) : <EmptyState icon="eye-off-outline" title="Event not found" body="It may have been deleted, or you haven't been invited." />;

  const going = guests.filter((g) => g.status === 'yes').length;
  return (
    <>
      <View style={styles.header}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={theme.type.cardTitle} numberOfLines={1} accessibilityRole="header">{event.title}</Text>
          <Text style={theme.type.mono} numberOfLines={1}>{`${eventWhen(event)} · ${going} going`}</Text>
        </View>
        <Button title="Open event" variant="soft" size="sm" onPress={() => openEvent()} />
      </View>
      <ChatTab safety={safety} chat={chat} event={event} userId={user?.id} isHost={isHost} isGoing={isGoing} canChat={canChat} nameOf={nameOf} focusTick={focusTick} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  wait: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.md, borderBottomWidth: 1, borderBottomColor: t.colors.border },
}));
