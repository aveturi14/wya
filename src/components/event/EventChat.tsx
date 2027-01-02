import LiveIn, { useFirstIds } from '@/components/chat/LiveIn';
import PollCard from '@/components/chat/PollCard';
import ReceiptCard from '@/components/chat/ReceiptCard';
import CollectCard from '@/components/collect/CollectCard';
import CoveredLine from '@/components/safety/CoveredLine';
import SafetySheet, { SafetyTarget } from '@/components/safety/SafetySheet';
import SplitCard from '@/components/chat/SplitCard';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import ImageLightbox from '@/components/ui/ImageLightbox';
import { IconSquare } from '@/components/ui/ListRow';
import Logo from '@/components/ui/Logo';
import PressableScale from '@/components/ui/PressableScale';
import { Fonts, Radius, Space } from '@/constants/theme';
import type { Safety } from '@/hooks/useSafety';
import { useTabBarOffset } from '@/hooks/useTabBarSpace';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Command, CommandName } from '@/lib/commands';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { ChatMessage, ChatMessageKind } from '@/lib/types';
import { Ionicons } from '@expo/vector-icons';
import { format, isSameDay, isToday } from 'date-fns';
import { Image } from 'expo-image';
import { ReactElement, ReactNode, RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, NativeScrollEvent, NativeSyntheticEvent, Platform, ScrollView, Text, TextInput, View } from 'react-native';

// Chat images live in the public event-images bucket; rows keep only the path
export const chatImageUrl = (path: string) => supabase.storage.from('event-images').getPublicUrl(path).data.publicUrl;

// Kinds this version of the app can draw; anything newer gets a polite placeholder
const DRAWN_KINDS: ChatMessageKind[] = ['text', 'image', 'poll', 'split', 'bot', 'system', 'receipt', 'collect'];

const COMMAND_ICONS: Record<CommandName, keyof typeof Ionicons.glyphMap> = {
  poll: 'stats-chart-outline',
  split: 'cash-outline',
  bill: 'receipt-outline',
  help: 'help-circle-outline',
};

/**
 * The event chat: messages under a header (the slim event header on phones), your
 * bubbles in ink (never the event's colour), outlined cards for polls and splits,
 * and a composer: "+" for a photo or a poll, "/" for the things you can type. Drawing only: sending, commands
 * and Realtime stay in the event page.
 */
