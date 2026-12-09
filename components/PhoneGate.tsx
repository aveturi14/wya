import Button from '@/components/ui/Button';
import TabScreen from '@/components/ui/TabScreen';
import TextField from '@/components/ui/TextField';
import { Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useState } from 'react';
import { Text, View } from 'react-native';

/**
 * Hosting needs a phone number on the account (#96): someone who only came in with an emailed
 * code adds one here before their first event or collection. It stays private (nobody can read
 * another person's number).
 * shortcut: this gates the Create tab only; the database doesn't refuse create_event without a
 * phone. Add a check there if people start skipping the app.
 */
export default function PhoneGate() {
  const { user, refreshProfile } = useAuth();
  const { theme } = useTheme();
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (phone.replace(/\D/g, '').length < 8) { setError('Enter a phone number we can reach you on'); return; }
    setSaving(true); setError('');
    const { error } = await supabase.from('profiles').update({ phone: phone.trim() }).eq('id', user!.id);
    if (error) setError(friendlyError(error));
    else await refreshProfile();
    setSaving(false);
  };

  return (
    <TabScreen keyboardAvoiding contentContainerStyle={{ paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.md }}>
      <Text style={theme.type.title} accessibilityRole="header">Add your phone to host</Text>
      <Text style={theme.type.bodySecondary}>
        To plan events or collect money, we need a number for you. Guests never see it, and nobody can read it but you.
      </Text>
      <View style={{ gap: Space.md }}>
        <TextField label="Phone" value={phone} onChangeText={setPhone} placeholder="+61 4…" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" onSubmitEditing={save} />
        {!!error && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]} accessibilityRole="alert">{error}</Text>}
        <Button title="Save and continue" size="lg" onPress={save} loading={saving} />
      </View>
    </TabScreen>
  );
}
