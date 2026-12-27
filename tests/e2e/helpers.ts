// Shared steps for the web end-to-end tests. The seed accounts' password comes from scripts/test-e2e.sh.
import { expect, type Page } from '@playwright/test';
// @ts-expect-error @types/node isn't installed; Playwright runs this file in Node
import { execFileSync } from 'node:child_process';

export const PASSWORD = process.env.WYA_TEST_PASSWORD ?? '';
export const SEED_EVENT = '33333333-3333-3333-3333-333333333333';
export const SEED_ADDRESS = '1 Infinite Loop'; // supabase/seed.sql

// Each test signs up its own people, so runs never depend on what an earlier test left behind
export const uniqueEmail = (who: string) => `e2e-${who}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@wya.test`;

// The stack navigator keeps earlier screens in the page, hidden, so only match what's on screen
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).filter({ visible: true });

export { button, field };

/**
 * From an open sign-in page to a filled password step. The code comes first (J11), so the email goes in first; a phone
 * shows the first screen before the email box, a laptop shows the box straight away (#433).
 */
export async function fillPassword(page: Page, email: string, password: string) {
  const first = button(page, 'Continue with email');
  const emailBox = field(page, "What's your email?");
  await expect(first.or(emailBox)).toBeVisible();
  if (await first.isVisible()) await first.click();
  await emailBox.fill(email);
  await button(page, 'Use a password instead').click();
  await field(page, 'Enter your password').fill(password);
}

/** From an open sign-in page: sign in with the password. */
export async function signIn(page: Page, email: string, password = PASSWORD) {
  await fillPassword(page, email, password);
  await button(page, 'Sign in').click();
}

/**
 * From an open sign-in page: a new account. Registering merged into code sign-in (J11), and local Auth has no
 * mail catcher, so the account is made through the API with a password and then signs in on the page.
 */
export async function register(page: Page, name: string, email: string, password = 'e2e-password-1') {
  await api('/auth/v1/signup', { body: { email, password, data: { full_name: name } } });
  await signIn(page, email, password);
}

/**
 * A new person opens the seed invite, makes an account and lands on the event (INV-H1 → AUTH-H6 → INV-H2).
 * Signed in, the invite waits for one tap (J2 #316), so they answer there; Maybe by default, because it
 * keeps the event page's "I'm in" button and the address, which is where these journeys carry on.
 * The sign-in link is "Sign in" on a laptop and "I already have an account" on a phone.
 */
export async function joinSeedEventAsNewGuest(page: Page, name: string, answer: "I'm in" | 'Maybe' | "Can't go" = 'Maybe') {
  await page.goto('/invite/seedinvite');
  await button(page, /^(Sign in|I already have an account)$/).click();
  await register(page, name, uniqueEmail('guest'));
  await button(page, answer).click();
  // Sign-up, then accept_invite, then the event page loading: three round trips, slower than one assertion's default
  await expect(page).toHaveURL(new RegExp(`/event/${SEED_EVENT}`), { timeout: 20_000 });
}

// ---- Setting people and events up through the API (the money tests, #256) ----
// The journey under test is the money; making accounts and events through the screens would only add minutes and noise.
let stack: { url: string; key: string } | undefined;
/** The local stack's API address and anon key, read from the Supabase CLI (scripts/test-e2e.sh started the stack). */
function localStack() {
  if (!stack) {
    const out: string = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const env: Record<string, string> = {};
    for (const line of out.split('\n')) {
      const m = line.match(/^(\w+)="?(.*?)"?$/);
      if (m) env[m[1]] = m[2];
    }
    if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(env.API_URL ?? '') || !env.ANON_KEY) throw new Error('Local stack only: start it with scripts/test-e2e.sh');
    stack = { url: env.API_URL, key: env.ANON_KEY };
  }
  return stack;
}

export type Person = { name: string; email: string; password: string; id: string; token: string };

/** Calls the local API as this person (or signed out); throws on an error so setup failures are loud. */
export async function api<T = unknown>(path: string, opts: { as?: Person | null; body?: unknown; method?: string; prefer?: string } = {}): Promise<T> {
  const { url, key } = localStack();
  const res = await fetch(url + path, {
    method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
    headers: { apikey: key, Authorization: `Bearer ${opts.as?.token ?? key}`, 'Content-Type': 'application/json', ...(opts.prefer ? { Prefer: opts.prefer } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} → ${res.status} ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

export const rpc = <T = unknown>(as: Person | null, fn: string, args: Record<string, unknown> = {}) =>
  api<T>(`/rest/v1/rpc/${fn}`, { as, body: args });

/** A new @wya.test account with a password, signed in on the API (local Auth has email confirmation off). */
export async function newPerson(name: string): Promise<Person> {
  const email = uniqueEmail(name.split(' ')[0].toLowerCase());
  const password = `e2e-${crypto.randomUUID()}`;
  const signup = () => api<{ access_token: string; user: { id: string } }>('/auth/v1/signup', { body: { email, password, data: { full_name: name } } });
  // The local Auth container sometimes times out (504) when a browser is busy beside it: one retry
  const body = await signup().catch(signup);
  return { name, email, password, id: body.user.id, token: body.access_token };
}

/** The host's event a week from now (so check-in rules don't matter); each guest accepts the invite and says I'm in. */
export async function newEvent(host: Person, title: string, going: Person[] = []) {
  const date = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const [{ id }] = await api<{ id: string }[]>('/rest/v1/events?select=id', {
    as: host, prefer: 'return=representation', body: { title, date, venue_name: 'Test venue', address: '7 Test Lane, Sydney', host_id: host.id },
  });
  const code = await rpc<string>(host, 'get_invite_code', { p_event_id: id });
  for (const guest of going) {
    await rpc(guest, 'accept_invite', { p_code: code });
    await api(`/rest/v1/rsvps?event_id=eq.${id}&user_id=eq.${guest.id}`, { as: guest, method: 'PATCH', body: { status: 'yes' } });
  }
  return id;
}

/**
 * Signs this person in on the web app and waits for Home. Under load local Auth can answer 504 and the page
 * stays on /login, so this waits for the session itself and asks again if it never came.
 */
export async function signInAs(page: Page, person: Person) {
  await page.goto('/login');
  await fillPassword(page, person.email, person.password);
  await expect(async () => {
    const [answer] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/auth/v1/token'), { timeout: 30_000 }),
      button(page, 'Sign in').click(),
    ]);
    expect(answer.status()).toBe(200);
  }).toPass({ timeout: 90_000 });
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)));
  await expect(page).toHaveURL(/\/home/, { timeout: 45_000 });
}
