import ListRow, { ListGroup } from '@/components/ui/ListRow';
import Sheet from '@/components/ui/Sheet';
import { Motion } from '@/constants/motion';
import { confirmAction, showAlert } from '@/lib/alert';
import { supabase } from '@/lib/supabase';
import { useEffect, useState } from 'react';

/**
 * The ••• menu on an event: share and invite, and, for a guest, stopping the host's direct
 * invites or undoing that (EVT-E5, EVT-E27). Muting is private: the host just sees
 * "can't be invited right now" (8.8).
 */
export default function EventMenu({ visible, onClose, mute, onShare, onInvite }: {
  visible: boolean;
  onClose: () => void;
  mute?: { hostId: string; hostName: string }; // guests only
  onShare?: () => void;
  onInvite?: () => void;
}) {
  const [muted, setMuted] = useState<boolean>();
  const hostId = mute?.hostId;

  useEffect(() => {
    if (!visible || !hostId) return;
    // You can only read your own mutes, so one row means you muted this host
    supabase.from('host_mutes').select('host_id').eq('host_id', hostId).maybeSingle()
      .then(({ data, error }) => setMuted(error ? undefined : !!data));
  }, [visible, hostId]);

  // shortcut: waits a fixed time for this sheet to slide away before the next thing (iOS shows one modal at a time)
  const then = (run: () => void) => { onClose(); setTimeout(run, Motion.slow); };

  const toggleMute = async () => {
    if (!mute) return;
    const name = mute.hostName;
    if (!muted) {
      const ok = await confirmAction('Stop direct invites?', `${name} won't be able to add you to events straight from wya. Invite links still work. They won't be told.`, 'Stop them');
      if (!ok) return;
    }
    const { error } = await supabase.rpc(muted ? 'unmute_host' : 'mute_host', { p_host_id: mute.hostId });
    if (error) { showAlert('Could not save', error.message); return; }
    showAlert('Done', muted ? `${name} can invite you straight from wya again.` : 'You can undo this from the ••• menu on their events.');
    setMuted(!muted);
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <ListGroup tone="alt">
        {onShare && <ListRow icon="share-outline" title="Share invite" onPress={() => then(onShare)} />}
        {onInvite && <ListRow icon="person-add-outline" title="Invite people" subtitle="From past events, or send the link" onPress={() => then(onInvite)} />}
        {mute && muted !== undefined && (
          <ListRow
            icon={muted ? 'notifications-outline' : 'notifications-off-outline'}
            title={muted ? `Let ${mute.hostName} invite me again` : `Stop direct invites from ${mute.hostName}`}
            titleLines={2}
            onPress={() => then(toggleMute)}
          />
        )}
      </ListGroup>
    </Sheet>
  );
}
