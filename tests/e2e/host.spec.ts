// The host's side: sign in, sign out and back in.
// AUTH-H3, ACC-H7. Uses the seed host (supabase/seed.sql), so the test password must be set.
import { expect, test, type Page } from '@playwright/test';
import { PASSWORD, signIn } from './helpers';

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
