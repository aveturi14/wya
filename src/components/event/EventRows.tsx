import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { Album } from '@/lib/album';
import { supabase } from '@/lib/supabase';
import { useEffect, useState } from 'react';

export type EventPageName = 'chat' | 'bills' | 'photos';

/**
 * A phone's way into Chat, Money and Photos (#394): a row each with one line about what's
 * inside. Money and Photos are left out for people who may not see them.
 */
export default function EventRows({ eventId, userId, canChat, seesPhotos, money, onBills, version, onOpen, off, ready = true }: {
  eventId: string;
  userId?: string;
  canChat: boolean;
  seesPhotos: boolean;
  money?: string; // moneyLine(), once the debts have loaded
  onBills: boolean;
  version: string; // the lines are read again when this changes (a page closed, the screen regained focus)
  onOpen: (page: EventPageName) => void;
  off?: { chat: boolean; photos: boolean }; // turned off for you by the host (R6a)
  ready?: boolean; // the hidden and reported lists are in, so the latest message may show
}) {
  const [chat, setChat] = useState<string>();
  const [photos, setPhotos] = useState<string>();

  useEffect(() => {
    if (!canChat) return;
    supabase.rpc('get_my_chats').then(({ data }) => {
      if (!Array.isArray(data)) return;
      const c = data.find((row) => row.event_id === eventId);
      const sender = c?.last_sender_id === userId ? 'You' : c?.last_sender_name?.split(' ')[0];
      setChat(c?.last_message ? `${sender ? `${sender}: ` : ''}${c.last_message}` : 'No messages yet');
    });
  }, [eventId, userId, canChat, version]);

  useEffect(() => {
    if (!seesPhotos) return;
    supabase.rpc('get_album', { p_event_id: eventId }).then(({ data }) => {
      const count = (data as Album | null)?.photos?.length;
      if (count === undefined) return;
      setPhotos(count === 0 ? 'None yet' : count === 1 ? '1 photo' : `${count} photos`);
    });
  }, [eventId, seesPhotos, version]);

  const row = (page: EventPageName, icon: 'chatbubble-outline' | 'wallet-outline' | 'images-outline', title: string, line?: string) => (
    <ListRow key={page} icon={icon} title={title} subtitle={line} chevron onPress={() => onOpen(page)} accessibilityLabel={line ? `${title}. ${line}` : title} />
  );

  return (
    <ListGroup>
      {row('chat', 'chatbubble-outline', 'Chat', off?.chat ? 'Off for you' : canChat ? (ready ? chat : undefined) : 'For people who are coming')}
      {onBills && row('bills', 'wallet-outline', 'Money', money)}
      {seesPhotos && row('photos', 'images-outline', 'Photos', off?.photos ? 'Off for you' : photos)}
    </ListGroup>
  );
}
