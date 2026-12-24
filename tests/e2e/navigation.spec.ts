// Navigation (J1, #315): phone Events · Chats · + · Money · You, desktop Events · Chats · Money · Photos · Activity.
// Flow rows: HOME-H5 (phone bar), HOME-H6 (desktop bar), HOME-H7 (old /dues links), HOME-H12 (All events), PHO-H2 (Photos from Home and You), EVT-H10 (event Money tab).
import { expect, test, type Page } from '@playwright/test';
import { api, newEvent, newPerson, signIn, signInAs } from './helpers';

test.describe.configure({ timeout: 120_000 });

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).filter({ visible: true });
const tabNames = async (page: Page) =>
  (await page.getByRole('tab').filter({ visible: true }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent ?? '')));

async function newSignedIn(page: Page, name: string) {
  const person = await newPerson(name);
  await signInAs(page, person);
  return person;
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the bar is Events · Chats · + · Money · You, and Money opens the money page (HOME-H5)', async ({ page }) => {
    await newSignedIn(page, 'Pia Phone');
    expect(await tabNames(page)).toEqual(['Events', 'Chats', 'Money', 'You']);
    await expect(page.getByRole('button', { name: /Create event/ }).filter({ visible: true }).first()).toBeVisible();
    await expect(tab(page, 'Photos')).toHaveCount(0);
    await tab(page, 'Chats').click();
    await expect(page).toHaveURL(/\/chats/);
    await tab(page, 'Events').click();
    await expect(page).toHaveURL(/\/home/);
    await page.getByRole('button', { name: 'Create event', exact: true }).last().click();
    await expect(page).toHaveURL(/\/create/);

    await tab(page, 'Money').click();
    await expect(page).toHaveURL(/\/money/);
    await expect(page.getByRole('heading', { name: 'Money' }).filter({ visible: true })).toBeVisible();
    await expect(tab(page, 'Money')).toHaveAttribute('aria-selected', 'true');
  });

  test('Photos is still one tap away from You; Home shows the Albums row only once there are albums (PHO-H2, HOME-E22)', async ({ page }) => {
    await newSignedIn(page, 'Pia Phone');
    // A new person has no albums, so Home draws no row. The row itself is covered in Home.test.tsx.
    await expect(page.getByText('nothing planned').filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Albums', { exact: true }).filter({ visible: true })).toHaveCount(0);

    // You: Albums
    await tab(page, 'You').click();
    await expect(page).toHaveURL(/\/account/);
    await page.getByText('Albums', { exact: true }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/photos/);
    await expect(page.getByRole('heading', { name: 'Albums' }).filter({ visible: true })).toBeVisible();
  });

  test('Home leads to All events, past ones under Past, and Back returns (HOME-H12)', async ({ page }) => {
    const host = await newPerson('Pia Phone');
    await newEvent(host, 'Next week');
    const old = await newEvent(host, 'Long ago');
    await api(`/rest/v1/events?id=eq.${old}`, { as: host, method: 'PATCH', body: { date: '2026-01-10T09:00:00Z' } });
    await signInAs(page, host);
    await page.getByText('All events', { exact: true }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/events/);
    await expect(page.getByRole('tablist').filter({ visible: true }).getByRole('tab', { name: 'Events' })).toHaveCount(0);
    await tab(page, 'Past').click();
    await expect(page.getByText(/10 Jan · Hosting/).filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/home/);
  });

  test('an old /dues link lands on Money, and You no longer lists dues (HOME-H7)', async ({ page }) => {
    await newSignedIn(page, 'Pia Phone');
    await page.goto('/dues');
    await expect(page).toHaveURL(/\/money/);
    await expect(page.getByRole('heading', { name: 'Money' }).filter({ visible: true })).toBeVisible();
    await page.goto('/account');
    await expect(page.getByText('Your dues')).toHaveCount(0);
  });
});

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the top bar is Events · Chats · Money · Photos · Activity, and each one opens (HOME-H6)', async ({ page }) => {
    await newSignedIn(page, 'Lara Laptop');
    expect(await tabNames(page)).toEqual(['Events', 'Chats', 'Money', 'Photos', 'Activity', 'You']);

    await tab(page, 'Money').click();
    await expect(page).toHaveURL(/\/money/);
    await expect(tab(page, 'Money')).toHaveAttribute('aria-selected', 'true');
    await tab(page, 'Photos').click();
    await expect(page).toHaveURL(/\/photos/);
    await expect(tab(page, 'Photos')).toHaveAttribute('aria-selected', 'true');
    await tab(page, 'Activity').click();
    await expect(page).toHaveURL(/\/activity/);
  });

  test('an old /dues link lands on Money with the top bar still there (HOME-H7)', async ({ page }) => {
    await newSignedIn(page, 'Lara Laptop');
    await page.goto('/dues');
    await expect(page).toHaveURL(/\/money/);
    await expect(tab(page, 'Money')).toHaveAttribute('aria-selected', 'true');
  });
});

test('a signed-out visitor to an old /dues link signs in, then lands on Money (HOME-H7)', async ({ page }) => {
  const person = await newPerson('Sid Signedout');
  await page.goto('/dues');
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, person.email, person.password);
  await expect(page).toHaveURL(/\/money/, { timeout: 45_000 });
});

test("an event's Bills tab is called Money, and older ?tab=bills links still open it (EVT-H10)", async ({ page }) => {
  const host = await newPerson('Hana Host');
  const eventId = await newEvent(host, `E2E nav ${Date.now()}`);
  await signInAs(page, host);
  await page.goto(`/event/${eventId}`);
  const eventTabs = page.getByRole('tablist').filter({ has: tab(page, 'Details') });
  const moneyTab = eventTabs.getByRole('tab', { name: 'Money', exact: true });
  await expect(moneyTab).toBeVisible();
  await expect(eventTabs.getByRole('tab', { name: 'Bills', exact: true })).toHaveCount(0);
  await moneyTab.click();
  await expect(page.getByText('No bills yet').filter({ visible: true })).toBeVisible();

  await page.goto(`/event/${eventId}?tab=bills`);
  await expect(page.getByText('No bills yet').filter({ visible: true })).toBeVisible();
});
