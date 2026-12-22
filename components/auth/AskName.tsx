import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import TextField from '@/components/ui/TextField';
import { Fonts } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { usePathname } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

/**
 * Accounts made from Sign in have no name, so they'd be a blank line in guest lists and chat (#361).
 * One required sheet, over whatever page they land on, until a name is saved.
 */
export default function AskName() {
  // One sheet per account, so a shared browser never shows the last person's name
  return <NameSheet key={useAuth().session?.user.id} />;
}

function NameSheet() {
  const { theme } = useTheme();
  const { session, profile, refreshProfile } = useAuth();
  const pathname = usePathname();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Only once this account's own profile has loaded: a failed or still-running read says nothing about the name.
  // The password reset page is left to finish first.
  const visible = !!session && profile?.id === session.user.id && !profile.full_name?.trim() && pathname !== '/reset-password';

  const save = async () => {
    const full_name = name.trim();
    if (!full_name || saving) return;
    setSaving(true); setError('');
    const { error } = await supabase.from('profiles').update({ full_name }).eq('id', session!.user.id);
    if (error) setError(friendlyError(error));
    else await refreshProfile();
    setSaving(false);
  };

  return (
    <Sheet
      visible={visible}
      centeredOnWide
      title={<Text style={theme.type.heading} accessibilityRole="header">What&apos;s your <Text style={{ fontFamily: Fonts.serif, fontSize: 24 }}>name?</Text></Text>}
    >
      <Text style={theme.type.bodySecondary}>Friends see it on guest lists and in chat.</Text>
      <TextField label="Your name" value={name} onChangeText={setName} autoFocus autoCapitalize="words" autoComplete="name" textContentType="name" maxLength={60} returnKeyType="done" onSubmitEditing={save} />
      {!!error && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]} accessibilityRole="alert">{error}</Text>}
      <Button title="Save name" size="lg" onPress={save} loading={saving} disabled={!name.trim()} />
    </Sheet>
  );
}
