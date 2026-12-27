import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export const RESEND_SECONDS = 60;
// The last address a code went to, kept on this device only, so sign-in can fill it in (J11)
export const LAST_EMAIL_KEY = 'wya.lastEmail';

/**
 * The one email-code sign-in (#96), shared by the login screen and EmailCodeSignIn (the sheet on the
 * invite and the money link): name (not on login) and email, send-code (which checks the limits),
 * then verifyOtp. A session appearing is the signal for the caller; nothing is returned.
 * It's a normal account (new, or the existing one for that email), so every access rule still applies.
 */
export function useEmailCode({ minLength, maxLength, shortMessage, onWrongCode, needName = true }: {
  minLength: number; // fewer digits than this is refused before any request
  maxLength: number;
  shortMessage: string;
  onWrongCode?: () => void; // M18: the caller shakes and buzzes
  needName?: boolean; // sign-in asks for the email only
}) {
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCodeState] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const setCode = (v: string) => setCodeState(v.replace(/\D/g, '').slice(0, maxLength));

  /** Asks for a code; false when it was refused (the reason is in `error`). */
  const send = async () => {
    const address = email.trim().toLowerCase();
    if (needName && !name.trim()) { setError('Fill in your name and email'); return false; }
    if (!address.includes('@')) { setError(needName ? 'Fill in your name and email' : 'Enter your email'); return false; }
    setLoading(true); setError('');
    // The name only matters for a new account: the database makes the profile from it.
    const { error } = await supabase.functions.invoke('send-code', { body: { email: address, name: name.trim() } });
    if (error) {
      // FunctionsHttpError carries the response, with a message written for people
      const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
      setLoading(false);
      setError(body?.message ?? friendlyError(error));
      return false;
    }
    setLoading(false);
    AsyncStorage.setItem(LAST_EMAIL_KEY, address).catch(() => {});
    // A new code makes the old digits useless
    setEmail(address); setCodeState(''); setStep('code'); setWait(RESEND_SECONDS);
    return true;
  };

  const verify = async (token = code) => {
    token = token.trim();
    if (token.length < minLength) { setError(shortMessage); return; }
    setLoading(true); setError('');
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
    setLoading(false);
    if (!error) return;
    // Only a real refusal (400/403/422) means a wrong code; network and server errors say what they are
    if ([400, 403, 422].includes(error.status ?? 0)) {
      setError('That code is wrong or has expired. Check it, or ask for a new one.');
      onWrongCode?.();
    } else {
      setError(friendlyError(error));
    }
  };

  const backToDetails = () => { setStep('details'); setError(''); setCodeState(''); };

  return { step, name, setName, email, setEmail, code, setCode, setCodeState, loading, error, setError, wait, send, verify, backToDetails };
}
