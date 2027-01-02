// The host moves an event: asked first, then the guest gets both dates and is asked again (#581). EVT-H15, EVT-H16, HOME-H13, SYS-H4.
import { expect, test } from '@playwright/test';
import { api, button, field, newEvent, newPerson, signInAs } from './helpers';

test('moving an event asks the host first, then tells the guest both times and asks them again', async ({ page, browser }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  const title = `Rooftop dinner ${Date.now()}`;
  const id = await newEvent(hana, title, [gus]);
  const start = new Date(Date.now() + 7 * 86_400_000);
  start.setHours(19, 0, 0, 0);
  await api(`/rest/v1/events?id=eq.${id}`, { as: hana, method: 'PATCH', body: { date: start.toISOString() } });
  await api(`/rest/v1/rsvps?event_id=eq.${id}&user_id=eq.${gus.id}`, { as: gus, method: 'PATCH', body: { status: 'yes' } }); // for 7 PM

  await signInAs(page, hana);
  await page.goto(`/event/edit/${id}`);
  await field(page, 'Starts time').fill('21:30');
  await button(page, 'Save').click();
  await expect(page.getByText('Move it to 9:30 PM?')).toBeVisible();
  await expect(page.getByText('1 person gets told. The 1 who said in or maybe is asked if they can still come. Nobody is taken off.')).toBeVisible();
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

  // The host sees who's left, and reminds them (EVT-H17)
  await page.goto(`/event/${id}`);
  await expect(page.getByText("1 hasn't answered the new date")).toBeVisible();
  await button(page, 'Remind 1 about the new date').click();
  await expect.poll(async () => (await api<unknown[]>(`/rest/v1/notifications?event_id=eq.${id}&type=eq.event_updated&data->>reminder=eq.true&select=id`, { as: gus })).length).toBe(1);

  await guest.getByLabel(`Answer: ${title}`, { exact: true }).first().click();
  await expect(guest.getByText('The date changed')).toBeVisible();
  await button(guest, 'Still in').click();
  await expect(guest.getByText("You're in", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(guest.getByText('The date changed')).toBeHidden();
  await page.reload();
  await expect(button(page, 'Remind')).toBeVisible();
  await expect(page.getByText(/answered the new date/)).toBeHidden();
  await guest.goto('/home');
  await expect(guest.getByText(/^Hey Gus/)).toBeVisible();
  await expect(guest.getByText(`${title} moved to 9:30 PM`)).toBeHidden();
  await guest.close();
});

test('two moved events are one row on Home, answered in one list', async ({ page }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
  const titles = ['Beach day', 'Pottery class'].map((t) => `${t} ${Date.now()}`);
  for (const [i, title] of titles.entries()) {
    const id = await newEvent(hana, title, [gus]);
    await api(`/rest/v1/events?id=eq.${id}`, { as: hana, method: 'PATCH', body: { date: day(10 + i) } });
  }
  await signInAs(page, gus);
  await page.goto('/home');
  await field(page, 'Answer: Still coming? · 2').click();
  await button(page, `Can't go: ${titles[0]}`).click();
  await expect(page.getByText("You can't make it")).toBeVisible();
  await button(page, `Still in: ${titles[1]}`).click();
  await expect(page.getByText("You're in", { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^Hey Gus/)).toBeVisible();
  await expect(page.getByText(/Still coming\?|moved to/)).toBeHidden();
});
