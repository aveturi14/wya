import { useUnread } from '@/hooks/useUnread';
import { showAlert } from '@/lib/alert';
import { shrink } from '@/lib/album';
import { billTotal, parseBillText } from '@/lib/billText';
import { commandsFor, ParsedCommand, parseCommand } from '@/lib/commands';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { offerPayidSetup } from '@/lib/payidPrompt';
import { freshChannel } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import { ChatMessage, PROFILE_COLUMNS } from '@/lib/types';
import { uploadFile } from '@/lib/upload';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Keyboard } from 'react-native';

/**
 * An event chat's messages, Realtime, sending and commands. Held by the event page, not the
 * Chat tab, so a half-typed message survives a look at another tab.
 */
export function useEventChat({ id, userId, isHost, active, onOpenBills }: {
  id: string;
  userId: string | undefined;
  isHost: boolean;
  active: boolean; // the Chat tab is showing and this person may chat
  onOpenBills: () => void;
}) {
  const router = useRouter();
  const { refresh: refreshBadges } = useUnread();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sendingImage, setSendingImage] = useState(false);
  const [sending, setSending] = useState(false);
  // "/split 120 Dinner" waiting for the payer to pick who's in
  const [splitDraft, setSplitDraft] = useState<{ description: string; totalCents: number } | null>(null);
  // Bumped per poll when a vote arrives over Realtime, so that poll reloads its results
  const [pollVersions, setPollVersions] = useState<Record<string, number>>({});
  // Bumped when the plan changes over Realtime (8.9), so plan cards reload
  const [planTick, setPlanTick] = useState(0);
  // Bumped when someone ticks or confirms on a bill (8.18), so bill cards reload
  const [receiptTick, setReceiptTick] = useState(0);
  const listRef = useRef<FlatList>(null);

  // While the chat is open, everything in it counts as read
  const markRead = useCallback(async () => {
    await supabase.rpc('mark_chat_read', { p_event_id: id });
    refreshBadges();
  }, [id, refreshBadges]);

  const fetchMessages = useCallback(async () => {
    const { data } = await supabase
      .from('chat_messages')
      .select(`*, profile:profiles(${PROFILE_COLUMNS})`)
      .eq('event_id', id)
      .order('created_at', { ascending: true });
    if (data) setMessages(data as ChatMessage[]);
    markRead();
  }, [id, markRead]);

  const appendMessage = useCallback(async (messageId: string) => {
    const { data } = await supabase
      .from('chat_messages')
      .select(`*, profile:profiles(${PROFILE_COLUMNS})`)
      .eq('id', messageId)
      .single();
    if (data) setMessages((prev) => [...prev, data as ChatMessage]);
    markRead();
  }, [markRead]);

  useEffect(() => {
    if (!active) return;
    const bumpPoll = (messageId: string | undefined) => {
      if (messageId) setPollVersions((v) => ({ ...v, [messageId]: (v[messageId] ?? 0) + 1 }));
    };
    fetchMessages();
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
      // The plan (8.9): any change reloads the plan cards; deletes can't be filtered, so any delete does too
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plan_items', filter: `event_id=eq.${id}` }, () => setPlanTick((n) => n + 1))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'plan_items' }, () => setPlanTick((n) => n + 1))
      // Bills (8.18): ticks and confirmations move the card's progress line
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_claims', filter: `event_id=eq.${id}` }, () => setReceiptTick((n) => n + 1))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'receipt_claims' }, () => setReceiptTick((n) => n + 1))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_confirmations', filter: `event_id=eq.${id}` }, () => setReceiptTick((n) => n + 1))
      .subscribe();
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
        // "/bill" on its own opens Money; with lines, it becomes a draft the payer checks before sending
        if (!cmd.text) { setDraft(''); onOpenBills(); return; }
        const parsed = parseBillText(cmd.text);
        if (!parsed.lines.some((l) => l.kind === 'item')) {
          showAlert('Almost', 'Add each thing with its price, like: /bill pizza 24, 2 beers 26, service 10%');
          return;
        }
        setSending(true);
        const { data: rid, error: failed } = await supabase.rpc('create_bill', {
          p_event_id: id, p_items: parsed.lines, p_total_cents: billTotal(parsed.lines), p_description: parsed.description ?? undefined,
        });
        setSending(false);
        if (failed) { showAlert("Couldn't start the bill", failed.message); return; }
        setDraft('');
        router.push(`/receipt/${rid}`);
        return;
      }
      case 'split': {
        // "/split" on its own: split the bill item by item (8.18)
        if (cmd.scan) { setDraft(''); onOpenBills(); return; }
        // Pick who shared it first, so someone who had none of it isn't asked to pay
        setSplitDraft({ description: cmd.description, totalCents: cmd.totalCents });
        return;
      }
      case 'poll': {
        setSending(true);
        const { error } = await supabase.rpc('create_poll', { p_event_id: id, p_question: cmd.question, p_options: cmd.options, p_multi: false });
        setSending(false);
        if (error) { showAlert('Could not start the poll', error.message); return; }
        haptics.success();
        setDraft('');
      }
    }
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || !userId) return;
    const cmd = parseCommand(text, isHost);
    if (cmd) { await runCommand(cmd); return; }
    const { error } = await supabase.from('chat_messages').insert({ event_id: id, user_id: userId, kind: 'text', content: text });
    // Keep the draft so a refused or offline send isn't lost (CHAT-E1)
    if (error) { showAlert('Could not send', friendlyError(error, 'Your message is still here. Try again in a moment.')); return; }
    setDraft('');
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

  const sendSplit = async (participants: string[] | null) => {
    if (!splitDraft) return;
    setSending(true);
    const { error } = await supabase.rpc('create_split', {
      p_event_id: id, p_description: splitDraft.description, p_total_cents: splitDraft.totalCents, p_participants: participants ?? undefined,
    });
    setSending(false);
    if (error) {
      if (error.hint === 'payid_required') offerPayidSetup(error.message);
      else showAlert('Could not split the bill', error.message);
      return;
    }
    haptics.success();
    setSplitDraft(null);
    setDraft('');
  };

  return { messages, draft, setDraft, send, sending, pickImage, sendingImage, splitDraft, setSplitDraft, sendSplit, pollVersions, planTick, receiptTick, listRef };
}
