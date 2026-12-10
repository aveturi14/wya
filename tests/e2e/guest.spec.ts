// A new guest from an invite link (JRN-5): sign up, accept, RSVP, and what Can't go takes away.
// AUTH-H1, AUTH-H6, INV-H2, EVT-H2, EVT-E2, PHO-E1. The address check reads the network too, not only the screen.
import { expect, test } from '@playwright/test';
import { joinSeedEventAsNewGuest, SEED_ADDRESS } from './helpers';

test('a new guest signs up from the invite, lands on the event and says I\'m in', async ({ page }) => {
  await joinSeedEventAsNewGuest(page, 'Ivy Invitee');
  // Unanswered guests already see the address (EVT-H2)
  await expect(page.getByText(SEED_ADDRESS).first()).toBeVisible();
  await page.getByRole('button', { name: "I'm in" }).click();
  await expect(page.getByRole('button', { name: "You're in" })).toBeVisible();
});

test('a guest who says Can\'t go loses the address and the photos', async ({ page }) => {
  await joinSeedEventAsNewGuest(page, 'Nina Nope');
  // Let the first load finish, so the waits below catch the reload's responses, not this load's
  await expect(page.getByText(SEED_ADDRESS).first()).toBeVisible();
  const before = page.waitForResponse((r) => r.url().includes('/rpc/get_event_addresses'));
  await page.reload();
  expect(await (await before).text()).toContain(SEED_ADDRESS); // so the check below reads the right response
  await expect(page.getByText(SEED_ADDRESS).first()).toBeVisible();
  // Wait for the answer to save before reloading, or the reload can beat it
  const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/rsvps') && r.request().method() === 'PATCH');
  await page.getByRole('button', { name: "Can't go" }).click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByText(SEED_ADDRESS)).toHaveCount(0);

  // Reload so the page fetches again: the database must withhold the address, not just the screen
  const addresses = page.waitForResponse((r) => r.url().includes('/rpc/get_event_addresses'));
  const album = page.waitForResponse((r) => r.url().includes('/rpc/get_album')); // fetched with the page
  await page.reload();
  expect(await (await addresses).text()).not.toContain(SEED_ADDRESS);
  await expect(page.getByRole('button', { name: "Can't go" }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(SEED_ADDRESS)).toHaveCount(0);

  // PHO-E1: the album is refused by the database, and the tab says so
  await page.getByRole('tab', { name: 'Photos' }).filter({ visible: true }).first().click();
  expect((await album).ok()).toBe(false);
  await expect(page.getByText("Couldn't load the photos")).toBeVisible();
});
