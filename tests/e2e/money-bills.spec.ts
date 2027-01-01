// Typed bills (no photo, so no receipt reader): the draft is saved on the API, everything after is on the screen (#256).
// Flow IDs: BILL-E32 (nobody else on the bill), BILL-E41 (cancelled bill page), BILL-H11 and BILL-E40 (claim, confirm, lock; a $0 share), JRN-1 steps 8-9.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { api, button, newEvent, newPerson, rpc, signInAs, type Person } from './helpers';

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
  await button(guest, 'Confirm my items').click();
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
  await expect(button(left, 'Confirm my items')).toHaveCount(0);
  await expect(left.getByRole('button', { name: /Pay Hana/ }).filter({ visible: true })).toHaveCount(0);
  const debts = await rpc<{ role: string; event_id: string }[]>(lou, 'get_my_obligations');
  expect(debts.filter((d) => d.event_id === eventId && d.role === 'guest')).toEqual([]);
});

test('fixing a sent bill\'s line with no name says "Almost" and saves nothing (BILL-E38)', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  const eventId = await newEvent(hana, `E2E edit ${Date.now()}`, [gus]);
  const billId = await draftBill(hana, eventId);
  await rpc(hana, 'send_receipt', { p_receipt_id: billId });

  const page = await open(browser, hana);
  await page.goto(`/receipt/${billId}`);
  await page.getByRole('button', { name: /Edit the bill$/ }).filter({ visible: true }).click(); // the name starts with an icon glyph
  await page.getByRole('button', { name: 'Pasta, $30.00' }).filter({ visible: true }).click();
  await page.getByLabel('Item').filter({ visible: true }).fill('');
  await button(page, 'Save').click();
  await expect(visible(page, 'A line needs a name and an amount.')).toBeVisible();
  const lines = await rpc<{ lines: { name: string }[] }>(hana, 'get_receipt', { p_receipt_id: billId });
  expect(lines.lines.map((l) => l.name)).toEqual(['Pasta', 'Pizza']);
});

test('a guest who is going starts a bill from the Money tab (BILL-H12), a Maybe is not offered it, someone who declined is refused; someone asking to join gets no Money tab and the RPCs refuse (BILL-E29)', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  const mia = await newPerson('Mia Maybe');
  const noah = await newPerson('Noah Cantgo');
  const rita = await newPerson('Rita Requested');
  const gus = await newPerson('Gus Going');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  for (const p of [mia, noah, rita]) await rpc(p, 'set_payid', { p_value: p.email });
  const eventId = await newEvent(hana, `E2E roles ${Date.now()}`, [mia, noah, gus]);
  await api(`/rest/v1/rsvps?event_id=eq.${eventId}&user_id=eq.${mia.id}`, { as: mia, method: 'PATCH', body: { status: 'maybe' } });
  await api(`/rest/v1/rsvps?event_id=eq.${eventId}&user_id=eq.${noah.id}`, { as: noah, method: 'PATCH', body: { status: 'no' } });

  // BILL-H12 (decision 18): Gus, going, types a bill in from the event's Money tab and lands on the draft.
  // Mia (Maybe) isn't offered it. Noah (Can't go) is off the event's bills, so the database refuses him (#518)
  const gusPage = await open(browser, gus);
  await gusPage.goto(`/event/${eventId}?tab=bills`);
  await gusPage.getByRole('button', { name: /Ask for money$/ }).filter({ visible: true }).click();
  await gusPage.getByRole('button', { name: /Type it in$/ }).filter({ visible: true }).click();
  await expect(gusPage).toHaveURL(/\/receipt\//);
  const miaPage = await open(browser, mia);
  await miaPage.goto(`/event/${eventId}?tab=bills`);
  await expect(visible(miaPage, 'No bills yet')).toBeVisible();
  await expect(miaPage.getByRole('button', { name: /Ask for money$/ }).filter({ visible: true })).toHaveCount(0);
  await expect(rpc(noah, 'create_receipt', { p_event_id: eventId, p_description: 'Taxi' })).rejects.toThrow(/42501|Only people on this event/);

  // BILL-E29: Rita opened a link that needs approval, so she's only asking
  await rpc(hana, 'set_invite_limits', { p_event_id: eventId, p_expires_at: null, p_max_uses: null, p_requires_approval: true });
  const code = await rpc<string>(hana, 'get_invite_code', { p_event_id: eventId });
  await rpc(rita, 'accept_invite', { p_code: code });
  const [{ status }] = await api<{ status: string }[]>(`/rest/v1/rsvps?event_id=eq.${eventId}&user_id=eq.${rita.id}&select=status`, { as: rita });
  expect(status).toBe('requested');

  const ritaPage = await open(browser, rita);
  await ritaPage.goto(`/event/${eventId}?tab=bills`);
  await expect(visible(ritaPage, 'Waiting to be let in')).toBeVisible(); // a requested guest can't read the event at all
  await expect(ritaPage.getByRole('button', { name: /^Money$/ }).filter({ visible: true })).toHaveCount(0);
  await expect(visible(ritaPage, 'Ask for money')).toHaveCount(0);
  await expect(rpc(rita, 'create_receipt', { p_event_id: eventId, p_description: 'Sneaky' })).rejects.toThrow(/42501|Only people going/);
});
