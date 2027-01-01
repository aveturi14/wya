import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { useCallback, useEffect, useState } from 'react';

export type HiddenPerson = { user_id: string; full_name: string | null; avatar_url: string | null };
export type Place = 'chat' | 'photos';
export type ReportKind = 'message' | 'photo' | 'person';
export type ReportType = 'spam' | 'harassment' | 'nudity' | 'hate' | 'other';
export type Safety = ReturnType<typeof useSafety>;

// The chat, album and guest list each hold their own copy, so a change in one re-reads them all
const listeners = new Set<() => void>();

/**
 * Report, hide and remove (#565): who you've hidden, what you've reported at this event and
 * who the host has turned chat or photos off for (the host sees everyone, you only yourself).
 * Without an event it is just your hidden list. Read again when `version` changes.
 */
export function useSafety(eventId?: string, { isHost = false, hostId, hostName = 'The host', version = '' }: {
  isHost?: boolean;
  hostId?: string;
  hostName?: string;
  version?: string | number;
} = {}) {
  const userId = useAuth().user?.id;
  const [people, setPeople] = useState<HiddenPerson[]>([]);
  const [reports, setReports] = useState<Set<string>>(new Set());
  const [blocks, setBlocks] = useState<{ user_id: string; place: Place }[]>([]);
  // Nothing hidden may flash up: other people's content waits until both lists have loaded once
  const [loaded, setLoaded] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);

  const load = useCallback(async () => {
    if (!userId) return;
    // A failed read keeps what we had. Blocks don't gate anything: the database enforces those itself
    const [hidden, mine, off] = await Promise.all([
      supabase.rpc('get_hidden_people'),
      eventId ? supabase.rpc('get_my_reports', { p_event: eventId }) : null,
      eventId ? supabase.rpc('get_event_blocks', { p_event: eventId }) : null,
    ]);
    if (Array.isArray(hidden?.data)) setPeople(hidden.data);
    if (Array.isArray(mine?.data)) setReports(new Set(mine.data.map((r) => `${r.kind}:${r.target_id}`)));
    if (Array.isArray(off?.data)) setBlocks(off.data as { user_id: string; place: Place }[]);
    const failed = hidden?.error ?? mine?.error;
    if (failed) setFailure(failed);
    else setLoaded(true);
  }, [userId, eventId]);

  useEffect(() => { load(); }, [load, version]);
  useEffect(() => {
    const again = () => { setRevision((n) => n + 1); load(); };
    listeners.add(again);
    return () => { listeners.delete(again); };
  }, [load]);

  /** Runs a change; returns its error, or null once every copy has been told to re-read. */
  const change = async (run: PromiseLike<{ error: { message: string; hint?: string } | null }>) => {
    const { error } = await run;
    if (!error) listeners.forEach((fn) => fn());
    return error;
  };

  const blockedFrom = (who: string): Place[] => blocks.filter((b) => b.user_id === who).map((b) => b.place);
  const mine = userId && !isHost ? blockedFrom(userId) : [];

  return {
    eventId, userId, isHost, hostId, hostName, people, loaded, revision, blockedFrom,
    // Only a first load that failed: after one good load the last lists still cover
    error: loaded ? null : failure,
    off: { chat: mine.includes('chat'), photos: mine.includes('photos') },
    isHidden: (who: string | null | undefined) => people.some((p) => p.user_id === who),
    reported: (kind: ReportKind, id: string) => reports.has(`${kind}:${id}`),
    reload: load,
    report: (kind: ReportKind, id: string, type: ReportType, note: string) =>
      change(supabase.rpc('report_item', { p_kind: kind, p_target: id, p_event: eventId!, p_type: type, p_note: note.trim() || undefined })),
    hide: (who: string) => change(supabase.rpc('hide_person', { p_user: who })),
    unhide: (who: string) => change(supabase.rpc('unhide_person', { p_user: who })),
    setBlock: (who: string, place: Place, blocked: boolean) =>
      change(supabase.rpc('set_event_block', { p_event: eventId!, p_user: who, p_place: place, p_blocked: blocked })),
  };
}
