// auth-email (#541): Supabase Auth's Send Email hook. While the hook is on, Auth sends no email itself:
// it calls this, which checks wya's limits (allow_auth_email) and sends through the wya Gmail.
// Off until the owner switches the hook on (supabase/CLAUDE.md). verify_jwt is off in config.toml, so the
// Standard Webhooks signature is the only check.
//
// Auth gives the hook 5 seconds and undoes the code if it runs out. So we wait for Gmail only until
// ANSWER_BY_MS, then answer and let the send finish on its own: a slow send must not kill a good code.
//
// Never log an address, code, token, link or raw error: fixed words and codes only (#102).
import { error, json } from '../_shared/http.ts';
import { codeOf, type CreateTransport, gmail } from '../_shared/mail.ts';
import { serviceClient } from '../_shared/supabase.ts';

const ANSWER_BY_MS = 3000;

type Payload = {
  user: { id?: string; email?: string; new_email?: string };
  email_data: {
    token?: string; token_new?: string; token_hash?: string;
    redirect_to?: string; old_email?: string; email_action_type?: string;
  };
};
/** The count an address is checked against (allow_auth_email). */
type Kind = 'signin' | 'reset' | 'password' | 'change-old' | 'change-new' | 'notice';
type Mail = { to: string; kind: Kind; subject: string; text: string };

const ignore = "Didn't ask for this? You can ignore this email.";
const codeMail = (to: string, kind: Kind, subject: string, code: string, then: string, otherwise = ignore): Mail =>
  ({ to, kind, subject, text: `Your code is ${code}\n\n${then} It works once and expires soon.\n\n${otherwise}\n` });

/** Notices Auth sends after a real change on an account. Nothing may refuse one: that would undo the
 *  change. Over their own limit they're skipped; if the limit can't be checked they're sent. */
const NOTICES = ['password_changed_notification', 'email_changed_notification'];
/** Notices about things wya doesn't have (other sign-in providers, phones, authenticator apps). */
const UNUSED = ['identity_linked_notification', 'identity_unlinked_notification', 'phone_changed_notification',
  'mfa_factor_enrolled_notification', 'mfa_factor_unenrolled_notification'];

/** The emails for one hook call, or null for a type we don't send (invites included: wya has none). */
function compose({ user, email_data: d }: Payload): Mail[] | null {
  const email = user.email ?? '';
  const token = d.token ?? '';
  switch (d.email_action_type) {
    case 'signup':
    case 'magiclink':
      return [codeMail(email, 'signin', 'Your wya sign-in code', token, 'Type it into wya to sign in.')];
    case 'reauthentication':
      return [codeMail(email, 'password', 'Your wya code', token, 'Type it into wya to set your password.')];
    case 'recovery': {
      const link = `${Deno.env.get('SUPABASE_URL')}/auth/v1/verify?` +
        new URLSearchParams({ token: d.token_hash ?? '', type: 'recovery', redirect_to: d.redirect_to ?? '' });
      return [{ to: email, kind: 'reset', subject: 'Reset your wya password', text: `Open this link to pick a new password:\n${link}\n\nIt works once. ${ignore}\n` }];
    }
    case 'email_change': {
      const next = user.new_email ?? '';
      const toNew = (code: string) => codeMail(next, 'change-new', 'Confirm your new wya email', code, 'Type it into wya to use this address.');
      // With "Secure email change" on, Auth sends both codes: `token` is for the current address
      if (!d.token_new) return [toNew(token)];
      return [
        codeMail(email, 'change-old', 'Changing your wya email', token, 'Type it into wya to move your account to a new address.',
          "Didn't ask for this? Don't share the code, and change your password."),
        toNew(d.token_new),
      ];
    }
    case 'password_changed_notification':
      return [{ to: email, kind: 'notice', subject: 'Your wya password was changed', text: "The password on your wya account was changed.\n\nWasn't you? Reset it from the sign-in screen.\n" }];
    case 'email_changed_notification':
      return [{ to: d.old_email ?? '', kind: 'notice', subject: 'Your wya email was changed', text: "The email address on your wya account was changed.\n\nWasn't you? Reply to this email.\n" }];
    default:
      return null;
  }
}

/** Domains reserved for tests and examples can't receive mail, so it would only bounce (#570).
 *  The same rule as private.reserved_email, which the reminders use. */
const reserved = (email: string) => /([.@](test|example|invalid|localhost)|[.@]example\.(com|org|net))$/i.test(email);

