import { useAuth } from '@/hooks/useAuth';
import { showAlert } from '@/lib/alert';
import { smsUrl, webUrl, whatsappUrl } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useState } from 'react';

export type ShareChannel = 'whatsapp' | 'sms' | 'copy';

/**
 * WhatsApp, a text or Copy link for an invite: wya prepares the message and link; the person picks the
 * chat and sends it. `copied` is true for two seconds after a copy, for the tile's label.
 */
export function useInviteHandOff() {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);

  const send = async (channel: ShareChannel, code: string, title: string) => {
    const { data: me } = user ? await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle() : { data: null };
    const inviter = me?.full_name ? `${me.full_name.split(' ')[0]} invited you` : "You're invited";
    const message = `${inviter} to ${title}: ${webUrl(`invite/${code}`)}`;
    try {
      if (channel === 'copy') {
        await Clipboard.setStringAsync(message);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        await Linking.openURL(channel === 'whatsapp' ? whatsappUrl(message) : smsUrl(message));
      }
    } catch {
      showAlert(
        channel === 'copy' ? 'Could not copy it' : 'Could not open it',
        channel === 'copy' ? 'Copy the link from the event page instead.' : channel === 'whatsapp' ? 'Is WhatsApp installed?' : 'This device has no messages app.',
      );
    }
  };

  return { copied, send };
}
