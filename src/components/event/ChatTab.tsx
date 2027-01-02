import EventChat from '@/components/event/EventChat';
import AskSheet from '@/components/money/AskSheet';
import type { useEventChat } from '@/hooks/useEventChat';
import type { Safety } from '@/hooks/useSafety';
import { suggestCommands } from '@/lib/commands';
import { Event } from '@/lib/types';
import { ReactNode } from 'react';

/** The Chat tab: the messages and composer, and "Ask for money" for /split, /bill and the + menu. */
export default function ChatTab({ chat, event, userId, isHost, isGoing, canChat, nameOf, focusTick, leading, safety }: {
  chat: ReturnType<typeof useEventChat>;
  event: Event;
  userId?: string;
  isHost: boolean;
  isGoing: boolean;
  canChat: boolean;
  nameOf: (userId: string | null) => string | null;
  focusTick: number;
  leading?: ReactNode; // phones: the back arrow beside the message box
  safety: Safety;
}) {
  return (
    <>
      <EventChat
        header={null}
        leading={leading}
        safety={safety}
        notSent={chat.notSent}
        loading={!chat.loaded}
        loadError={chat.loadError}
        onRetry={chat.reload}
        canChat={canChat}
        messages={chat.messages}
        myId={userId}
        isHost={isHost}
        nameOf={nameOf}
        listRef={chat.listRef}
        pollVersions={chat.pollVersions}
        focusTick={focusTick}
        receiptTick={chat.receiptTick}
        draft={chat.draft}
        onDraftChange={chat.setDraft}
        onSend={chat.send}
        sending={chat.sending}
        onPickImage={chat.pickImage}
        sendingImage={chat.sendingImage}
        suggestions={canChat ? suggestCommands(chat.draft, isHost) : []}
        onUseCommand={(name) => chat.setDraft(`/${name} `)}
        onAsk={isHost || isGoing ? () => chat.setAsk({}) : undefined}
      />
      <AskSheet eventId={event.id} visible={!!chat.ask} prefill={chat.ask ?? undefined} onClose={() => chat.setAsk(null)} onDone={chat.asked} />
    </>
  );
}
