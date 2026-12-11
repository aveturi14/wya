import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

const RESEND_SECONDS = 60;

/**
 * Passwordless sign-in for guests (#96): name + email, then the code we send (Supabase sends 8 digits; the box takes 6 to 10).
 * It's a normal account (new, or the existing one for that email), so every access rule
 * still applies. A session appearing is the signal for the caller; nothing is returned.
 */
export default function EmailCodeSignIn({ cta = 'Email me a code' }: { cta?: string }) {
  const { theme } = useTheme();
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const send = async () => {
    const address = email.trim().toLowerCase();
    if (!name.trim() || !address.includes('@')) { setError('Fill in your name and email'); return; }
    setLoading(true); setError('');
    // send-code checks the limits, then asks Auth for the code. The name only matters for a new
    // account: the database makes the profile from it.
    const { error } = await supabase.functions.invoke('send-code', { body: { email: address, name: name.trim() } });
    if (error) {
      // FunctionsHttpError carries the response, with a message written for people
      const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
      setLoading(false);
      setError(body?.message ?? friendlyError(error));
      return;
    }
    setLoading(false);
    setEmail(address); setCode(''); setStep('code'); setWait(RESEND_SECONDS);
  };

  const verify = async () => {
    if (code.trim().length < 6) { setError('Enter the code from the email'); return; }
    setLoading(true); setError('');
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    setLoading(false);
    // Only a real refusal (400/403/422) means a wrong code; network and server errors say what they are
    if (error) setError([400, 403, 422].includes(error.status ?? 0) ? 'That code is wrong or has expired. Check it, or ask for a new one.' : friendlyError(error));
  };

  return (
    <View style={{ gap: Space.md }}>
      {step === 'details' ? (
        <>
          <TextField label="Your name" value={name} onChangeText={setName} placeholder="Alex Rivera" autoCapitalize="words" autoComplete="name" textContentType="name" />
          <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" onSubmitEditing={send} />
          <Button title={cta} size="lg" onPress={send} loading={loading} />
        </>
      ) : (
        <>
          <Text style={theme.type.bodySecondary}>We sent a code to {email}. It can take a minute.</Text>
          <TextField label="Code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 10))} placeholder="12345678" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" onSubmitEditing={verify} />
          <Button title="Continue" size="lg" onPress={verify} loading={loading} />
          <Button title={wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'} variant="ghost" disabled={wait > 0 || loading} onPress={send} />
          <Button title="Use a different email" variant="ghost" onPress={() => { setStep('details'); setError(''); }} />
        </>
      )}
      {!!error && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}
