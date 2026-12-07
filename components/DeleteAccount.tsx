import Button from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { confirmAction, showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useState } from 'react';

/** In-app account deletion (the App Store requires it). The rules live in delete_my_account. */
export default function DeleteAccount() {
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!user || !(await confirmAction('Delete your account?',
      "Your profile, messages, photos and PayID are removed. Payments stay visible to the people involved as \"Deleted user\". Money owed to you is let off. This can't be undone.",
      'Delete account', true))) return;
    setBusy(true);
    // Collect file paths first: the rows that point to them are about to go
    const [photos, chats, receipts, avatars] = await Promise.all([
      supabase.from('photos').select('path, thumb_path').eq('user_id', user.id),
      supabase.from('chat_messages').select('image_path').eq('user_id', user.id).not('image_path', 'is', null),
      supabase.from('receipts').select('image_path').eq('payer_id', user.id).not('image_path', 'is', null),
      supabase.storage.from('avatars').list(user.id),
    ]);
    const { error } = await supabase.rpc('delete_my_account');
    if (error) { setBusy(false); showAlert("Couldn't delete your account", friendlyError(error)); return; }
    // After the database says yes, so a refused deletion loses nothing. The session token still works briefly.
    // shortcut: best effort from the app (a closed app leaves files), move to a server job before launch.
    const files: [string, string[]][] = [
      ['album', (photos.data ?? []).flatMap((p) => [p.path, p.thumb_path])],
      ['event-images', (chats.data ?? []).map((m) => m.image_path)],
      ['receipts', (receipts.data ?? []).map((r) => r.image_path)],
      ['avatars', (avatars.data ?? []).map((f) => `${user.id}/${f.name}`)],
    ];
    await Promise.all(files.filter(([, paths]) => paths.length).map(([bucket, paths]) => supabase.storage.from(bucket).remove(paths)));
    await signOut();
  };

  return <Button title="Delete account" variant="ghost" loading={busy} onPress={remove} />;
}
