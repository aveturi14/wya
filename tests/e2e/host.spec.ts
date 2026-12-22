// The host's side: sign in, sign out and back in.
// AUTH-H3, ACC-H7, and the host's tools: letting a request in, Manage. INV-H4, INV-H11. Sign-out uses the seed host (supabase/seed.sql), so the test password must be set.
import { expect, test, type Page } from '@playwright/test';
import { api, button, newEvent, newPerson, PASSWORD, rpc, signIn, signInAs } from './helpers';

const HOST = 'host@wya.test';

async function signInAsHost(page: Page) {
  await page.goto('/login');
  await signIn(page, HOST);
  await expect(page).toHaveURL(/\/home/);
}

test.beforeAll(() => { if (!PASSWORD) throw new Error('Set WYA_TEST_PASSWORD (scripts/test-e2e.sh does)'); });

// Creating an event (CRT-H1) is in create.spec.ts: two steps, then It's live (J6)

test('signing out asks first, then signing back in returns home', async ({ page }) => {
  await signInAsHost(page);
  await page.goto('/account');
  const signOut = page.getByRole('button', { name: 'Sign out' }).filter({ visible: true }); // the name starts with an icon glyph
  await signOut.click();
  // confirmAction's dialog repeats the label on its confirm button, drawn over the page
  await expect(page.getByText('Are you sure you want to sign out?')).toBeVisible();
  await signOut.last().click();
  await expect(page).toHaveURL(/\/(welcome|login)?(\?|$)/);

  // Signed out for real: the app no longer lets you in
  await page.goto('/home');
  await expect(page).not.toHaveURL(/\/home/);

  await signInAsHost(page);
});

test('the host lets in someone who asked to join', async ({ page }) => {
  const [hana, rita] = [await newPerson('Hana Host'), await newPerson('Rita Asks')];
  const eventId = await newEvent(hana, 'E2E approval dinner');
  await rpc(hana, 'set_invite_limits', { p_event_id: eventId, p_expires_at: null, p_max_uses: null, p_requires_approval: true });
  await rpc(rita, 'accept_invite', { p_code: await rpc<string>(hana, 'get_invite_code', { p_event_id: eventId }) });

  await signInAs(page, hana);
  await page.goto(`/event/${eventId}`);
  await expect(page.getByText('asked to join').filter({ visible: true })).toBeVisible();
  const approved = page.waitForResponse((r) => r.url().includes('/rpc/approve_join'));
  await button(page, 'Let in Rita Asks').click();
  expect((await approved).ok()).toBe(true);
  await expect(page.getByText('asked to join').filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /0 in, 0 maybe, 1 waiting/ }).filter({ visible: true })).toBeVisible();
  const rows = await api<{ status: string }[]>(`/rest/v1/rsvps?event_id=eq.${eventId}&user_id=eq.${rita.id}&select=status`, { as: hana });
  expect(rows[0].status).toBe('invited');
});

test('Manage changes the guest limit', async ({ page }) => {
  const hana = await newPerson('Hana Host');
  const eventId = await newEvent(hana, 'E2E limit dinner');
  await signInAs(page, hana);
  await page.goto(`/event/${eventId}`);
  await button(page, 'Manage').click();
  await expect(page).toHaveURL(new RegExp(`/event/manage/${eventId}`));
  await button(page, 'Guest limit, none').click();
  await page.getByLabel("Most people who can say I'm in", { exact: true }).fill('12');
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/rest/v1/events'));
  await button(page, 'Save').click();
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(button(page, 'Guest limit, 12')).toBeVisible();
});
