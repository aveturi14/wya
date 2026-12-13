import { useAuth } from '@/hooks/useAuth';
import { Obligation } from '@/lib/pledges';
import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/** Every debt you're part of: as a guest (you owe) or as a host (owed to you). */
export function useObligations() {
  const { user } = useAuth();
  const userId = user?.id;
  const [result, setResult] = useState<{ userId: string; obligations: Obligation[]; error: unknown }>();
  const request = useRef(0);

  const reload = useCallback(async () => {
    if (!userId) return;
    const id = ++request.current;
    const { data, error } = await supabase.rpc('get_my_obligations');
    if (id !== request.current) return;
    setResult((previous) => ({
      userId,
      obligations: error && previous?.userId === userId ? previous.obligations : (data ?? []) as Obligation[],
      error,
    }));
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void reload();
    return () => { request.current++; };
  }, [reload]));

  const current = result?.userId === userId ? result : undefined;
  return { obligations: current?.obligations ?? [], loaded: !!current, error: current?.error ?? null, reload };
}
