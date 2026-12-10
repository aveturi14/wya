// The host's side: sign in, create a fixed-time event, sign out and back in.
// AUTH-H3, CRT-H1, ACC-H7. Uses the seed host (supabase/seed.sql), so the test password must be set.
import { expect, test, type Page } from '@playwright/test';
import { button, field, PASSWORD, signIn } from './helpers';

const HOST = 'host@wya.test';

async function signInAsHost(page: Page) {
  await page.goto('/login');
  await signIn(page, HOST);
  await expect(page).toHaveURL(/\/home/);
}

test.beforeAll(() => { if (!PASSWORD) throw new Error('Set WYA_TEST_PASSWORD (scripts/test-e2e.sh does)'); });

test('the host creates an event and lands on it', async ({ page }) => {
  await signInAsHost(page);
  const title = `E2E picnic ${Date.now()}`;
  await page.goto('/create');
  await field(page, 'Event name').fill(title);
  await button(page, 'Next').first().click();
  await field(page, 'Address').fill('42 Test Street, Sydney');
  await button(page, 'Next').first().click();
  // The tab bar's + is also called Create event; the form's button is the one showing the words
  await button(page, 'Create event').filter({ hasText: 'Create event' }).click();

  await expect(page).toHaveURL(/\/event\/[0-9a-f-]{36}/);
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('42 Test Street, Sydney').filter({ visible: true }).first()).toBeVisible();
});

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
