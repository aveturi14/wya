// What a signed-out visitor can reach (auth.md AUTH-H*, invite.md INV-H1). The address never leaves the database.
import { expect, test } from '@playwright/test';
import { SEED_EVENT, signIn } from './helpers';

const ADDRESS = '1 Infinite Loop'; // the seed event's address (supabase/seed.sql)

test('the site root shows the first screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /^wya/ })).toBeVisible();
});

test('an event link sends you to sign in, then back', async ({ page }) => {
  await page.goto('/event/33333333-3333-3333-3333-333333333333');
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fevent%2F33333333/);
});

test('the pages emails link to open after signing in (#527)', async ({ browser }) => {
  // the pay and collection pages need no real row: only the way back matters here
  for (const path of [`/event/${SEED_EVENT}`, `/pay/${SEED_EVENT}`, `/collect/${SEED_EVENT}`, '/money']) {
    const page = await browser.newPage(); // cold and signed out
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?returnTo=/);
    await signIn(page, 'host@wya.test');
    await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 20_000 });
    await page.close();
  }
});

test('an invite shows the preview but never the address', async ({ page }) => {
  const preview = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/rpc/get_invite_preview_v3'));
  await page.goto('/invite/seedinvite');
  const body = await (await preview).text();
  expect(body).toContain('Seed Dinner Party');
  expect(body).not.toContain(ADDRESS); // on the network, not just the screen
  await expect(page.getByText('Hannah Host')).toBeVisible();
  await expect(page.getByText('invited you')).toBeVisible();
  await expect(page.getByText("The address shows once you're in.")).toBeVisible();
  // Answer first (J2): the three answers are there, with no sign-up in the way
  await expect(page.getByRole('button', { name: "I'm in", exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(ADDRESS)).toHaveCount(0);
});

test('an unknown invite code says so', async ({ page }) => {
  await page.goto('/invite/nope-not-a-code');
  await expect(page.getByRole('button', { name: 'Go home' })).toBeVisible();
});

test('an unknown address says Page not found, and Go home leads to Welcome (AUTH-E26)', async ({ page }) => {
  await page.goto('/wallet');
  await expect(page.getByText('Page not found')).toBeVisible();
  await expect(page).toHaveURL(/\/wallet$/);
  await page.getByRole('button', { name: 'Go home' }).click();
  await expect(page.getByRole('heading', { name: /^wya/ })).toBeVisible();
});

test('the public pages open signed out', async ({ page }) => {
  for (const [path, seen] of [['/invite/seedinvite', 'Hannah Host'], ['/c/not-a-code', 'Go home'], ['/reset-password', 'password']] as const) {
    await page.goto(path);
    await expect(page.getByText(seen).filter({ visible: true }).first()).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
});

test('a tab link still sends you to Welcome, and a money link to sign in', async ({ page }) => {
  await page.goto('/chats');
  await expect(page).toHaveURL(/\/welcome/);
  await page.goto('/dues');
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fdues/);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 393, height: 852 } });

  test('the first screen leads to the email box, and Back returns (#433)', async ({ page }) => {
    await page.goto('/welcome');
    await expect(page.getByRole('heading', { name: /^wya/ })).toBeVisible();
    await expect(page.getByLabel("What's your email?")).toHaveCount(0);
    await page.getByRole('button', { name: 'Continue with email', exact: true }).click();
    await expect(page.getByLabel("What's your email?", { exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Back', exact: true }).filter({ visible: true }).click();
    await expect(page.getByRole('button', { name: 'Continue with email', exact: true })).toBeVisible();
  });
});
