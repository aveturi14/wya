import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import EventThumb, { EVENT_THUMB_SIZE } from '@/components/ui/EventThumb';
import PressableScale from '@/components/ui/PressableScale';
import Screen from '@/components/ui/Screen';
import TabScreen from '@/components/ui/TabScreen';
import TextField from '@/components/ui/TextField';
import { StoredTheme } from '@/constants/eventThemes';
import { Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useUnread } from '@/hooks/useUnread';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { format, isToday, isYesterday } from 'date-fns';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';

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
  const { refresh: refreshBadges } = useUnread();
  usePageTitle('Chats');
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_my_chats');
    setLoadError(error ?? null);
    if (!error) setChats(data ?? []);
    setLoading(false);
    setRefreshing(false);
    refreshBadges();
  }, [refreshBadges]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;

  const shown = chats.filter((chat) => chat.title.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <TabScreen
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.colors.textSecondary} />}
      >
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
        ) : (
          <View style={{ gap: Space.sm }}>
            <TextField value={search} onChangeText={setSearch} placeholder="Search chats" accessibilityLabel="Search chats" />
            {shown.length === 0 && <Text style={[theme.type.bodySecondary, styles.none]}>No chats match.</Text>}
            <View>
              {shown.map((chat, i) => {
                const unread = chat.unread > 0;
                const sender = chat.last_sender_id === user?.id ? 'You' : chat.last_sender_name?.split(' ')[0];
                return (
                  <PressableScale
                    key={chat.event_id}
                    scaleTo={0.99}
                    onPress={() => router.push({ pathname: '/event/[id]', params: { id: chat.event_id, tab: 'chat' } })}
                    style={[styles.row, i > 0 && styles.divider]}
                    hoverStyle={styles.rowHover}
                    accessibilityLabel={`${chat.title}${unread ? `, ${chat.unread} unread` : ''}`}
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
        )}
    </TabScreen>
  );
}

const useStyles = makeStyles((t) => ({
  center: { justifyContent: 'center', alignItems: 'center' },
  // Phones: TabScreen sets the top and bottom padding (safe area, floating bar)
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  none: { textAlign: 'center', padding: Space.lg },
  // The thumb sets the height, so the row is comfortably over 44pt
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.md, minHeight: EVENT_THUMB_SIZE },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.border },
  rowHover: { backgroundColor: t.colors.surfaceAlt },
  rowText: { flex: 1, gap: 3, minWidth: 0 },
  meta: { alignItems: 'flex-end', gap: 5 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: t.colors.secondary, justifyContent: 'center', alignItems: 'center' },
  badgeText: { fontFamily: Fonts.bodyBold, fontSize: 11, color: t.colors.onSecondary },
}));
