// Small event page slips (#598): mistyped links, the back button on Manage, and leaving Edit event. EVT-E10, EVT-H18, BILL-E19.
import { expect, test } from '@playwright/test';
import { button, field, newEvent, newPerson, signInAs } from './helpers';

test.use({ viewport: { width: 390, height: 844 } }); // a phone

test('mistyped links have a way home, Manage lines up, and closing Edit asks only about changes', async ({ page }) => {
  const host = await newPerson('Hana Host');
  const title = `Hana's dinner ${Date.now()}`;
  const id = await newEvent(host, title);
  await signInAs(page, host);

  for (const [path, shown] of [['/event/notanid', 'Event not found'], ['/event/manage/notanid', 'Event not found'], ['/receipt/notanid', 'Bill not found']]) {
    await page.goto(path);
    await expect(page.getByText(shown).filter({ visible: true })).toBeVisible();
    await expect(button(page, 'Try again')).toHaveCount(0);
    await button(page, 'Go home').click();
    await expect(page).toHaveURL(/\/home/);
  }

  const back = async () => (await page.getByRole('button', { name: /Back$/ }).filter({ visible: true }).first().boundingBox())!.x;
  await page.goto(`/event/${id}`);
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
  const eventBack = await back();
  await page.goto(`/event/manage/${id}`);
  await expect(page.getByText('Who can get in').filter({ visible: true })).toBeVisible();
  expect(await back()).toBe(eventBack);

  const edit = page.getByRole('button', { name: new RegExp(`^Edit details of`) }).filter({ visible: true });
  const where = field(page, 'Where');
  const ask = page.getByText('Discard changes?').filter({ visible: true });
  // Unchanged: straight out
  await edit.click();
  await expect(where).toHaveValue('7 Test Lane, Sydney');
  await button(page, 'Close').click();
  await expect(page).toHaveURL(new RegExp(`/event/manage/${id}`));
  await expect(ask).toHaveCount(0);
  // Changed: asks, Cancel keeps the typing, Discard drops it
  await edit.click();
  await where.fill('8 Other Lane, Sydney');
  await button(page, 'Close').click();
  await expect(ask).toBeVisible();
  await button(page, 'Cancel').click();
  await expect(where).toHaveValue('8 Other Lane, Sydney');
  await button(page, 'Close').click();
  await button(page, 'Discard').click();
  await expect(page).toHaveURL(new RegExp(`/event/manage/${id}`));
  // Saved: no question
  await edit.click();
  await expect(where).toHaveValue('7 Test Lane, Sydney');
  await where.fill('9 Saved Lane, Sydney');
  await button(page, 'Save').click();
  await expect(page).toHaveURL(new RegExp(`/event/manage/${id}`));
  await expect(ask).toHaveCount(0);
});
