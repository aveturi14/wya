// send-code (#96): emails a sign-in code, after checking the limits.
//
// POST { email, name } with the anon key (signed-out guests call this). take_code_slot counts
// 5 per inbox per hour and 500 a day for everyone; only then do we ask Auth to send the code.
// shortcut: Auth's own /otp endpoint still works if someone calls it directly (one per address
// a minute, plus the hourly email cap in the dashboard); close that only if it gets abused.
import { error, json, preflight } from '../_shared/http.ts';
import { anonClient, serviceClient } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  if (req.method !== 'POST') return error(405, 'method_not_allowed', 'POST only.');

  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 100) : '';
  if (!email || email.length > 254) return error(400, 'bad_email', "That email address doesn't look right.");

  const { error: refused, status } = await serviceClient().rpc('take_code_slot', { p_email: email });
  if (refused) {
    if (refused.hint === 'rate_limited') return error(429, 'rate_limited', 'Too many codes asked for. Try again in an hour.');
    if (refused.hint === 'bad_email') return error(400, 'bad_email', refused.message);
    // Codes only, here and below: an error's words can quote the address (#102)
    console.error('take_code_slot failed', status, refused.code, refused.hint);
    return error(500, 'failed', 'Something went wrong. Try again in a moment.');
  }

  const { error: failed } = await anonClient().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, data: { full_name: name } },
  });
  if (failed) {
    // Auth's once-a-minute rule and its hourly email cap share one error code, so the words fit both
    if (failed.status === 429) {
      return error(429, 'wait_a_minute', "Can't send a code just yet. Wait a minute and try again, or try in an hour if that doesn't work.");
    }
    console.error('signInWithOtp failed', failed.status, failed.code, failed.name);
    return error(502, 'failed', "Couldn't send the code. Try again in a moment.");
  }
  return json({ sent: true });
});
