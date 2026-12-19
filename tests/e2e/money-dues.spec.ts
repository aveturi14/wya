// The Money tab (J8, #322) and the pay page, as the people on each side of a split see them (#256).
// Flow IDs: PAY-H7 (nothing owed), PAY-E1 (someone else's debt), PAY-H3 / PAY-H8 / PAY-H10 (the lists and where they lead).
import { expect, test, type Browser, type Page } from '@playwright/test';
import { newEvent, newPerson, rpc, signInAs, type Person } from './helpers';

test.describe.configure({ timeout: 120_000 });

const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });
const open = async (browser: Browser, person: Person) => {
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, person);
  return page;
};

test('Money: nothing owed says all square; a split shows owing and owed sides, and the pay link is only for the debtor', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  const lou = await newPerson('Lou Leftout');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  const eventId = await newEvent(hana, `E2E dues ${Date.now()}`, [gus, lou]);

  // PAY-H7: nobody owes anything yet
  const louPage = await open(browser, lou);
  await louPage.goto('/dues'); // an old link: lands on the Money tab (NAV-H3)
  await expect(louPage).toHaveURL(/\/money/);
  await expect(visible(louPage, "You're all square")).toBeVisible();

  await rpc(hana, 'create_split', { p_event_id: eventId, p_description: 'Taxi', p_total_cents: 2000, p_participants: [hana.id, gus.id] });
  const [debt] = (await rpc<{ id: string; role: string }[]>(gus, 'get_my_obligations')).filter((o) => o.role === 'guest');

  // PAY-H3 + PAY-H10: Gus sees what he owes and the button opens the pay page for that debt
  const gusPage = await open(browser, gus);
  await gusPage.goto('/dues');
  await expect(gusPage.getByRole('button', { name: /^Hana: you owe \$10\.00/ }).filter({ visible: true })).toBeVisible();
  await gusPage.getByRole('button', { name: /^Pay Hana \$10\.00/ }).filter({ visible: true }).click();
  await expect(gusPage).toHaveURL(new RegExp(`/pay/${debt.id}`));

  // PAY-H8: Hana's row says Gus owes her, and there's no pay button
  const hanaPage = await open(browser, hana);
  await hanaPage.goto('/dues');
  await expect(visible(hanaPage, 'Owed to you').first()).toBeVisible();
  await expect(hanaPage.getByRole('button', { name: /^Gus: owes you \$10\.00/ }).filter({ visible: true })).toBeVisible();
  await expect(hanaPage.getByRole('button', { name: /Pay / }).filter({ visible: true })).toHaveCount(0);

  // PAY-E1: Lou and Hana (the payee) open Gus's pay link and get nothing
  for (const page of [louPage, hanaPage]) {
    await page.goto(`/pay/${debt.id}`);
    await expect(visible(page, 'Nothing to pay here')).toBeVisible();
  }
});
