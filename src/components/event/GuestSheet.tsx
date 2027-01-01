import GuestList, { Guest } from '@/components/GuestList';
import SafetySheet from '@/components/safety/SafetySheet';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import TitleBar from '@/components/ui/TitleBar';
import { Space } from '@/constants/theme';
import type { Safety } from '@/hooks/useSafety';
import { confirmAction, showAlert } from '@/lib/alert';
import { haptics } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { useState } from 'react';
import { View } from 'react-native';

/** What the host can do to a person on the list, from the sheet or from a request card. */
export function useGuestActions(eventId: string, onChanged: () => void) {
  const remove = async (guest: Guest) => {
    const name = guest.full_name ?? 'this guest';
    // Someone who said no without an account has no place to lose: it's only their answer on the list
    if (guest.no_account) {
      const ok = await confirmAction('Remove answer', `Remove ${guest.full_name ?? "this"} "can't make it" from your list?`, 'Remove', true);
      if (!ok) return;
      const { error } = await supabase.from('link_declines').delete().eq('id', guest.user_id);
      if (error) { showAlert('Could not remove answer', error.message); return; }
      onChanged();
      return;
    }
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

  return { remove, approve, decline };
}

/** Who's coming (H6) for the host, Who's going for a guest, over the event. */
export default function GuestSheet({ eventId, visible, onClose, guests, isHost, subtitle, onChanged, onRemind, safety, host }: {
  eventId: string;
  visible: boolean;
  onClose: () => void;
  guests: Guest[];
  isHost: boolean;
  subtitle: string;
  onChanged: () => void;
  onRemind?: () => void;
  safety: Safety;
  host?: Guest;
}) {
  const [menu, setMenu] = useState<{ guest: Guest; open: boolean } | null>(null);
  const { remove, approve, decline } = useGuestActions(eventId, onChanged);
  // What remind_unanswered nudges: everyone still invited, and the Maybes
  const nudge = guests.filter((g) => g.status === 'invited' || g.status === 'maybe').length;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={!isHost ? "Who's going" : (
        // The bar brings its own side padding; the sheet's header already has it
        <View style={{ marginHorizontal: -Space.lg }}>
          <TitleBar title="Who's coming" onBack={onClose} action={nudge > 0 && onRemind && <Button title={`Remind ${nudge}`} variant="soft" size="sm" onPress={onRemind} />} />
        </View>
      )}
      subtitle={isHost ? undefined : subtitle}
      height={isHost ? '90%' : undefined}
    >
      <GuestList
        guests={guests}
        isHost={isHost}
        onRemove={isHost ? remove : undefined}
        onApprove={isHost ? approve : undefined}
        onDecline={isHost ? decline : undefined}
        safety={safety}
        host={host}
        onMore={(guest) => setMenu({ guest, open: true })}
      />
      {/* Inside the list's sheet: iOS can only stack a second sheet from within the first */}
      {menu && (
        <SafetySheet
          key={menu.guest.user_id}
          safety={safety}
          target={{ kind: 'person', id: menu.guest.user_id, userId: menu.guest.user_id, name: menu.guest.full_name ?? 'Unknown' }}
          visible={visible && menu.open}
          onClose={() => setMenu({ ...menu, open: false })}
          onRemoveFromEvent={isHost && menu.guest.user_id !== host?.user_id ? () => remove(menu.guest) : undefined}
        />
      )}
    </Sheet>
  );
}
