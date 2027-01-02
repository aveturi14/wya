import { LAST_EMAIL_KEY } from '@/components/auth/useEmailCode';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { PROFILE_COLUMNS } from '@/lib/types';
import { onBlocked, supabase } from '@/lib/supabase';
import { Profile } from '@/lib/types';
import { Session, User } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useState } from 'react';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  /** The wya team blocked this account; cleared by signing out */
  blocked: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  blocked: false,
  signOut: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);

  // The profile is created by a database trigger in the same step as the account, so it exists by now
  const fetchProfile = async (userId: string) => {
    const [{ data: row }, { data: phone }] = await Promise.all([
      supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle(),
      supabase.rpc('get_my_phone'),
    ]);
    const data = row && { ...row, phone };
    setProfile(data);
  };

  useEffect(() => onBlocked(() => setBlocked(true)), []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) fetchProfile(session.user.id);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      setSession(session);
      if (session?.user) fetchProfile(session.user.id);
      else setProfile(null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    // After, not before: Auth answers the sign-out itself with user_banned
    setBlocked(false);
    // Browsers get shared, so the next person shouldn't see this address on Sign in; a phone is one person's and keeps it
    if (Platform.OS === 'web') await AsyncStorage.removeItem(LAST_EMAIL_KEY).catch(() => {});
  };

  const refreshProfile = async () => {
    if (session?.user) await fetchProfile(session.user.id);
  };

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, profile, loading, blocked, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