export default function EventChat({
  header, canChat, messages, myId, isHost, nameOf, listRef,
  pollVersions, focusTick, receiptTick,
  draft, onDraftChange, onSend, sending, onPickImage, sendingImage, suggestions, onUseCommand, onAsk, leading, safety, notSent, loading, loadError, onRetry,
}: {
  header: ReactElement | null;
  canChat: boolean;
  messages: ChatMessage[];
  myId?: string;
  isHost: boolean;
  nameOf: (userId: string | null) => string | null;
  listRef: RefObject<FlatList | null>;
  pollVersions: Record<string, number>;
  focusTick: number;
  receiptTick: number;
  draft: string;
  onDraftChange: (v: string) => void;
  onSend: () => void;
  sending: boolean;
  onPickImage: () => void;
  sendingImage: boolean;
  suggestions: Command[];
  onUseCommand: (name: CommandName) => void;
  onAsk?: () => void; // only for the host and people going
  leading?: ReactNode; // the phone's back arrow: it takes the + button's place and + moves into the box
  safety?: Safety; // report, hide and remove (#565)
  notSent?: boolean; // the word filter refused what's in the box
  loading?: boolean; // the first read of the messages isn't back yet
  loadError?: unknown; // the messages couldn't be read
  onRetry?: () => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [adding, setAdding] = useState(false);
  const first = useFirstIds(messages.map((m) => m.id), messages.length > 0);
  const [viewer, setViewer] = useState<number | null>(null);

  // Follow the newest message (new ones, cards growing, the keyboard) unless you've scrolled up to read
  const atEnd = useRef(true);
  const lastY = useRef(0);
  const onScroll = ({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }: NativeSyntheticEvent<NativeScrollEvent>) => {
    // Only a move upwards lets go: our own scroll down passes through "not at the end" on its way
    if (contentSize.height - contentOffset.y - layoutMeasurement.height < 80) atEnd.current = true;
    else if (contentOffset.y < lastY.current) atEnd.current = false;
    lastY.current = contentOffset.y;
  };
  // On phones the chat scrolls under the header; scrolling mid-layout is unreliable, so wait a frame
  const scrollToEnd = () => requestAnimationFrame(() => {
    if (!atEnd.current) return;
    // On the web scrollToEnd stops short (padding, cards still growing): overshoot and let the browser clamp
    if (Platform.OS === 'web') listRef.current?.scrollToOffset({ offset: 1e7, animated: false });
    else listRef.current?.scrollToEnd({ animated: true });
  });
  // Sending something yourself brings you back down
  const last = messages[messages.length - 1];
  useEffect(() => {
    if (last?.user_id !== myId) return;
    atEnd.current = true;
    scrollToEnd();
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // A web textarea doesn't grow with its text by itself; the style's min and max heights still apply
  const input = useRef<TextInput>(null);
  useLayoutEffect(() => {
    const el = input.current as unknown as HTMLTextAreaElement | null;
    if (Platform.OS !== 'web' || !el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`; // plus the border
  });

  // What you opened with "Show", keyed with why it was covered, so a new report covers it again
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ target: SafetyTarget; open: boolean } | null>(null);
  const whyCovered = (m: ChatMessage) =>
    safety?.reported('message', m.id) ? 'reported' : safety?.isHidden(m.user_id) ? 'hidden' : null;
  const covered = (m: ChatMessage) => !!whyCovered(m) && !revealed.has(`${m.id}:${whyCovered(m)}`);
  const reveal = (key: string, show: boolean) => setRevealed((prev) => {
    const next = new Set(prev);
    if (show) next.add(key); else next.delete(key);
    return next;
  });
  const openMenu = (m: ChatMessage) => setMenu({
    open: true,
    target: { kind: 'message', id: m.id, userId: m.user_id!, name: m.profile?.full_name ?? 'Unknown', time: format(new Date(m.created_at), 'h:mm a'), text: m.content ?? undefined },
  });
  // Removed from chat by the host (R6b)
  const off = !!safety?.off.chat;
  const chatting = canChat && !off;
  // Other people's messages wait for the hidden and reported lists
  const waiting = !!safety && !safety.loaded;
  // Messages already on screen stay when a later read fails
  const failed = chatting && (!!safety?.error || (!!loadError && !messages.length));

  // Every image in the chat, oldest first, so the viewer can swipe through them all
  const images = messages.flatMap((m) => (m.image_path && !waiting && !covered(m) ? [chatImageUrl(m.image_path)] : []));
  const openImage = (path: string) => setViewer(images.indexOf(chatImageUrl(path)));
  const bottom = useTabBarOffset();
  const attach = (
    <PressableScale onPress={() => setAdding((a) => !a)} disabled={sendingImage} style={[styles.attach, !!leading && styles.attachInside]} accessibilityLabel="Add to the chat">
      {sendingImage
        ? <ActivityIndicator size="small" color={theme.colors.textSecondary} />
        : <Ionicons name={adding ? 'close' : 'add'} size={22} color={theme.colors.text} />}
    </PressableScale>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {failed ? (
        <ScrollView contentContainerStyle={{ paddingBottom: Space.xxxl }}>
          {header}
          <EmptyState
            icon="cloud-offline-outline"
            title="Couldn't load this chat"
            body={friendlyError(safety?.error || loadError)}
            action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={safety?.error ? safety.reload : onRetry} />}
          />
        </ScrollView>
      ) : chatting ? (
        <FlatList
          ref={listRef}
          data={waiting ? [] : messages}
          keyExtractor={(m) => m.id}
          ListHeaderComponent={header}
          contentContainerStyle={styles.list}
          // After a new message or the keyboard resizing the list, show the latest messages
          onContentSizeChange={scrollToEnd}
          onLayout={scrollToEnd}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          extraData={[pollVersions, focusTick, receiptTick, first, revealed, safety]}
          renderItem={({ item, index }) => {
            const prev = messages[index - 1];
            const dayBreak = !prev || !isSameDay(new Date(prev.created_at), new Date(item.created_at));
            const why = whyCovered(item);
            const key = `${item.id}:${why}`;
            const body = covered(item)
              ? <CoveredLine words={why === 'reported' ? 'You reported a message' : `A message from ${item.profile?.full_name ?? 'someone'} is hidden`} action="Show" onPress={() => reveal(key, true)} />
              : item.kind === 'poll'
              ? <PollCard message={item} myId={myId} isHost={isHost} nameOf={nameOf} version={pollVersions[item.id] ?? 0} />
              : item.kind === 'split'
                ? <SplitCard message={item} myId={myId} version={focusTick} />
                : item.kind === 'receipt'
                    ? <ReceiptCard message={item} myId={myId} version={receiptTick + focusTick} />
                    : item.kind === 'collect' && item.data?.collection_id
                      ? <View style={styles.cardRow}><CollectCard key={item.data.status} collectionId={item.data.collection_id} version={focusTick} /></View>
                      : <ChatBubble
                          message={item}
                          isMe={item.user_id === myId}
                          showName={prev?.user_id !== item.user_id || dayBreak || (!!prev && covered(prev))}
                          onImagePress={openImage}
                          onMore={safety && item.user_id && item.user_id !== myId && (item.kind === 'text' || item.kind === 'image') ? () => openMenu(item) : undefined}
                        />;
            return (
              <LiveIn fresh={!!first && !first.has(item.id)}>
                {dayBreak && <Text style={styles.day}>{isToday(new Date(item.created_at)) ? 'Today' : format(new Date(item.created_at), 'EEEE d MMM')}</Text>}
                {body}
                {why === 'reported' && !covered(item) && <CoveredLine words="You reported this" action="Hide" onPress={() => reveal(key, false)} />}
              </LiveIn>
            );
          }}
          ListEmptyComponent={loading
            ? <ActivityIndicator style={styles.empty} color={theme.colors.textSecondary} />
            : waiting ? null : <Text style={[theme.type.bodySecondary, styles.empty]}>No messages yet. Say hi 👋</Text>}
        />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: Space.xxxl }}>
          {header}
          {off
            ? <EmptyState icon="chatbubble-outline" title="Chat is off for you" body={`${safety!.hostName} turned off chat for you on this event. You still have the rest of it. Ask ${safety!.hostName} if that seems wrong.`} />
            : <EmptyState icon="lock-closed-outline" title="Chat is for people who are coming" body={'Say "I\'m in" or "Maybe" to join the conversation.'} />}
        </ScrollView>
      )}

      {suggestions.length > 0 && !failed && (
        <View style={styles.slash}>
          <Text style={[theme.type.label, styles.slashLabel]}>Things you can type</Text>
          {suggestions.map((cmd) => (
            <PressableScale key={cmd.name} onPress={() => onUseCommand(cmd.name)} scaleTo={0.99} style={styles.cmdRow} hoverStyle={styles.cmdHover} accessibilityLabel={`Use /${cmd.name}`}>
              <IconSquare icon={COMMAND_ICONS[cmd.name]} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.cmdName}>/{cmd.name}{cmd.hostOnly ? <Text style={theme.type.caption}>  · host</Text> : null}</Text>
                <Text style={theme.type.caption} numberOfLines={1}>{cmd.description}</Text>
              </View>
            </PressableScale>
          ))}
        </View>
      )}

      {chatting && !failed && adding && suggestions.length === 0 && (
        <View style={styles.slash}>
          {([
            ['Photo', 'image-outline', onPickImage],
            ['Poll', 'stats-chart-outline', () => onUseCommand('poll')],
            ...(onAsk ? [['Ask for money', 'cash-outline', onAsk] as const] : []),
          ] as const).map(([label, icon, run]) => (
            <PressableScale key={label} onPress={() => { setAdding(false); run(); }} scaleTo={0.99} style={styles.cmdRow} hoverStyle={styles.cmdHover} accessibilityLabel={label}>
              <IconSquare icon={icon} size={32} />
              <Text style={theme.type.value}>{label}</Text>
            </PressableScale>
          ))}
        </View>
      )}

      {(!chatting || failed) && !!leading && <View style={[styles.compose, { paddingBottom: bottom }]}>{leading}</View>}
      {chatting && !failed && notSent && (
        <View style={styles.notSent} accessibilityRole="alert">
          <Ionicons name="information-circle-outline" size={18} color={theme.colors.text} />
          <Text style={[theme.type.caption, { color: theme.colors.text, flex: 1 }]}>Not sent. It has a word that isn’t allowed in chat. Change it and send again.</Text>
        </View>
      )}
      {chatting && !failed && (
        <View style={[styles.compose, !!leading && { paddingBottom: bottom }]}>
          {leading ?? attach}
          <TextInput
            ref={input}
            style={[styles.input, !!leading && { paddingRight: 48 }, draft.startsWith('/') && { fontFamily: Fonts.monoRegular }, notSent && styles.inputRefused]}
            value={draft}
            onChangeText={onDraftChange}
            placeholder="Message"
            placeholderTextColor={theme.colors.textMuted}
            multiline
            maxLength={4000} // the database's limit (#538)
            // React Native Web starts a multiline input two rows tall; start at one and let it grow
            numberOfLines={Platform.OS === 'web' ? 1 : undefined}
            accessibilityLabel="Message"
          />
          {!!leading && attach}
          <PressableScale onPress={onSend} disabled={!draft.trim() || sending} style={[styles.send, !draft.trim() && { opacity: 0.4 }]} accessibilityLabel="Send message">
            <Ionicons name="arrow-up" size={20} color={theme.colors.onPrimary} />
          </PressableScale>
        </View>
      )}
      {menu && safety && (
        <SafetySheet key={menu.target.id} safety={safety} target={menu.target} visible={menu.open} onClose={() => setMenu({ ...menu, open: false })} />
      )}
      <ImageLightbox images={images} startIndex={viewer} onClose={() => setViewer(null)} />
    </KeyboardAvoidingView>
  );
}

function ChatBubble({ message, isMe, showName, onImagePress, onMore }: {
  message: ChatMessage;
  isMe: boolean;
  showName: boolean;
  onImagePress: (path: string) => void;
  onMore?: () => void; // ••• on other people's messages
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const onInk = isMe && !message.image_path;
  const timeLabel = (
    <Text style={[styles.time, onInk && { color: c.onPrimary, opacity: 0.7 }]}>{format(new Date(message.created_at), 'h:mm a')}</Text>
  );
  if (message.kind === 'bot' || message.kind === 'system') {
    const askedBy: string | undefined = message.data?.asked_by_name;
    return (
      <View style={styles.row}>
        <View style={styles.botMark}><Logo size={11} /></View>
        <View style={[styles.bubble, styles.them, { flexShrink: 1 }]}>
          <Text style={styles.name}>
            wya{askedBy ? <Text style={{ fontFamily: Fonts.body, color: c.textSecondary }}>{` · asked by ${askedBy.split(' ')[0]}`}</Text> : null}
          </Text>
          <Text style={theme.type.body}>{message.content}</Text>
          {timeLabel}
        </View>
      </View>
    );
  }
  if (!DRAWN_KINDS.includes(message.kind)) {
    return (
      <View style={[styles.row, isMe && styles.mine]}>
        <View style={[styles.bubble, styles.them]}>
          <Text style={theme.type.bodySecondary}>Update wya to see this message</Text>
          {timeLabel}
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.row, isMe && styles.mine]}>
      {!isMe && (showName
        ? <Avatar name={message.profile?.full_name ?? null} url={message.profile?.avatar_url} seed={message.user_id ?? message.id} size={22} />
        : <View style={{ width: 22 }} />)}
      <View style={{ maxWidth: '78%', flexShrink: 1, minWidth: 0, gap: 2, alignItems: isMe ? 'flex-end' : 'flex-start' }}>
        {!isMe && showName && <Text style={[styles.name, { marginLeft: 4 }]}>{message.profile?.full_name?.split(' ')[0] ?? 'Unknown'}</Text>}
        {message.image_path ? (
          <View style={{ gap: 4 }}>
            <PressableScale onPress={() => onImagePress(message.image_path!)} accessibilityLabel="View image">
              <Image source={{ uri: chatImageUrl(message.image_path) }} style={styles.image} contentFit="cover" recyclingKey={message.id} transition={150} />
            </PressableScale>
            {timeLabel}
          </View>
        ) : (
          <View style={[styles.bubble, isMe ? styles.me : styles.them]}>
            <Text style={[theme.type.body, isMe && { color: c.onPrimary }]}>{message.content}</Text>
            {timeLabel}
          </View>
        )}
      </View>
      {onMore && (
        <PressableScale onPress={onMore} style={styles.more} accessibilityLabel={`More for ${message.profile?.full_name ?? 'Unknown'}’s message`}>
          <Ionicons name="ellipsis-horizontal" size={18} color={c.textSecondary} />
        </PressableScale>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  list: { paddingBottom: Space.lg, gap: 6 },
  empty: { textAlign: 'center', padding: Space.xl },
  day: { ...t.type.micro, textAlign: 'center', marginVertical: Space.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.sm, paddingHorizontal: Space.lg },
  mine: { justifyContent: 'flex-end' },
  // Collect cards (stage 1.1): same side padding as bubbles
  cardRow: { paddingHorizontal: Space.lg, maxWidth: 460 },
  bubble: { maxWidth: '100%', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8, gap: 1 },
  me: { backgroundColor: t.colors.primary, borderBottomRightRadius: 6 },
  them: { backgroundColor: t.colors.surface, borderBottomLeftRadius: 6, ...t.shadow(1) },
  name: { fontFamily: Fonts.bodySemiBold, fontSize: 12, color: t.colors.textSecondary },
  time: { ...t.type.micro, alignSelf: 'flex-end', color: t.colors.textMuted },
  more: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginLeft: -Space.xs },
  notSent: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingHorizontal: Space.lg, paddingTop: Space.xs },
  inputRefused: { borderWidth: 1.5, borderColor: t.colors.text },
  image: { width: 210, height: 210, borderRadius: Radius.md },
  botMark: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.surfaceAlt },
  slash: {
    marginHorizontal: Space.md, marginBottom: Space.sm, borderRadius: Radius.lg, backgroundColor: t.colors.surface, overflow: 'hidden',
    boxShadow: t.isDark ? '0px 0px 0px 1px rgba(255,255,255,0.06), 0px 18px 40px -16px rgba(0,0,0,0.6)' : '0px 0px 0px 1px rgba(0,0,0,0.05), 0px 18px 40px -16px rgba(0,0,0,0.3)',
  },
  slashLabel: { paddingHorizontal: Space.md + 2, paddingTop: Space.md, paddingBottom: 4 },
  cmdRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.md + 2, paddingVertical: Space.sm },
  cmdHover: { backgroundColor: t.colors.surfaceAlt },
  cmdName: { fontFamily: Fonts.mono, fontSize: 14, color: t.colors.text },
  compose: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.sm, paddingHorizontal: Space.md, paddingTop: Space.sm, paddingBottom: Space.lg },
  attach: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', backgroundColor: t.colors.surfaceAlt },
  // Inside the message box's right end
  attachInside: { marginLeft: -52, backgroundColor: 'transparent' },
  input: {
    ...t.type.input, flex: 1, maxHeight: 120, minHeight: 44, backgroundColor: t.colors.surface, borderRadius: 22,
    paddingHorizontal: Space.lg, paddingTop: 11, paddingBottom: 11, borderWidth: 1, borderColor: t.isDark ? t.colors.outline : t.colors.border,
    outlineStyle: 'none',
  } as any,
  send: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', backgroundColor: t.colors.primary },
}));
