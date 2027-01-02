// The host moves an event: asked first, then the guest's Activity gives both dates (#581). EVT-H15, SYS-H4.
import { expect, test } from '@playwright/test';
import { api, button, field, newEvent, newPerson, signInAs } from './helpers';

test('moving an event asks the host first, then tells the guest the new and the old time', async ({ page, browser }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  const title = `Rooftop dinner ${Date.now()}`;
  const id = await newEvent(hana, title, [gus]);
  const start = new Date(Date.now() + 7 * 86_400_000);
  start.setHours(19, 0, 0, 0);
  await api(`/rest/v1/events?id=eq.${id}`, { as: hana, method: 'PATCH', body: { date: start.toISOString() } });

  await signInAs(page, hana);
  await page.goto(`/event/edit/${id}`);
  await field(page, 'Starts time').fill('21:30');
  await button(page, 'Save').click();
  await expect(page.getByText('Move it to 9:30 PM?')).toBeVisible();
  await expect(page.getByText('1 person gets told. Nobody is taken off.')).toBeVisible();
  await button(page, 'Cancel').click();
  await expect(page).toHaveURL(new RegExp(`/event/edit/${id}$`));
  const [saved] = await api<{ date: string }[]>(`/rest/v1/events?id=eq.${id}&select=date`, { as: hana });
  expect(new Date(saved.date).getTime()).toBe(start.getTime());

  await button(page, 'Save').click();
  await button(page, 'Move it').click();
  await expect(page).toHaveURL(new RegExp(`/event/${id}$`));
  await expect(page.getByText(/ · 9:30 PM/).filter({ visible: true }).first()).toBeVisible();

  const guest = await browser.newPage();
  await signInAs(guest, gus);
  await guest.goto('/activity');
  await expect(guest.getByText(new RegExp(`^Hana moved ${title} to .+, 9:30 PM$`))).toBeVisible();
  await expect(guest.getByText(/^It was .+, 7:00 PM · /)).toBeVisible();
  await guest.close();
});
