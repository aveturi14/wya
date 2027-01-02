import type { AskPrefill } from '@/components/money/AskSheet';
import { useUnread } from '@/hooks/useUnread';
import { showAlert } from '@/lib/alert';
import { shrink } from '@/lib/album';
import { parseBillText } from '@/lib/billText';
import { commandsFor, ParsedCommand, parseCommand } from '@/lib/commands';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { offerPayidSetup } from '@/lib/payidPrompt';
import { freshChannel } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import { ChatMessage, PROFILE_COLUMNS } from '@/lib/types';
import { uploadFile } from '@/lib/upload';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Keyboard } from 'react-native';

/**
 * An event chat's messages, Realtime, sending and commands. Held by the event page, not the
 * Chat tab, so a half-typed message survives a look at another tab.
 */
export function useEventChat({ id, userId, isHost, active, drafts, onRefused }: {
  id: string;
  userId: string | undefined;
  isHost: boolean;
  active: boolean; // the Chat tab is showing and this person may chat
  drafts?: Map<string, string>; // half-typed messages by event, so they outlive this chat (D7)
  onRefused?: () => void; // a send failed: the host may have just turned chat off
}) {
  const { refresh: refreshBadges } = useUnread();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraftState] = useState(() => drafts?.get(id) ?? '');
  // Written straight to the map too: a send that finishes after you switch chats must still reach it
  const draftRef = useRef(draft);
  const setDraft = (v: string) => { draftRef.current = v; drafts?.set(id, v); setDraftState(v); setNotSent(false); };
  // What's in the box now, which may not be what was there when a send began
  const typedNow = () => drafts?.get(id) ?? draftRef.current;
  // The word filter refused what's in the box (R9)
  const [notSent, setNotSent] = useState(false);
  const blockedWord = (error: { message?: string; hint?: string }) => {
    const blocked = [error.hint, error.message].includes('blocked_word');
    setNotSent(blocked);
    return blocked;
  };
  const [sendingImage, setSendingImage] = useState(false);
  const [sending, setSending] = useState(false);
  // Two taps can land before `sending` re-renders, so the guard is a ref
  const sendingRef = useRef(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  // The event whose messages have been read, or failed to: until then an empty list means nothing yet
  const [readFor, setReadFor] = useState<string>();
  // Messages that arrived live while a read of them all was out
  const arrived = useRef(new Set<string>());
  // The "Ask for money" sheet, filled in by /split, /bill or the + menu; null when closed
  const [ask, setAsk] = useState<AskPrefill | null>(null);
  // Something was asked for: the command that opened the sheet has done its job
  const asked = () => { if (draft.startsWith('/')) setDraft(''); };
  // Bumped per poll when a vote arrives over Realtime, so that poll reloads its results
  const [pollVersions, setPollVersions] = useState<Record<string, number>>({});
  // Bumped when someone ticks or confirms on a bill (8.18), so bill cards reload
  const [receiptTick, setReceiptTick] = useState(0);
  const listRef = useRef<FlatList>(null);

  // While the chat is open, everything in it counts as read
  const markRead = useCallback(async () => {
    await supabase.rpc('mark_chat_read', { p_event_id: id });
    refreshBadges();
  }, [id, refreshBadges]);

  const fetchMessages = useCallback(async () => {
    arrived.current.clear();
    // shortcut: the newest 1,000 only (PostgREST's cap), load older ones on scroll when a chat outgrows it
    const { data, error } = await supabase
      .from('chat_messages')
      .select(`*, profile:profiles(${PROFILE_COLUMNS})`)
      .eq('event_id', id)
      .order('created_at', { ascending: false })
      .limit(1000);
    setReadFor(id);
    if (!data) { setLoadError(error); return; }
    setLoadError(null);
    const rows = (data as ChatMessage[]).reverse();
    setMessages((prev) => [...rows, ...prev.filter((m) => arrived.current.has(m.id) && !rows.some((r) => r.id === m.id))]);
    markRead();
  }, [id, markRead]);

  const appendMessage = useCallback(async (messageId: string) => {
    const { data } = await supabase
      .from('chat_messages')
      .select(`*, profile:profiles(${PROFILE_COLUMNS})`)
      .eq('id', messageId)
      .single();
    if (data) {
      arrived.current.add(messageId);
      setMessages((prev) => (prev.some((m) => m.id === messageId) ? prev : [...prev, data as ChatMessage]));
    }
    markRead();
  }, [markRead]);

  useEffect(() => {
    if (!active) return;
    const bumpPoll = (messageId: string | undefined) => {
      if (messageId) setPollVersions((v) => ({ ...v, [messageId]: (v[messageId] ?? 0) + 1 }));
    };
    fetchMessages();
    // Nothing sent while the connection was down is replayed: read again once it's listening again
    let missed = false;
    const channel = freshChannel(`chat:${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `event_id=eq.${id}` }, (payload) => appendMessage(payload.new.id))
      // Cards change in place (a poll being closed); keep the sender profile we already have
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `event_id=eq.${id}` },
        (payload) => setMessages((prev) => prev.map((m) => (m.id === payload.new.id ? { ...m, ...(payload.new as Partial<ChatMessage>) } : m))))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'poll_votes', filter: `event_id=eq.${id}` },
        (payload) => bumpPoll(payload.new.message_id))
      // DELETEs can't be filtered and carry only the primary key (which includes message_id)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'poll_votes' },
        (payload) => bumpPoll(payload.old.message_id))
      // Bills (8.18): ticks and confirmations move the card's progress line
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_claims', filter: `event_id=eq.${id}` }, () => setReceiptTick((n) => n + 1))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'receipt_claims' }, () => setReceiptTick((n) => n + 1))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_confirmations', filter: `event_id=eq.${id}` }, () => setReceiptTick((n) => n + 1))
      // "SUBSCRIBED" comes before the database changes are flowing; this message says they are
      .on('system', {}, (m) => {
        if (m.extension !== 'postgres_changes' || m.status !== 'ok') return;
        if (missed) fetchMessages();
        missed = true;
      })
      .subscribe((status) => { if (status !== 'SUBSCRIBED') missed = true; });
    return () => { supabase.removeChannel(channel); };
  }, [active, id, fetchMessages, appendMessage]);

  // Opening the keyboard hides the bottom of the chat: bring the latest messages back into view
  useEffect(() => {
    if (!active) return;
    const sub = Keyboard.addListener('keyboardDidShow', () => listRef.current?.scrollToEnd({ animated: true }));
    return () => sub.remove();
  }, [active]);

  // "/poll …" and friends (Phase 8.2): parsed here, checked by the database
  const runCommand = async (cmd: ParsedCommand) => {
    switch (cmd.name) {
      case 'help':
        showAlert('Things you can type', commandsFor(isHost).map((c) => `${c.usage}\n${c.description}`).join('\n\n'));
        setDraft('');
        return;
      case 'unknown':
        showAlert(`There's no /${cmd.typed}`, cmd.suggestion ? `Did you mean ${cmd.suggestion.usage}?` : 'Type /help to see what you can do here.');
        return;
      case 'error':
        showAlert('Almost', cmd.message);
        return;
      case 'bill': {
        // "/bill" on its own opens the sheet; with lines, the payer checks them there first
        if (!cmd.text) { setDraft(''); setAsk({ kind: 'after' }); return; }
        const parsed = parseBillText(cmd.text);
        if (!parsed.lines.some((l) => l.kind === 'item')) {
          showAlert('Almost', 'Add each thing with its price, like: /bill pizza 24, 2 beers 26, service 10%');
          return;
        }
        setAsk({ kind: 'after', lines: parsed.lines, what: parsed.description ?? undefined });
        return;
      }
      case 'split': {
        // "/split" on its own: split the bill item by item (8.18)
        if (cmd.scan) { setDraft(''); setAsk({ kind: 'after' }); return; }
        setAsk({ kind: 'after', how: 'split', what: cmd.description, total: (cmd.totalCents / 100).toFixed(2) });
        return;
      }
      case 'poll': {
        setSending(true);
        const { error } = await supabase.rpc('create_poll', { p_event_id: id, p_question: cmd.question, p_options: cmd.options, p_multi: false });
        setSending(false);
        if (error) { if (!blockedWord(error)) showAlert('Could not start the poll', error.message); return; }
        haptics.success();
        if (typedNow() === draft) setDraft('');
      }
    }
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || !userId || sendingRef.current) return;
    sendingRef.current = true;
    try {
      const cmd = parseCommand(text, isHost);
      if (cmd) await runCommand(cmd);
      else await sendText(text, userId);
    } finally {
      sendingRef.current = false;
    }
  };

  const sendText = async (text: string, from: string) => {
    // Cleared now, not after: whatever is typed while this is on its way must stay
    setDraft('');
    setSending(true);
    const { error } = await supabase.from('chat_messages').insert({ event_id: id, user_id: from, kind: 'text', content: text });
    setSending(false);
    if (!error) return;
    // Put it back so a refused or offline send isn't lost (CHAT-E1), ahead of anything typed since
    const since = typedNow();
    setDraft(since ? `${draft}\n${since}` : draft);
    if (blockedWord(error)) return;
    onRefused?.();
    showAlert('Could not send', friendlyError(error, 'Your message is still here. Try again in a moment.'));
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
    if (result.canceled || !result.assets[0] || !userId) return;
    setSendingImage(true);
    try {
      // Sharp on a big screen but not a 12 MB original: the same size and quality as the album
      const photo = await shrink(result.assets[0].uri, 2560, 0.85);
      const path = await uploadFile('event-images', `chat/${userId}/${Date.now()}.jpg`, photo.uri, 'image/jpeg');
      const { error } = await supabase.from('chat_messages').insert({ event_id: id, user_id: userId, kind: 'image', content: null, image_path: path });
      if (error) {
        // Don't leave an orphaned file behind if the message couldn't be saved
        await supabase.storage.from('event-images').remove([path]);
        throw error;
      }
    } catch (e) {
      showAlert('Could not send image', friendlyError(e, 'Upload failed'));
    } finally {
      setSendingImage(false);
    }
  };

  return { messages, loaded: readFor === id, loadError, reload: fetchMessages, draft, notSent, setDraft, send, sending, pickImage, sendingImage, ask, setAsk, asked, pollVersions, receiptTick, listRef };
}
