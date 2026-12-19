import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import TextField from '@/components/ui/TextField';
import { Fonts, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useState } from 'react';
import { Text } from 'react-native';

/**
 * "Let Hana know?" (G5): Can't go without an account. Two optional fields and Send; no email, no code
 * (redesign decision 1). decline_invite records it for the host and returns nothing, so the guest
 * sees no more than the preview. `onSent` runs once the host has it.
 */
export default function DeclineSheet({ visible, onClose, onSent, code, hostFirst }: {
  visible: boolean;
  onClose: () => void;
  onSent: () => void;
  code: string;
  hostFirst: string;
}) {
  const { theme } = useTheme();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    if (sending) return;
    setSending(true); setError('');
    const { error: e } = await supabase.rpc('decline_invite', { p_code: code, p_name: name.trim() || undefined, p_note: note.trim() || undefined });
    setSending(false);
    if (e) { setError(friendlyError(e, "Couldn't send that. Try again in a moment.")); return; }
    onSent();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      centeredOnWide
      title={
        <Text style={theme.type.heading} accessibilityRole="header">
          Let {hostFirst} <Text style={{ fontFamily: Fonts.serif, fontSize: 24 }}>know?</Text>
        </Text>
      }
      contentStyle={{ gap: Space.md }}
    >
      <Text style={theme.type.bodySecondary}>No account needed. Both are optional.</Text>
      <TextField label="Your name" value={name} onChangeText={setName} placeholder={`So ${hostFirst} knows who`} autoCapitalize="words" autoComplete="name" textContentType="name" maxLength={60} returnKeyType="next" />
      <TextField label="A note" value={note} onChangeText={setNote} placeholder="Have fun! Next time." multiline maxLength={280} />
      <Button title="Send" size="lg" onPress={send} loading={sending} />
      {!!error && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]} accessibilityRole="alert">{error}</Text>}
      <Text style={[theme.type.caption, { textAlign: 'center' }]}>Without a name, {hostFirst} sees &quot;Someone can&apos;t make it&quot;.</Text>
    </Sheet>
  );
}
