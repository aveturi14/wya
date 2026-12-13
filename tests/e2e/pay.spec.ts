// Paying and being paid, as drawn in 07-home-money (M3 pay page, M4 "Did Gus pay you?", M13 settled) (J9, #323).
// Flow IDs: PAY-H1 (report, confirm), PAY-H2 ("Not yet", pay again), PAY-H4 (PayID and reference), PAY-H11 (settled for both).
// People and the split are made on the API (helpers.ts); every money step is done on the screen, in two browsers.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { api, button, newEvent, newPerson, rpc, signInAs, type Person } from './helpers';

test.describe.configure({ timeout: 150_000 });

type Debt = { id: string; role: string; reference: string };
const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });
const waitFor = (page: Page, fn: string) => page.waitForResponse((r) => r.url().includes(`/rpc/${fn}`));

async function open(browser: Browser, person: Person) {
  const context = await browser.newContext();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  await signInAs(page, person);
  return page;
}

test('Gus pays Hana by PayID and says so; only Hana confirms, and both of them see it settled', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  const title = `E2E pay ${Date.now()}`;
  const eventId = await newEvent(hana, title, [gus]);
  await rpc(hana, 'create_split', { p_event_id: eventId, p_description: 'Pizza', p_total_cents: 3000, p_participants: [hana.id, gus.id] });
  const [debt] = (await rpc<Debt[]>(gus, 'get_my_obligations')).filter((o) => o.role === 'guest');

  // M3: the amount, what it was for, the PayID and reference to copy, and one button
  const guest = await open(browser, gus);
  await guest.goto(`/pay/${debt.id}`);
  await expect(visible(guest, 'Pay Hana').first()).toBeVisible();
  await expect(visible(guest, '$15.00')).toBeVisible();
  await expect(visible(guest, `Pizza · ${title}`)).toBeVisible();
  await expect(visible(guest, hana.email)).toBeVisible();
  await expect(visible(guest, debt.reference)).toBeVisible();
  await button(guest, 'Copy reference').click();
  await expect(visible(guest, 'Copied')).toBeVisible();
  expect(await guest.evaluate(() => navigator.clipboard.readText())).toBe(debt.reference);
  // The payer can only report: nothing here confirms or disputes
  await expect(guest.getByRole('button', { name: /Yes, it's in|Not yet|Got it/ }).filter({ visible: true })).toHaveCount(0);

  const reported = waitFor(guest, 'claim_paid');
  await button(guest, "I've paid Hana").click();
  expect((await reported).ok()).toBe(true);
  await expect(visible(guest, 'Waiting for Hana')).toBeVisible();

  // M4: Hana, and only Hana, gets the question. "Not yet" tells Gus and leaves the debt open
  const host = await open(browser, hana);
  const check = () => host.getByRole('button', { name: /Gus says they paid \$15\.00\. Check your bank/ }).filter({ visible: true });
  await host.goto('/dues');
  await check().click();
  await expect(visible(host, 'Did Gus pay you?')).toBeVisible();
  await expect(visible(host, `Reference ${debt.reference}`)).toBeVisible();
  await expect(visible(host, 'Check your bank for $15.00 from Gus before you confirm.')).toBeVisible();
  const notYet = waitFor(host, 'dispute_payment');
  await button(host, 'Not yet').click();
  expect((await notYet).ok()).toBe(true);
  await expect(check()).toHaveCount(0);
  expect((await rpc<{ id: string; status: string }[]>(gus, 'get_my_obligations')).find((o) => o.id === debt.id)?.status).toBe('disputed');

  // Gus is told it hasn't arrived and can report again
  await guest.reload();
  await expect(visible(guest, /Hana hasn't received your payment/)).toBeVisible();
  const again = waitFor(guest, 'claim_paid');
  await button(guest, "I've paid Hana").click();
  expect((await again).ok()).toBe(true);
  await expect(visible(guest, 'Waiting for Hana')).toBeVisible();

  // M13: "Yes, it's in" closes the sheet; the row turns settled with a check
  await host.reload();
  await check().click();
  const confirmed = waitFor(host, 'confirm_received');
  await button(host, "Yes, it's in").click();
  expect((await confirmed).ok()).toBe(true);
  await expect(visible(host, "Gus's $15.00 is settled")).toBeVisible();
  await expect(host.getByRole('img', { name: 'Settled' }).filter({ visible: true })).toBeVisible();
  await expect(button(host, "Yes, it's in")).toHaveCount(0);

  // Both parties see it settled; the history has every step in order
  await guest.reload();
  await expect(guest.getByRole('img', { name: 'Settled' }).filter({ visible: true })).toBeVisible();
  await expect(visible(guest, 'Hana confirmed it arrived.')).toBeVisible();
  await expect(button(guest, "I've paid Hana")).toHaveCount(0);
  await host.reload();
  await expect(check()).toHaveCount(0);
  const history = await api<{ event: string }[]>(`/rest/v1/obligation_events?obligation_id=eq.${debt.id}&select=event&order=created_at`, { as: gus });
  expect(history.map((h) => h.event)).toEqual(['reported', 'disputed', 'reported', 'confirmed']);
});

test('Hana cannot pay or report on Gus\'s debt, and a stranger gets nothing to pay or confirm', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  const lou = await newPerson('Lou Leftout');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  const eventId = await newEvent(hana, `E2E pay guard ${Date.now()}`, [gus, lou]);
  await rpc(hana, 'create_split', { p_event_id: eventId, p_description: 'Taxi', p_total_cents: 2000, p_participants: [hana.id, gus.id] });
  const [debt] = (await rpc<Debt[]>(gus, 'get_my_obligations')).filter((o) => o.role === 'guest');

  // PAY-E1: the person owed and an outsider see no pay page, no PayID and no buttons
  for (const person of [hana, lou]) {
    const page = await open(browser, person);
    await page.goto(`/pay/${debt.id}`);
    await expect(visible(page, 'Nothing to pay here')).toBeVisible();
    await expect(visible(page, hana.email)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /I've paid|Yes, it's in/ }).filter({ visible: true })).toHaveCount(0);
  }

  // Nobody but the payer can report it, and nobody but the person owed can confirm it (database rules)
  await expect(rpc(lou, 'claim_paid', { p_obligation_id: debt.id })).rejects.toThrow();
  await expect(rpc(gus, 'confirm_received', { p_obligation_id: debt.id })).rejects.toThrow();
});
