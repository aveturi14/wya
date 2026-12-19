import { AlbumSummary, signPaths, SignedUrls } from '@/lib/album';
import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/**
 * Every album you can see (`get_my_albums`, newest event first) with signed links for
 * their thumbnails, reloaded on focus. Shared by the Photos page and Home's Recent photos.
 * A failed read keeps `error` set so a page can say so instead of "no albums".
 */
export function useMyAlbums() {
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [urls, setUrls] = useState<SignedUrls>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const request = useRef(0);

  const reload = useCallback(async () => {
    const id = ++request.current;
    const { data, error: failed } = await supabase.rpc('get_my_albums');
    if (id !== request.current) return;
    setError(failed ?? null);
    if (!failed) {
      const rows = (data ?? []) as AlbumSummary[];
      setAlbums(rows);
      // The bucket is private: thumbnails come through short-lived links
      try {
        const signed = await signPaths(rows.flatMap((a) => a.thumb_paths));
        if (id === request.current) setUrls(signed);
      } catch { /* retried on the next focus */ }
    }
    if (id === request.current) setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => {
    void reload();
    return () => { request.current++; };
  }, [reload]));

  return { albums, urls, loading, error, reload };
}
