// send-emails (#100): claims a batch from the email queue, sends each one, and marks it sent or failed.
// Who gets one, pause and stop, the hourly cap and retries are the database's (claim_emails, mark_email).
//
// POST with `Authorization: Bearer <service role key>`. Server only: there is no schedule or trigger yet.
// OFF unless EMAIL_SENDING is "on" and SMTP_USER, SMTP_PASSWORD (a Gmail app password) and APP_URL are set.
//
// A crash after a send and before its mark leaves the row claimed, so the queue hands it out again after
// 10 minutes and that person gets the email twice. Rows claimed but never reached use up one of 5 tries.
//
// Never log an address, name, title or raw error: fixed words and codes only.
import { error, json } from '../_shared/http.ts';
import { serviceClient } from '../_shared/supabase.ts';

export type Transport = { sendMail(mail: object): Promise<unknown> };

// shortcut: a small batch, one at a time, to stay inside the function's time limit; raise it if the queue backs up
const BATCH = 10;

type Row = {
  outbox_id: string; to_email: string; type: string; event_title: string | null; actor_name: string | null;
  // missing from a database without 20261231000000_email_links.sql
  event_id?: string | null; obligation_id?: string | null; collection_id?: string | null; obligation_kind?: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The page Activity opens for the same alert (notificationHref in src/lib/notifications.ts, without its "(tabs)"
 * group; unit_sendEmails.mjs compares the two). "" is home. Only a well-formed id goes into the address.
 */
export function linkPath(row: Pick<Row, 'type' | 'event_id' | 'obligation_id' | 'collection_id' | 'obligation_kind'>): string {
  const page = (name: string, id: string | null | undefined) => (id && UUID.test(id) ? `/${name}/${id}` : '');
  // an older database sends no ids; a cancelled event has nothing left to open
  if (row.event_id === undefined || row.type === 'event_cancelled') return '';
  if (row.collection_id && (row.type.startsWith('collect_') || row.obligation_kind === 'collect')) return page('collect', row.collection_id);
  if (row.type === 'payment_claimed') return '/money';
  if ((row.type === 'split_owed' || row.type === 'payment_disputed') && row.obligation_id) return page('pay', row.obligation_id);
  return page('event', row.event_id);
}

/** Titles and names are typed by people: no line breaks or control characters, so they can't add a header. */
const clean = (s: string | null, fallback: string) =>
  (s ?? '').replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim().slice(0, 80) || fallback;

/** [subject, first line] for each type the queue hands out. */
const COPY: Record<string, (what: string, who: string) => [string, string]> = {
  rsvp_reminder: (what) => [`Are you coming to ${what}?`, `You haven't answered for ${what} yet.`],
  event_updated: (what) => [`${what} has changed`, `The time or place of ${what} has changed.`],
  event_cancelled: (what) => [`${what} is cancelled`, `${what} has been cancelled.`],
  split_owed: (what, who) => [`Your share for ${what}`, `${who} is asking you to pay your share for ${what}.`],
  payment_disputed: (what, who) => [`Payment not received: ${what}`, `${who} hasn't received your payment for ${what}.`],
  payment_claimed: (what, who) => [`Payment to confirm: ${what}`, `${who} says they've paid you for ${what}.`],
  collect_paid: (what, who) => [`Payment to confirm: ${what}`, `${who} says they've paid you for ${what}.`],
  // goes to either side: someone who owes, or someone with a payment to confirm
  collect_reminder: (what) => [`Money reminder: ${what}`, `There's a payment waiting on you for ${what}.`],
};

function write(row: Row, appUrl: string) {
  const what = clean(row.event_title, 'your event');
  const who = clean(row.actor_name, 'Someone');
  const [subject, line] = (COPY[row.type] ?? ((w) => [`News about ${w}`, `There's something new about ${w}.`]))(what, who);
  const link = appUrl.replace(/\/+$/, '') + linkPath(row);
  return { subject, text: `${line}\n\nOpen wya: ${link}\n\nYou can turn these emails off under You in wya.\n` };
}

function isServiceRole(req: Request): boolean {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
  const given = req.headers.get('Authorization') ?? '';
  const expected = `Bearer ${key}`;
  if (!key || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

/** Fixed words and numbers from a mail error, never its message (it can quote the address). */
function codeOf(e: unknown): string {
  const { code, responseCode } = (e ?? {}) as { code?: unknown; responseCode?: unknown };
  return [
    'send_failed',
    typeof code === 'string' && /^[A-Z]{1,20}$/.test(code) ? code : '',
    typeof responseCode === 'number' ? responseCode : '',
  ].filter(Boolean).join(' ');
}

export async function handler(req: Request, createTransport: (options: object) => Transport): Promise<Response> {
  if (req.method !== 'POST') return error(405, 'method_not_allowed', 'POST only.');
  if (!isServiceRole(req)) return error(401, 'unauthorized', 'Server only.');

  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASSWORD');
  const appUrl = Deno.env.get('APP_URL');
  if (Deno.env.get('EMAIL_SENDING') !== 'on' || !user || !pass || !appUrl) {
    return error(503, 'sending_off', 'Email sending is off.');
  }

  // Before claiming, so a bad setup uses up no tries. Port 465: hosted functions block 25 and 587.
  const transport = createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });

  const db = serviceClient();
  const { data, error: refused } = await db.rpc('claim_emails', { p_limit: BATCH });
  if (refused) {
    console.error('claim_emails failed', refused.code);
    return error(500, 'failed', "Couldn't read the email queue.");
  }

  let sent = 0;
  let failed = 0;
  for (const row of (data ?? []) as Row[]) {
    let problem: string | undefined;
    try {
      // an address object, so the value is never read as a list of recipients
      await transport.sendMail({ from: { name: 'wya', address: user }, to: { name: '', address: row.to_email }, ...write(row, appUrl) });
      sent++;
    } catch (e) {
      problem = codeOf(e);
      failed++;
      console.error('email not sent', row.outbox_id, problem);
    }
    const mark = () => db.rpc('mark_email', { p_id: row.outbox_id, ...(problem && { p_error: problem }) });
    // one more go: a sent email left unmarked is sent again
    let { error: unmarked } = await mark();
    if (unmarked) ({ error: unmarked } = await mark());
    if (unmarked) console.error('mark_email failed', row.outbox_id, unmarked.code);
  }
  return json({ sent, failed });
}
