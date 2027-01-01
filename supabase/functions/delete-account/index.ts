// delete-account (#55): delete_my_account, then remove the person's files on the server.
//
// POST as the signed-in person. The database decides whether they may be deleted. The service
// key only reads the caller's own rows and removes files, and only paths inside the caller's own
// folder: rows are user-written, so a path in one is never trusted on its own.
import { error, json, preflight } from '../_shared/http.ts';
import { callerClient, callerId, serviceClient } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const me = callerClient(req);
  const uid = me && (await callerId(me));
  if (!me || !uid) return error(401, 'unauthorized', 'Sign in first.');

  // Collected first: the rows that point to the files are about to go. Photos and chat are read with
  // the service key, because someone removed from them can't see even their own rows (#562).
  const service = serviceClient();
  const [photos, chats, receipts, avatars] = await Promise.all([
    service.from('photos').select('path, thumb_path').eq('user_id', uid),
    service.from('chat_messages').select('image_path').eq('user_id', uid).not('image_path', 'is', null),
    me.from('receipts').select('image_path').eq('payer_id', uid).not('image_path', 'is', null),
    me.storage.from('avatars').list(uid),
  ]);
  const failed = photos.error ?? chats.error ?? receipts.error ?? avatars.error;
  if (failed) return error(500, 'read_failed', 'Something went wrong. Try again.');

  const { error: refused } = await me.rpc('delete_my_account');
  if (refused) return json({ error: refused.hint ?? 'refused', message: refused.message }, 400);

  const files: [string, string[]][] = [
    ['album', (photos.data ?? []).flatMap((p) => [p.path, p.thumb_path])],
    ['event-images', (chats.data ?? []).map((m) => m.image_path)],
    ['receipts', (receipts.data ?? []).map((r) => r.image_path)],
    ['avatars', (avatars.data ?? []).map((f) => `${uid}/${f.name}`)],
  ];
  for (const [bucket, paths] of files) {
    const own = paths.filter((p) => p?.split('/').includes(uid));
    if (!own.length) continue;
    const { error: left } = await service.storage.from(bucket).remove(own);
    // shortcut: no retry queue, add one if these ever show up in the logs
    // Whose files and where, enough to find them by hand; no file names or error text in logs (#102)
    if (left) console.error('files left behind', bucket, uid, own.length, (left as { status?: number }).status);
  }
  return json({ deleted: true });
});