const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** Standard Webhooks, as Auth signs its hooks: HMAC-SHA256 of "id.timestamp.body", no older than 5 minutes. */
async function signed(req: Request, body: string): Promise<boolean> {
  const secret = Deno.env.get('SEND_EMAIL_HOOK_SECRET')?.replace(/^v1,whsec_/, '');
  const id = req.headers.get('webhook-id');
  const at = req.headers.get('webhook-timestamp');
  const given = req.headers.get('webhook-signature');
  if (!secret || !id || !at || !given || !(Math.abs(Date.now() / 1000 - Number(at)) <= 300)) return false;
  try {
    const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const data = new TextEncoder().encode(`${id}.${at}.${body}`);
    for (const [, signature] of given.matchAll(/v1,([A-Za-z0-9+/=]+)/g)) {
      if (await crypto.subtle.verify('HMAC', key, bytes(signature), data)) return true;
    }
  } catch {
    // a secret or signature that isn't base64
  }
  return false;
}

// Auth reads a refusal from the body of a 200; other statuses all become a 500 for the person
const refuse = (status: number, message: string) => json({ error: { http_code: status, message } });
const sent = () => json({});

export async function handler(
  req: Request,
  createTransport: CreateTransport,
  keepAlive: (work: Promise<unknown>) => void,
  answerBy = ANSWER_BY_MS,
): Promise<Response> {
  const started = Date.now();
  if (req.method !== 'POST') return error(405, 'method_not_allowed', 'POST only.');
  const body = await req.text();
  if (!(await signed(req, body))) return error(401, 'unauthorized', 'Server only.');

  let payload: Payload;
  let mails: Mail[] | null;
  try {
    payload = JSON.parse(body);
    mails = compose(payload);
  } catch {
    return refuse(400, 'Something went wrong. Try again in a moment.');
  }
  const type = String(payload.email_data.email_action_type);
  if (UNUSED.includes(type)) {
    console.warn('notice not sent', type);
    return sent();
  }
  if (!mails) {
    console.error('email type refused', /^[a-z_]{1,50}$/.test(type) ? type : 'unreadable');
    return refuse(400, "wya doesn't send that email.");
  }

  const notice = NOTICES.includes(type);
  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASSWORD');
  // before the limits, so a bad setup uses up nothing
  if (!user || !pass) {
    console.error('auth-email has no mail settings');
    return notice ? sent() : refuse(500, "Couldn't send the email. Try again in a moment.");
  }

  const { error: refused } = await serviceClient().rpc('allow_auth_email', {
    p_emails: mails.map((m) => m.to),
    p_kinds: mails.map((m) => m.kind),
    p_account: payload.user.id ?? null,
  });
  if (refused) {
    const { hint, code } = refused;
    if (hint === 'rate_limited' || hint === 'no_slot') console.warn('email refused', type, hint);
    // PGRST202: the migration isn't applied yet
    else if (code === 'PGRST202') console.warn('email limits not installed');
    else console.error('allow_auth_email failed', code);

    if (notice) {
      if (hint === 'rate_limited') return sent();
    } else if (hint === 'rate_limited') {
      return refuse(429, 'Too many codes asked for. Try again in an hour.');
    } else if (hint === 'no_slot') {
      // a sign-in code is only sent for a request send-code counted
      return refuse(429, 'Ask for a new code from the wya sign-in screen.');
    } else if (code !== 'PGRST202') {
      // without the migration we send: being able to sign in matters more than the limit
      return refuse(500, 'Something went wrong. Try again in a moment.');
    }
  }

  const transport = gmail(createTransport, user, pass);
  // skipped only here, after the limits, so a test address gets the same answers as a real one
  const sending = Promise.all(mails.filter((m) => !reserved(m.to)).map(({ to, ...mail }) =>
    // an address object, so the value is never read as a list of recipients
    transport.sendMail({ from: { name: 'wya', address: user }, to: { name: '', address: to }, ...mail })
      .then(() => true, (e) => (console.error('auth email not sent', type, codeOf(e)), false))));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const results = await Promise.race([
    sending,
    new Promise<null>((done) => (timer = setTimeout(done, Math.max(0, answerBy - (Date.now() - started)), null))),
  ]);
  clearTimeout(timer);
  if (!results) keepAlive(sending);
  else if (!notice && results.includes(false)) return refuse(500, "Couldn't send the email. Try again in a moment.");
  return sent();
}
