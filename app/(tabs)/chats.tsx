import ChatPane from '@/components/chat/ChatPane';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import EventThumb, { EVENT_THUMB_SIZE } from '@/components/ui/EventThumb';
import PressableScale from '@/components/ui/PressableScale';
import Screen from '@/components/ui/Screen';
import TabScreen from '@/components/ui/TabScreen';
import TextField from '@/components/ui/TextField';
import { StoredTheme } from '@/constants/eventThemes';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLayout } from '@/hooks/useLayout';
import { usePageTitle } from '@/hooks/usePageTitle';
import { TOP_BAR_SPACE } from '@/hooks/useTabBarSpace';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useUnread } from '@/hooks/useUnread';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { format, isToday, isYesterday } from 'date-fns';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';

type ChatRow = {
  event_id: string;
  title: string;
  theme: string;
  cover_image: string | null;
  date: string;
  last_message: string | null;
  last_sender_id: string | null;
  last_sender_name: string | null;
  last_message_at: string | null;
  unread: number;
};

function when(iso: string) {
  const d = new Date(iso);
  if (isToday(d)) return format(d, 'h:mm a');
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'MMM d');
}

export default function ChatsScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { refresh: refreshBadges, chats: unreadTotal } = useUnread();
  const { isWide } = useLayout();
  usePageTitle('Chats');
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  // Desktop (D7): the chat open beside the list, and each chat's half-typed message
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts] = useState(() => new Map<string, string>());
  const [focused, setFocused] = useState(true);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_my_chats');
    setLoadError(error ?? null);
    if (!error) setChats(data ?? []);
    setLoading(false);
    setRefreshing(false);
    refreshBadges();
  }, [refreshBadges]);

  // The tab stays mounted behind other pages: a hidden chat must not mark messages read
  useFocusEffect(useCallback(() => { setFocused(true); load(); return () => setFocused(false); }, [load]));
  // Desktop keeps the list in view, so it follows new messages in the other chats too
  useEffect(() => { if (isWide) load(); }, [isWide, unreadTotal, load]);

  if (loading) return <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;

  const shown = chats.filter((chat) => chat.title.toLowerCase().includes(search.trim().toLowerCase()));
  // Gone from the list (e.g. you said Can't go) means gone from the pane
  const selected = isWide ? chats.find((chat) => chat.event_id === selectedId) : undefined;

  const open = (eventId: string) => {
    if (!isWide) { router.push({ pathname: '/event/[id]', params: { id: eventId, tab: 'chat' } }); return; }
    setSelectedId(eventId);
    load(); // the chat you're leaving is read by now
  };

  const list = (
    <View style={{ gap: Space.sm }}>
      <TextField value={search} onChangeText={setSearch} placeholder="Search chats" accessibilityLabel="Search chats" />
      {shown.length === 0 && <Text style={[theme.type.bodySecondary, styles.none]}>No chats match.</Text>}
      <View>
        {shown.map((chat, i) => {
          const isOpen = chat.event_id === selected?.event_id;
          const unread = !isOpen && chat.unread > 0;
          const sender = chat.last_sender_id === user?.id ? 'You' : chat.last_sender_name?.split(' ')[0];
          return (
            <PressableScale
              key={chat.event_id}
              scaleTo={0.99}
              onPress={() => open(chat.event_id)}
              style={[styles.row, i > 0 && styles.divider, isWide && styles.wideRow, isOpen && styles.rowHover]}
              hoverStyle={styles.rowHover}
              accessibilityLabel={`${chat.title}${unread ? `, ${chat.unread} unread` : ''}`}
              accessibilityState={isWide ? { selected: isOpen } : undefined}
            >
              <EventThumb title={chat.title} theme={chat.theme as StoredTheme} imageUrl={chat.cover_image} />
              <View style={styles.rowText}>
                <Text style={[theme.type.value, { fontFamily: unread ? Fonts.bodyBold : Fonts.bodySemiBold }]} numberOfLines={1}>{chat.title}</Text>
                <Text style={[theme.type.caption, unread && { color: theme.colors.text }]} numberOfLines={1}>
                  {chat.last_message ? `${sender ? `${sender}: ` : ''}${chat.last_message}` : 'No messages yet. Say hi!'}
                </Text>
              </View>
              <View style={styles.meta}>
                {chat.last_message_at && <Text style={theme.type.micro}>{when(chat.last_message_at)}</Text>}
                {unread && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{chat.unread > 9 ? '9+' : chat.unread}</Text>
                  </View>
                )}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );

  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.colors.textSecondary} />;

  // Desktop (D7): list and conversation side by side. A failed background reload keeps the open chat.
  if (isWide && chats.length > 0 && (!loadError || selected)) {
    return (
      <Screen maxWidth={1080 + Space.lg * 2} style={styles.split}>
        <View style={styles.listPane}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listScroll} refreshControl={refreshControl}>
            {list}
          </ScrollView>
        </View>
        <View style={styles.chatPane}>
          {selected
            ? <ChatPane key={selected.event_id} eventId={selected.event_id} active={focused} drafts={drafts} onMessages={load} />
            : <EmptyState icon="chatbubbles-outline" title="Pick a chat" body="Choose one on the left to read and reply." />}
        </View>
      </Screen>
    );
  }

  return (
    <TabScreen contentContainerStyle={styles.content} refreshControl={refreshControl}>
      <Text style={theme.type.title} accessibilityRole="header">Chats</Text>
      {loadError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your chats"
          body={friendlyError(loadError)}
          action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={load} />}
        />
      ) : chats.length === 0 ? (
        <EmptyState
          icon="chatbubbles-outline"
          title="No chats yet"
          body="Each event you host, or say Going or Maybe to, gets a group chat. They'll all show up here."
        />
      ) : list}
    </TabScreen>
  );
}

const useStyles = makeStyles((t) => ({
  center: { justifyContent: 'center', alignItems: 'center' },
  // Phones: TabScreen sets the top and bottom padding (safe area, floating bar)
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  none: { textAlign: 'center', padding: Space.lg },
  split: { flexDirection: 'row', gap: 20, paddingTop: TOP_BAR_SPACE, paddingHorizontal: Space.lg, paddingBottom: Space.lg },
  listPane: { width: 340, borderRadius: Radius.xl, backgroundColor: t.colors.surface, overflow: 'hidden', ...t.shadow(1) },
  listScroll: { padding: Space.md },
  // Outlined, not filled: the others' bubbles are surface and need the page colour behind them
  chatPane: { flex: 1, minWidth: 0, borderRadius: Radius.xl, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' },
  wideRow: { paddingHorizontal: Space.sm, borderRadius: Radius.sm },
  // The thumb sets the height, so the row is comfortably over 44pt
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.md, minHeight: EVENT_THUMB_SIZE },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.border },
  rowHover: { backgroundColor: t.colors.surfaceAlt },
  rowText: { flex: 1, gap: 3, minWidth: 0 },
  meta: { alignItems: 'flex-end', gap: 5 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: t.colors.secondary, justifyContent: 'center', alignItems: 'center' },
  badgeText: { fontFamily: Fonts.bodyBold, fontSize: 11, color: t.colors.onSecondary },
}));
