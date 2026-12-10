import AuthShell from '@/components/AuthShell';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { usePageTitle } from '@/hooks/usePageTitle';
import { supabase } from '@/lib/supabase';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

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
  const [confirmEmailSent, setConfirmEmailSent] = useState(false);
  const [code, setCode] = useState('');

  const handleRegister = async () => {
    if (!fullName || !email || !password) { setError('Fill in your name, email and a password'); return; }
    if (password.length < 8) { setError('Your password needs at least 8 characters'); return; }
    setLoading(true); setError('');
    // The database creates the profile (name, phone) from this metadata in the same step as the account
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName, phone } } });
    setLoading(false);
    if (error) { setError(error.message); return; }
    // No session means email confirmation is on; the root layout navigates once a session exists
    if (!data.session) setConfirmEmailSent(true);
  };

  // Our confirmation email carries a code and no link, so the code is typed here. A session appearing navigates on.
  const handleConfirm = async () => {
    const address = email.trim().toLowerCase();
    if (code.trim().length < 6) { setError('Enter the code from the email'); return; }
    setLoading(true); setError('');
    let { error } = await supabase.auth.verifyOtp({ email: address, token: code.trim(), type: 'signup' });
    // shortcut: Auth versions differ on which type a signup code uses; try the other one before failing
    if (error) ({ error } = await supabase.auth.verifyOtp({ email: address, token: code.trim(), type: 'email' }));
    setLoading(false);
    if (error) setError('That code is wrong or has expired. Check it, or tap Create account again for a new one.');
  };

  return (
    <AuthShell
      heading="Make your"
      accent="account"
      subheading={returnTo ? "Takes a minute. Then you're straight back to your invite." : 'Takes a minute. Then you can RSVP, chat and host your own events.'}
      error={error}
      notice={confirmEmailSent ? `We sent a code to ${email.trim()}. Enter it below to finish.` : undefined}
      footer={
        <Button
          title="Already have an account? Sign in"
          variant="ghost"
          onPress={() => router.push({ pathname: '/(auth)/login', params: returnTo ? { returnTo } : {} })}
        />
      }
    >
      {confirmEmailSent && (
        <>
          <TextField label="Code from the email" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 10))} placeholder="12345678" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" onSubmitEditing={handleConfirm} />
          <Button title="Confirm and continue" size="lg" onPress={handleConfirm} loading={loading} />
        </>
      )}
      <TextField label="Your name" value={fullName} onChangeText={setFullName} placeholder="Alex Rivera" autoCapitalize="words" autoComplete="name" textContentType="name" />
      <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      <TextField label="Password" value={password} onChangeText={setPassword} placeholder="Make one up" secure hint="At least 8 characters" autoComplete="new-password" textContentType="newPassword" />
      <TextField label="Phone" optional value={phone} onChangeText={setPhone} placeholder="+61 4…" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" onSubmitEditing={handleRegister} />
      <Button title="Create account" size="lg" onPress={handleRegister} loading={loading} />
    </AuthShell>
  );
}
