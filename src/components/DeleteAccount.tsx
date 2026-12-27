import { LAST_EMAIL_KEY } from '@/components/auth/useEmailCode';
import Button from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { confirmAction, showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';
import { Platform, Share } from 'react-native';

/** In-app account deletion (the App Store requires it). The rules live in delete_my_account. */
export default function DeleteAccount() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);

  const download = async () => {
    const { data, error } = await supabase.rpc('export_my_data');
    if (error) { showAlert("Couldn't get your data", friendlyError(error)); return; }
    const text = JSON.stringify(data, null, 2);
    if (Platform.OS !== 'web') { await Share.share({ message: text }); return; }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = 'wya-my-data.json';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const remove = async () => {
    if (!user || !(await confirmAction('Delete your account?',
      "Your profile, messages, photos and PayID are removed. Payments stay visible to the people involved as \"Deleted user\". Money owed to you is let off. This can't be undone.",
      'Delete account', true))) return;
    setBusy(true);
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) {
      setBusy(false);
      // The function passes on the database's reason ("Settle what you owe first…")
      const reason = await (error as { context?: Response }).context?.json?.().catch(() => null);
      showAlert("Couldn't delete your account", reason?.message ?? friendlyError(error));
      return;
    }
    // Local only: the account and its sessions are already gone, and a server sign-out for a
    // deleted user can fail and keep the session (#311)
    await supabase.auth.signOut({ scope: 'local' });
    // The account is gone, so Sign in shouldn't offer its address any more
    await AsyncStorage.removeItem(LAST_EMAIL_KEY).catch(() => {});
    setBusy(false);
  };

  return (
    <>
      <Button title="Download my data" variant="ghost" icon="download-outline" onPress={download} />
      <Button title="Delete account" variant="ghost" loading={busy} onPress={remove} />
    </>
  );
}
