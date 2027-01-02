// send-emails (#100): claims a batch from the email queue, sends each one, and marks it sent or failed.
// A report (#566) goes to SMTP_USER itself, the wya team's inbox.
// Who gets one, pause and stop, the hourly cap and retries are the database's (claim_emails, mark_email).
//
// POST with `x-wya-webhook-secret: <EMAIL_CRON_SECRET>`. The database calls it every 10 minutes
// (20261231000100_email_timer.sql); verify_jwt is off for it in config.toml, so that secret is the only check.
// OFF unless EMAIL_SENDING is "on" and SMTP_USER, SMTP_PASSWORD (a Gmail app password) and APP_URL are set.
//
// A crash after a send and before its mark leaves the row claimed, so the queue hands it out again after
// 10 minutes and that person gets the email twice. Rows claimed but never reached use up one of 5 tries.
//
// Never log an address, name, title or raw error: fixed words and codes only.
import { error, hasWebhookSecret, json } from '../_shared/http.ts';
import { codeOf, type CreateTransport, gmail } from '../_shared/mail.ts';
import { serviceClient } from '../_shared/supabase.ts';

// shortcut: a small batch, one at a time, to stay inside the function's time limit; raise it if the queue backs up
const BATCH = 10;

type Row = {
  outbox_id: string; to_email: string; type: string; event_title: string | null; actor_name: string | null;
  // missing from a database without 20261231000000_email_links.sql
  event_id?: string | null; obligation_id?: string | null; collection_id?: string | null; obligation_kind?: string | null;
  // set on a report for the wya team (type "report", no to_email): 20270103000400_report_emails.sql
  report_id?: string | null; report_kind?: string | null; report_type?: string | null; serious?: boolean | null; about_host?: boolean | null;
  // set when the start moved, as the host sees it ("Sat 20 Feb, 7:00 PM"): 20270104000000_date_change_notes.sql
  moved_to?: string | null; moved_from?: string | null; place_changed?: boolean | null; answer?: string | null;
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
  collect_refund_refused: (what, who) => [`No refund: ${what}`, `${who} said no to refunding your payment for ${what}. Questions? Talk to ${who}.`],
  // goes to either side: someone who owes, or someone with a payment to confirm
  collect_reminder: (what) => [`Money reminder: ${what}`, `There's a payment waiting on you for ${what}.`],
};

const REPORT_TYPES: Record<string, string> = {
  spam: 'Spam', harassment: 'Harassment', nudity: 'Nudity', hate: 'Hate or threats', other: 'Something else',
};

/** To the team. Never the reported words, the note, a picture, a name or an address: those stay in the database. */
function writeReport(row: Row, appUrl: string) {
  const type = REPORT_TYPES[row.report_type ?? ''] ?? 'Unknown';
  return {
    subject: `${row.serious ? 'SERIOUS: ' : ''}wya report: ${type}`,
    text: [
      'A new report. Review it within 24 hours.',
      '',
      `Kind: ${row.report_kind}`,
      `Type: ${type}`,
      `Serious: ${row.serious ? 'yes' : 'no'}`,
      `The host is the one reported: ${row.about_host ? "yes. Don't pass this to the host." : 'no'}`,
      `Report id: ${row.report_id}`,
      `From: ${appUrl}`,
      '',
      'Read it in that project\'s Supabase SQL Editor (more in supabase/CLAUDE.md):',
      `select * from public.reports where id = '${row.report_id}';`,
      '',
    ].join('\n'),
  };
}

/** [subject, lines] for a new date (#581). The subject gives the day, or the time too if the day is the same. */
function moved(row: Row, what: string, who: string): [string, string] {
  const [to, from] = [row.moved_to!, row.moved_from!];
  const day = (at: string) => at.split(',')[0];
  const answer = row.answer === 'yes' ? `You said you're in. If you can't make the new date, tell ${who} in wya.`
    : `${row.answer === 'maybe' ? 'You said maybe.' : "You haven't answered yet."} Can you come on the new date? Tell ${who} in wya.`;
  return [
    `${what} moved to ${day(to) === day(from) ? to : day(to)}`,
    `${who} changed the date of ${what}.\n\nNow: ${to}\nWas: ${from}\n${row.place_changed ? 'The place changed too.\n' : ''}\n${answer}`,
  ];
}

function write(row: Row, appUrl: string) {
  const what = clean(row.event_title, 'your event');
  const who = clean(row.actor_name, 'Someone');
  const [subject, line] = row.type === 'event_updated' && row.moved_to && row.moved_from
    ? moved(row, what, who)
    : (COPY[row.type] ?? ((w) => [`News about ${w}`, `There's something new about ${w}.`]))(what, who);
  const link = appUrl.replace(/\/+$/, '') + linkPath(row);
  return { subject, text: `${line}\n\nOpen wya: ${link}\n\nYou can turn these emails off under You in wya.\n` };
}

export async function handler(req: Request, createTransport: CreateTransport): Promise<Response> {
  if (req.method !== 'POST') return error(405, 'method_not_allowed', 'POST only.');
  // the timer's own secret, so the service key never sits in the database; a missing one refuses everyone
  if (!hasWebhookSecret(req, 'EMAIL_CRON_SECRET')) return error(401, 'unauthorized', 'Server only.');

  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASSWORD');
  const appUrl = Deno.env.get('APP_URL');
  if (Deno.env.get('EMAIL_SENDING') !== 'on' || !user || !pass || !appUrl) {
    return error(503, 'sending_off', 'Email sending is off.');
  }

  // Before claiming, so a bad setup uses up no tries.
  const transport = gmail(createTransport, user, pass);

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
      const team = row.type === 'report';
      await transport.sendMail({
        from: { name: 'wya', address: user }, to: { name: '', address: team ? user : row.to_email },
        ...(team ? writeReport : write)(row, appUrl),
      });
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
