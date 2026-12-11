import AuthShell from '@/components/AuthShell';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { usePageTitle } from '@/hooks/usePageTitle';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

const RESEND_SECONDS = 60;

export default function RegisterScreen() {
  const router = useRouter();
  usePageTitle('Create account');
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const handleRegister = async () => {
    if (!fullName || !email || !password) { setError('Fill in your name, email and a password'); return; }
    if (password.length < 8) { setError('Your password needs at least 8 characters'); return; }
    setLoading(true); setError('');
    // The database creates the profile (name, phone) from this metadata in the same step as the account
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName, phone } } });
    setLoading(false);
    if (error) { setError(friendlyError(error)); return; }
    // No session means email confirmation is on; the root layout navigates once a session exists
    if (!data.session) { setCode(''); setStep('code'); setWait(RESEND_SECONDS); }
  };

  // Our confirmation email carries a code and no link, so the code is typed here. A session appearing navigates on.
  const handleConfirm = async () => {
    const address = email.trim().toLowerCase();
    if (code.trim().length < 6) { setError('Enter the code from the email'); return; }
    setLoading(true); setError('');
    let { error } = await supabase.auth.verifyOtp({ email: address, token: code.trim(), type: 'signup' });
    // shortcut: Auth versions differ on which type a signup code uses; try the other one before failing
    if (error && [400, 403, 422].includes(error.status ?? 0)) ({ error } = await supabase.auth.verifyOtp({ email: address, token: code.trim(), type: 'email' }));
    setLoading(false);
    // Only a real refusal (400/403/422) means a wrong code; network and server errors say what they are
    if (error) setError([400, 403, 422].includes(error.status ?? 0) ? 'That code is wrong or has expired. Check it, or ask for a new one.' : friendlyError(error));
  };

  const resend = async () => {
    setLoading(true); setError('');
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase() });
    setLoading(false);
    if (error) { setError(friendlyError(error)); return; }
    setWait(RESEND_SECONDS);
  };

  return (
    <AuthShell
      heading={step === 'code' ? 'Check your' : 'Make your'}
      accent={step === 'code' ? 'email' : 'account'}
      subheading={step === 'code' ? `We sent a code to ${email.trim()}. It can take a minute.` : returnTo ? "Takes a minute. Then you're straight back to your invite." : 'Takes a minute. Then you can RSVP, chat and host your own events.'}
      error={error}
      footer={
        <Button
          title="Already have an account? Sign in"
          variant="ghost"
          onPress={() => router.push({ pathname: '/(auth)/login', params: returnTo ? { returnTo } : {} })}
        />
      }
    >
      {step === 'code' ? (
        <>
          <TextField label="Code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 10))} placeholder="12345678" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" onSubmitEditing={handleConfirm} />
          <Button title="Continue" size="lg" onPress={handleConfirm} loading={loading} />
          <Button title={wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'} variant="ghost" disabled={wait > 0 || loading} onPress={resend} />
          <Button title="Use a different email" variant="ghost" onPress={() => { setStep('details'); setError(''); }} />
        </>
      ) : (
        <>
          <TextField label="Your name" value={fullName} onChangeText={setFullName} placeholder="Alex Rivera" autoCapitalize="words" autoComplete="name" textContentType="name" />
          <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
          <TextField label="Password" value={password} onChangeText={setPassword} placeholder="Make one up" secure hint="At least 8 characters" autoComplete="new-password" textContentType="newPassword" />
          <TextField label="Phone" optional value={phone} onChangeText={setPhone} placeholder="+61 4…" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" onSubmitEditing={handleRegister} />
          <Button title="Create account" size="lg" onPress={handleRegister} loading={loading} />
        </>
      )}
    </AuthShell>
  );
}
