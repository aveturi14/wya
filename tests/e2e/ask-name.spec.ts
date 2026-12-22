// An account with no name is asked for one, once (#361; AUTH-E40, AUTH-H11 in docs/flows/auth.md).
import { expect, test } from '@playwright/test';
import { api, button, field, newPerson, signInAs } from './helpers';

test('a nameless account names itself once, over the page it lands on', async ({ page }) => {
  const person = await newPerson('');
  await signInAs(page, person);

  await expect(field(page, 'Your name')).toBeFocused();
  // Required: Escape leaves it where it is
  await page.keyboard.press('Escape');
  await expect(field(page, 'Your name')).toBeVisible();
  await expect(button(page, 'Save name')).toBeDisabled();

  await field(page, 'Your name').fill('  Nia Newname ');
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/profiles'));
  await field(page, 'Your name').press('Enter');
  expect((await saved).ok()).toBe(true);
  await expect(page.getByLabel('Your name', { exact: true })).toHaveCount(0);
  const [row] = await api<{ full_name: string }[]>(`/rest/v1/profiles?id=eq.${person.id}&select=full_name`, { as: person });
  expect(row.full_name).toBe('Nia Newname');

  // It never comes back
  const loaded = page.waitForResponse((r) => r.url().includes('/rest/v1/profiles'));
  await page.reload();
  await loaded;
  await expect(page.getByLabel('Your name', { exact: true })).toHaveCount(0);
});
