// Typed bills (no photo, so no receipt reader): the draft is saved on the API, everything after is on the screen (#256).
// Flow IDs: BILL-E32 (nobody else on the bill), BILL-E41 (cancelled bill page), BILL-H11 and BILL-E40 (claim, confirm, lock; a $0 share), JRN-1 steps 8-9.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { button, newEvent, newPerson, rpc, signInAs, type Person } from './helpers';

test.describe.configure({ timeout: 120_000 });

const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });
const open = async (browser: Browser, person: Person) => {
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, person);
  return page;
};
const item = (name: string, amount_cents: number) => ({ name, quantity: 1, amount_cents, kind: 'item', rate_bp: null, flagged: false });

/** A draft bill from the payer: Pasta $30 and Pizza $20. */
async function draftBill(payer: Person, eventId: string) {
  const id = await rpc<string>(payer, 'create_receipt', { p_event_id: eventId, p_description: 'Dinner at Test Trattoria' });
  await rpc(payer, 'save_receipt_draft', { p_receipt_id: id, p_items: [item('Pasta', 3000), item('Pizza', 2000)], p_total_cents: 5000, p_source: 'manual' });
  return id;
}

test('a bill with nobody else on the event can\'t be sent, and a cancelled bill says nobody owes anything (BILL-E32, BILL-E41)', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  const eventId = await newEvent(hana, `E2E alone ${Date.now()}`);
  const billId = await draftBill(hana, eventId);

  const page = await open(browser, hana);
  await page.goto(`/receipt/${billId}`);
  const send = page.getByRole('button', { name: /Nobody else is going yet$/ }).filter({ visible: true });
  await expect(send).toBeVisible();
  await expect(send).toBeDisabled();

  await rpc(hana, 'cancel_receipt', { p_receipt_id: billId });
  await page.reload();
  await expect(visible(page, 'This bill was cancelled')).toBeVisible();
  await expect(visible(page, 'Nobody owes anything for it.')).toBeVisible();
});

test('the payer sends a bill; Gus ticks his dish and confirms; the payer locks; Gus pays; Lou, with a $0 share, can only read it (BILL-H11, BILL-E40)', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  const lou = await newPerson('Lou Leftout');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  const eventId = await newEvent(hana, `E2E bill ${Date.now()}`, [gus, lou]);
  const billId = await draftBill(hana, eventId);

  // The payer sends it to the two others
  const host = await open(browser, hana);
  await host.goto(`/receipt/${billId}`);
  const sent = host.waitForResponse((r) => r.url().includes('/rpc/send_receipt'));
  await host.getByRole('button', { name: /Send to the 2 others who came$/ }).filter({ visible: true }).click();
  expect((await sent).ok()).toBe(true);

  // Gus ticks the pasta, sees his share, and confirms it
  const guest = await open(browser, gus);
  await guest.goto(`/receipt/${billId}`);
  await expect(visible(guest, 'Tick what you had above.')).toBeVisible();
  await guest.getByRole('checkbox', { name: 'Pasta, $30.00' }).filter({ visible: true }).click();
  await expect(visible(guest, '$30.00 food')).toBeVisible();
  const confirmed = guest.waitForResponse((r) => r.url().includes('/rpc/confirm_receipt_share'));
  await button(guest, 'Confirm my share').click();
  expect((await confirmed).ok()).toBe(true);
  await expect(visible(guest, /Confirmed\. Hana locks it once everyone has\./)).toBeVisible();

  // The payer confirms hers (the pizza nobody ticks stays with her), then locks
  await host.reload();
  await host.getByRole('checkbox', { name: 'Pizza, $20.00' }).filter({ visible: true }).click();
  const locked = host.waitForResponse((r) => r.url().includes('/rpc/lock_receipt'));
  const lockButton = host.getByRole('button', { name: /Lock the split$/ }).filter({ visible: true });
  // Lou ticked nothing and owes nothing, so only people with a share have to confirm
  await expect(lockButton).toBeEnabled({ timeout: 15_000 });
  await lockButton.click();
  expect((await locked).ok()).toBe(true);

  // Gus now owes Hana $30.00 and the button goes to the pay page
  await guest.reload();
  await guest.getByRole('button', { name: /Pay Hana \$30\.00$/ }).filter({ visible: true }).click();
  await expect(guest).toHaveURL(/\/pay\//);
  await expect(visible(guest, 'Pay Hana').first()).toBeVisible();

  // BILL-E40: Lou owes nothing: no shares card to confirm, nothing to pay
  const left = await open(browser, lou);
  await left.goto(`/receipt/${billId}`);
  await expect(button(left, 'Confirm my share')).toHaveCount(0);
  await expect(left.getByRole('button', { name: /Pay Hana/ }).filter({ visible: true })).toHaveCount(0);
  const debts = await rpc<{ role: string; event_id: string }[]>(lou, 'get_my_obligations');
  expect(debts.filter((d) => d.event_id === eventId && d.role === 'guest')).toEqual([]);
});
