// A new guest from an invite link (JRN-5): sign up, accept, RSVP, and what Can't go takes away.
// AUTH-H1, AUTH-H6, INV-H2, EVT-H2, EVT-E2, PHO-E1, COL-H5. The address check reads the network too, not only the screen.
import { expect, test, type Page } from '@playwright/test';
import { button, joinSeedEventAsNewGuest, newEvent, newPerson, rpc, SEED_ADDRESS, signInAs } from './helpers';

// The event's own tabs: the desktop top bar has a Photos tab too
const eventTab = (page: Page, name: string) => page.getByRole('tablist').filter({ has: page.getByRole('tab', { name: 'Details' }) }).filter({ visible: true }).getByRole('tab', { name });

test('a new guest signs up from the invite, lands on the event and says I\'m in', async ({ page }) => {
  await joinSeedEventAsNewGuest(page, 'Ivy Invitee');
  // Unanswered guests already see the address (EVT-H2)
  await expect(page.getByText(SEED_ADDRESS).first()).toBeVisible();
  await button(page, 'Change your answer: You\'re a maybe').click();
  await button(page, "I'm in").click();
  await expect(button(page, 'Change your answer: You\'re in')).toBeVisible();
});

test('a guest who is going sees the status line, the address and a Pay row', async ({ page }) => {
  const host = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  await rpc(host, 'set_payid', { p_value: host.email });
  const eventId = await newEvent(host, `E2E pay row ${Date.now()}`, [gus]);
  await rpc(host, 'create_collection', {
    p_event_id: eventId, p_title: 'Deposit for the table', p_per_person_cents: 2000, p_min_people: 2,
    p_deadline: new Date(Date.now() + 3 * 86_400_000).toISOString(), p_max_people: null, p_target_cents: null, p_merchant_note: null,
  });
  await signInAs(page, gus);
  await page.goto(`/event/${eventId}`);
  await expect(button(page, 'Change your answer: You\'re in')).toBeVisible();
  await expect(page.getByText('7 Test Lane, Sydney').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Deposit for the table').filter({ visible: true }).first()).toBeVisible();
  // One RSVP only: paying is what joins the collection
  await expect(page.getByRole('button', { name: /I'm in, \$/ })).toHaveCount(0);
  await button(page, 'Pay $20').click();
  await expect(page).toHaveURL(/\/pay\//);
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
  await button(page, 'Change your answer: You\'re a maybe').click();
  await button(page, "Can't go").click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByText(SEED_ADDRESS)).toHaveCount(0);

  // Reload so the page fetches again: the database must withhold the address, not just the screen
  const addresses = page.waitForResponse((r) => r.url().includes('/rpc/get_event_addresses'));
  await page.reload();
  expect(await (await addresses).text()).not.toContain(SEED_ADDRESS);
  await expect(button(page, 'Change your answer: You can\'t make it')).toBeVisible();
  await expect(page.getByText(SEED_ADDRESS)).toHaveCount(0);

  // PHO-E1: no Photos tab at all, and an old link lands on Details instead
  await expect(eventTab(page, 'Photos')).toHaveCount(0);
  await page.goto(`${new URL(page.url()).pathname}?tab=photos`);
  await expect(page.getByText('Address is for people who are coming').filter({ visible: true })).toBeVisible();
  await expect(eventTab(page, 'Photos')).toHaveCount(0);
});
