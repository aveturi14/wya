import EventChat from '@/components/event/EventChat';
import SplitWhoSheet from '@/components/event/SplitWhoSheet';
import { Guest } from '@/components/GuestList';
import type { useEventChat } from '@/hooks/useEventChat';
import { suggestCommands } from '@/lib/commands';
import { Event, Profile } from '@/lib/types';

/** The Chat tab: the messages and composer, and the "who's in?" sheet for /split. */
export default function ChatTab({ chat, event, host, guests, userId, isHost, isGoing, canChat, nameOf, focusTick }: {
  chat: ReturnType<typeof useEventChat>;
  event: Event;
  host: Profile | null;
  guests: Guest[];
  userId?: string;
  isHost: boolean;
  isGoing: boolean;
  canChat: boolean;
  nameOf: (userId: string | null) => string | null;
  focusTick: number;
}) {
  // Who can be in a split: the host and Going guests (a no-show is dropped when the host can see it; the database checks the rest)
  const splitPeople = [
    { id: event.host_id, name: host?.full_name ?? null, avatarUrl: host?.avatar_url },
    ...guests.filter((g) => g.status === 'yes' && g.attended !== false).map((g) => ({ id: g.user_id, name: g.full_name, avatarUrl: g.avatar_url })),
  ];
  return (
    <>
      <EventChat
        eventId={event.id}
        eventTheme={event.theme}
        header={null}
        canChat={canChat}
        messages={chat.messages}
        myId={userId}
        isHost={isHost}
        nameOf={nameOf}
        listRef={chat.listRef}
        pollVersions={chat.pollVersions}
        focusTick={focusTick}
        planTick={chat.planTick}
        receiptTick={chat.receiptTick}
        draft={chat.draft}
        onDraftChange={chat.setDraft}
        onSend={chat.send}
        sending={chat.sending}
        onPickImage={chat.pickImage}
        sendingImage={chat.sendingImage}
        suggestions={canChat ? suggestCommands(chat.draft, isHost) : []}
        onUseCommand={(name) => chat.setDraft(`/${name} `)}
      />
      {isGoing && userId && (
        <SplitWhoSheet
          visible={!!chat.splitDraft}
          onClose={() => chat.setSplitDraft(null)}
          description={chat.splitDraft?.description ?? ''}
          totalCents={chat.splitDraft?.totalCents ?? 0}
          people={splitPeople}
          payerId={userId}
          busy={chat.sending}
          onConfirm={chat.sendSplit}
        />
      )}
    </>
  );
}
