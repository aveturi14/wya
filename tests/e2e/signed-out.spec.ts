// What a signed-out visitor can reach (auth.md AUTH-H*, invite.md INV-H1). The address never leaves the database.
import { expect, test } from '@playwright/test';

const ADDRESS = '1 Infinite Loop'; // the seed event's address (supabase/seed.sql)

test('the site root shows Welcome', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Plans that actually happen/ })).toBeVisible();
});

test('an event link sends you to sign in, then back', async ({ page }) => {
  await page.goto('/event/33333333-3333-3333-3333-333333333333');
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fevent%2F33333333/);
});

test('an invite shows the preview but never the address', async ({ page }) => {
  const preview = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/rpc/get_invite_preview_v2'));
  await page.goto('/invite/seedinvite');
  const body = await (await preview).text();
  expect(body).toContain('Seed Dinner Party');
  expect(body).not.toContain(ADDRESS); // on the network, not just the screen
  await expect(page.getByText('Hannah Host')).toBeVisible(); // the poster splits the title into words
  await expect(page.getByText("The address shows once you're in.")).toBeVisible();
  // Answer first (J2): the three answers are there, with no sign-up in the way
  await expect(page.getByRole('button', { name: "I'm in", exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(ADDRESS)).toHaveCount(0);
});

test('an unknown invite code says so', async ({ page }) => {
  await page.goto('/invite/nope-not-a-code');
  await expect(page.getByRole('button', { name: 'Go home' })).toBeVisible();
});
