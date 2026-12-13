// The host's Create, in two steps, ending on It's live with the invite link copied (J6: H1, H2, H3, P3 path).
// CRT-H1. Uses the seed host (supabase/seed.sql), so the test password must be set.
import { expect, test } from '@playwright/test';
import { button, field, newPerson, signInAs } from './helpers';

test('the host creates an event in two steps, copies the link from It\'s live and opens the event', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const host = await newPerson('Hana Host');
  await signInAs(page, host);

  const title = `Hana's picnic ${Date.now()}`;
  await page.goto('/create');
  // Step 1 asks only name, when and where: no access settings
  await field(page, "What's it called?").fill(title);
  await field(page, 'Where').fill('42 Test Street, Sydney');
  await expect(page.getByText('Guest limit')).toHaveCount(0);
  await button(page, 'Next').first().click();

  // Step 2 is optional: the top-right Create is one tap away
  await expect(page.getByText('All optional').filter({ visible: true })).toBeVisible();
  await button(page, 'Create').click();

  // It's live: the event with a sticker and the three ways to send it
  await expect(page.getByText("it's live!").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/\w{3} \d{1,2} \w{3} · 7:00 PM/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('WhatsApp').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Text', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByText('Copy link', { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText('Copied', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(title);
  expect(copied).toMatch(/\/invite\/[A-Za-z0-9_-]+/);

  await page.getByText('Go to the event').filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/event\/[0-9a-f-]{36}/);
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('42 Test Street, Sydney').filter({ visible: true }).first()).toBeVisible();
});
