import GuestList, { Guest } from '@/components/GuestList';
import Sheet from '@/components/ui/Sheet';
import { confirmAction, showAlert } from '@/lib/alert';
import { haptics } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';

/** Who's going, over the event. The host can also remove people and answer requests to join. */
export default function GuestSheet({ eventId, visible, onClose, guests, isHost, subtitle, onChanged }: {
  eventId: string;
  visible: boolean;
  onClose: () => void;
  guests: Guest[];
  isHost: boolean;
  subtitle: string;
  onChanged: () => void;
}) {
  const remove = async (guest: Guest) => {
    const name = guest.full_name ?? 'this guest';
    const ok = await confirmAction('Remove guest', `Remove ${name}? They'll lose access to this event and its chat, and can't rejoin with the invite link.`, 'Remove', true);
    if (!ok) return;
    const { error } = await supabase.rpc('remove_guest', { p_event_id: eventId, p_user_id: guest.user_id });
    if (error) { showAlert('Could not remove guest', error.message); return; }
    onChanged();
  };

  // Someone asked to join through a link that needs approval (8.1)
  const approve = async (guest: Guest) => {
    const { error } = await supabase.rpc('approve_join', { p_event_id: eventId, p_user_id: guest.user_id });
    if (error) { showAlert('Could not let them in', error.message); return; }
    haptics.success();
    onChanged();
  };

  const decline = async (guest: Guest) => {
    const name = guest.full_name ?? 'this person';
    const ok = await confirmAction('Decline request', `Decline ${name}? They won't be able to ask again with this link.`, 'Decline', true);
    if (!ok) return;
    const { error } = await supabase.rpc('decline_join', { p_event_id: eventId, p_user_id: guest.user_id });
    if (error) { showAlert('Could not decline', error.message); return; }
    onChanged();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={isHost ? 'Guests' : "Who's going"} subtitle={subtitle} height={isHost ? '88%' : undefined}>
      <GuestList guests={guests} isHost={isHost} onRemove={isHost ? remove : undefined} onApprove={isHost ? approve : undefined} onDecline={isHost ? decline : undefined} />
    </Sheet>
  );
}
