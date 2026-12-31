import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useState } from 'react';
import { Text, View } from 'react-native';

// wya's own limit says "Too many ..."; Auth's two 429s (a minute, or its hourly cap) aren't in plain words
const refusal = (error: { message: string; status?: number }) =>
  error.status === 429 && !error.message.startsWith('Too many')
    ? "Can't send a code just yet. Wait a minute and try again, or try in an hour if that doesn't work."
    : friendlyError(error);

/**
 * Change the sign-in email (#96). Same person, new address: the account (events, bills) stays.
 * Supabase sends a code to the new address, and, with "Secure email change" on, to the old one
 * too, so a stolen session alone can't move the account. We ask for the second code only if the
 * first one didn't finish the change.
 */
export default function ChangeEmail({ onDone }: { onDone: () => void }) {
  const { user, refreshProfile } = useAuth();
  const { theme } = useTheme();
  const current = user?.email ?? '';
  const [step, setStep] = useState<'closed' | 'address' | 'new' | 'old'>('closed');
  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const reset = () => { setStep('closed'); setAddress(''); setCode(''); setError(''); };

  const send = async () => {
    const next = address.trim().toLowerCase();
    if (!next.includes('@') || next === current.toLowerCase()) { setError('Enter a different email address'); return; }
    setLoading(true); setError('');
    const { error } = await supabase.auth.updateUser({ email: next });
    setLoading(false);
    if (error) { setError(refusal(error)); return; }
    setAddress(next); setCode(''); setStep('new');
  };

  const verify = async () => {
    if (code.trim().length < 6) { setError('Enter the code from the email'); return; }
    setLoading(true); setError('');
    // Each code is checked against the address it was sent to
    const { error } = await supabase.auth.verifyOtp({ email: step === 'new' ? address : current, token: code.trim(), type: 'email_change' });
    // Only a real refusal (400/403/422) means a wrong code; network and server errors say what they are
    if (error) { setLoading(false); setError([400, 403, 422].includes(error.status ?? 0) ? 'That code is wrong or has expired. Check it, or start again.' : friendlyError(error)); return; }
    const { data } = await supabase.auth.getUser();
    setLoading(false);
    if (data.user?.email?.toLowerCase() === address) { await refreshProfile(); reset(); onDone(); return; }
    // The first code is in; the other address's code finishes it
    setCode(''); setStep('old');
  };

  if (step === 'closed') {
    return (
      <View style={{ gap: Space.sm }}>
        <TextField label="Email" value={current} editable={false} />
        <Button title="Change email" variant="ghost" onPress={() => setStep('address')} />
      </View>
    );
  }
  return (
    <View style={{ gap: Space.md }}>
      {step === 'address' ? (
        <>
          <TextField label="New email" value={address} onChangeText={setAddress} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" onSubmitEditing={send} />
          <Text style={theme.type.caption}>We'll email a code to the new address, and may ask for one sent to {current} too. Your events and bills stay with you.</Text>
          <Button title="Send codes" onPress={send} loading={loading} />
        </>
      ) : (
        <>
          <Text style={theme.type.bodySecondary}>
            {step === 'new' ? `Enter the code we sent to ${address}.` : `Now enter the code we sent to ${current}.`}
          </Text>
          <TextField label="Code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 10))} placeholder="12345678" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" onSubmitEditing={verify} />
          <Button title="Continue" onPress={verify} loading={loading} />
        </>
      )}
      <Button title="Cancel" variant="ghost" onPress={reset} />
      {!!error && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}
