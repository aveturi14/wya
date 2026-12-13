import { useAuth } from '@/hooks/useAuth';
import { Obligation } from '@/lib/pledges';
import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/** Every debt you're part of: as a guest (you owe) or as a host (owed to you). */
export function useObligations() {
  const { user } = useAuth();
  const [obligations, setObligations] = useState<Obligation[]>([]);
  // False until the first load finishes, so pages can tell "nothing owed" from "not loaded yet"
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const reload = useCallback(async () => {
    if (!user) return;
    const { data, error: loadError } = await supabase.rpc('get_my_obligations');
    if (loadError) { setError(loadError); setLoaded(true); return; }
    setObligations((data ?? []) as Obligation[]);
    setError(null);
    setLoaded(true);
  }, [user]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  return { obligations, loaded, error, reload };
}
