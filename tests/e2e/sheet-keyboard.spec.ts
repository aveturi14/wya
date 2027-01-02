// The keyboard shrinks a phone browser's window; the field being typed in must not end up under the sheet's button (#599).
import { expect, test } from '@playwright/test';
import { field, newPerson, rpc, signInAs } from './helpers';

test.describe.configure({ timeout: 120_000 });
test.use({ viewport: { width: 390, height: 844 } });

test('Ask for money: the focused field stays above the button when the window shrinks', async ({ page }) => {
  const hana = await newPerson('Hana Host');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  await signInAs(page, hana);
  await page.goto('/money');
  await page.getByRole('button', { name: /Ask for money$/ }).filter({ visible: true }).click();

  const minimum = field(page, 'Need at least');
  await minimum.click();
  await expect(minimum).toBeFocused();
  await page.setViewportSize({ width: 390, height: 450 }); // what an open keyboard leaves

  const footer = page.getByRole('button', { name: 'Ask for money', exact: true }).last();
  await expect(async () => {
    const input = (await minimum.boundingBox())!;
    const button = (await footer.boundingBox())!;
    expect(input.y).toBeGreaterThanOrEqual(0);
    expect(input.y + input.height).toBeLessThanOrEqual(button.y);
  }).toPass({ timeout: 10_000 });
});
