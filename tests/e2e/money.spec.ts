// The money set (#256, part of #195): a split between chosen people, paying it back, and the delete block.
// JRN-1 steps 8 and 9, JRN-7 (pay half), JRN-8 step 3. Two people in two browsers in one test.
// Flow IDs: BILL-H1 (split), PAY-H4, PAY-H1, PAY-H2, PAY-H11, PAY-H3, EVT-E14.
// People and events are made on the API (helpers.ts); every money step is done on the screen.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { api, button, field, newEvent, newPerson, rpc, signInAs, type Person } from './helpers';

type Obligation = { id: string; event_id: string; role: string; status: string; amount_cents: number; confirmed_at: string | null };

// The I've paid button has a tick icon, whose glyph starts its accessible name
const paidButton = (page: Page) => page.getByRole('button', { name: /I've paid$/ }).filter({ visible: true });
const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });

async function browserFor(browser: Browser, person: Person) {
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, person);
  return page;
}

/** Hana pays for dinner; Gus and Lou are going. Hana's PayID is saved (a split needs one: payid_required). */
async function dinner(title: string) {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  const lou = await newPerson('Lou Leftout');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  const eventId = await newEvent(hana, `${title} ${Date.now()}`, [gus, lou]);
  return { hana, gus, lou, eventId };
}

// Three browsers and a dozen round trips each: well past the 30-second default on a busy local stack
test.describe.configure({ timeout: 120_000 });

const debtsOn = async (person: Person, eventId: string) =>
  (await rpc<Obligation[]>(person, 'get_my_obligations')).filter((o) => o.event_id === eventId && o.role === 'guest');

test('the payer splits dinner with Gus only: Lou owes nothing; Gus pays, Not received, pays again, Got it', async ({ browser }) => {
  const { hana, gus, lou, eventId } = await dinner('E2E split');

  // BILL-H1 (even split): "/split 90 Dinner" in the chat, then untick Lou on Who's in?
  const host = await browserFor(browser, hana);
  await host.goto(`/event/${eventId}?tab=chat`);
  await field(host, 'Message').fill('/split 90 Dinner');
  await host.getByRole('button', { name: 'Send message' }).filter({ visible: true }).click();
  await expect(visible(host, "Who's in?")).toBeVisible();
  await host.getByRole('button', { name: 'Lou Leftout, in' }).filter({ visible: true }).click();
  await expect(host.getByRole('button', { name: 'Lou Leftout, not in' }).filter({ visible: true })).toBeVisible();
  const made = host.waitForResponse((r) => r.url().includes('/rpc/create_split'));
  await host.getByRole('button', { name: /^Split between 2 · about \$45 each$/ }).filter({ visible: true }).click();
  expect((await made).ok()).toBe(true);
  await expect(visible(host, '$90 · split 2 ways')).toBeVisible();

  // The database made one debt, Gus's; Lou has none (checked on the API, not only the screen)
  expect(await debtsOn(lou, eventId)).toEqual([]);
  const [gusDebt] = await debtsOn(gus, eventId);
  expect(gusDebt).toMatchObject({ status: 'owed', amount_cents: 4500 });

  // Lou sees the card but is told he's not in it, with nothing to pay
  const left = await browserFor(browser, lou);
  await left.goto(`/event/${eventId}?tab=chat`);
  await expect(visible(left, "You're not in this one.")).toBeVisible();
  await expect(left.getByRole('button', { name: /^Pay Hana/ }).filter({ visible: true })).toHaveCount(0);

  // PAY-H4 → PAY-H1: Gus opens his share from the card, sees Hana's PayID and says he's paid
  const guest = await browserFor(browser, gus);
  await guest.goto(`/event/${eventId}?tab=chat`);
  await guest.getByRole('button', { name: 'Pay Hana $45' }).filter({ visible: true }).click();
  await expect(guest).toHaveURL(new RegExp(`/pay/${gusDebt.id}`));
  await expect(visible(guest, hana.email).first()).toBeVisible();
  const reported = guest.waitForResponse((r) => r.url().includes('/rpc/claim_paid'));
  await paidButton(guest).click();
  expect((await reported).ok()).toBe(true);
  await expect(visible(guest, 'Waiting for Hana')).toBeVisible();

  // PAY-H2: Hana sees it under Check your bank on the event's Money tab and says it didn't arrive
  await host.goto(`/event/${eventId}?tab=bills`);
  await expect(visible(host, 'Gus says they paid you $45')).toBeVisible();
  await button(host, 'Not received').click();
  await expect(visible(host, 'Gus will owe this again.')).toBeVisible();
  const disputed = host.waitForResponse((r) => r.url().includes('/rpc/dispute_payment'));
  await button(host, 'Not received').last().click(); // the dialog's button, drawn over the page
  expect((await disputed).ok()).toBe(true);
  await expect(visible(host, 'Gus says they paid you $45')).toHaveCount(0);
  expect((await debtsOn(gus, eventId))[0].status).toBe('disputed');

  // Back to outstanding for Gus: the pay page offers I've paid again
  await guest.reload();
  await expect(paidButton(guest)).toBeVisible();
  const again = guest.waitForResponse((r) => r.url().includes('/rpc/claim_paid'));
  await paidButton(guest).click();
  expect((await again).ok()).toBe(true);

  // PAY-H11: Hana confirms it arrived
  await host.reload();
  await expect(visible(host, 'Gus says they paid you $45')).toBeVisible();
  const confirmed = host.waitForResponse((r) => r.url().includes('/rpc/confirm_received'));
  await button(host, 'Got it').click();
  expect((await confirmed).ok()).toBe(true);
  await expect(visible(host, 'Gus says they paid you $45')).toHaveCount(0);

  // Gus's page says confirmed, and the history has every step in order
  await guest.reload();
  await expect(visible(guest, 'Confirmed')).toBeVisible();
  const history = await api<{ event: string }[]>(`/rest/v1/obligation_events?obligation_id=eq.${gusDebt.id}&select=event&order=created_at`, { as: gus });
  expect(history.map((h) => h.event)).toEqual(['reported', 'disputed', 'reported', 'confirmed']);
});

test('an event with money on it can\'t be deleted: the edit screen says why and nothing is removed', async ({ browser }) => {
  // EVT-E14 (the screen half; the database half is event_delete_money.py, as @wya.test hosts are exempt there in test mode)
  const { hana, gus, eventId } = await dinner('E2E keep');
  await rpc(hana, 'create_split', { p_event_id: eventId, p_description: 'Taxi', p_total_cents: 2000, p_participants: [hana.id, gus.id] });
  expect((await debtsOn(gus, eventId))[0]).toMatchObject({ status: 'owed', amount_cents: 1000 });

  const host = await browserFor(browser, hana);
  let deleteSent = false;
  host.on('request', (r) => {
    if ((r.url().includes('/rpc/delete_event')) || (r.url().includes('/rest/v1/events') && r.method() === 'DELETE')) deleteSent = true;
  });
  await host.goto(`/event/edit/${eventId}`);
  await host.getByRole('button', { name: /Delete event$/ }).filter({ visible: true }).click(); // the name starts with an icon glyph
  await expect(visible(host, "Can't delete this event")).toBeVisible();
  await expect(visible(host, /Cancel its bills and collections first/)).toBeVisible();
  expect(deleteSent).toBe(false);

  // Still there for both of them
  expect(await api<{ id: string }[]>(`/rest/v1/events?id=eq.${eventId}&select=id`, { as: gus })).toHaveLength(1);
});
