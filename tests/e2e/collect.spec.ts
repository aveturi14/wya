// A collection link opened signed out (JRN-6): preview, make an account, ask to join, the organiser lets them in.
// Flow IDs: COL-H3 (link works signed out), AUTH-H6 (sign up and back to the link), COL-H4 (request, then approve).
// The organiser and the collection are made on the API (helpers.ts); the newcomer does everything on the screen.
import { expect, test, type Page } from '@playwright/test';
import { button, newEvent, newPerson, register, rpc, signInAs, uniqueEmail } from './helpers';

test.describe.configure({ timeout: 120_000 }); // two browsers, sign-up and a realtime update

const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });

test('a stranger opens a collection link signed out, asks to join, and the organiser lets them in', async ({ browser }) => {
  const olive = await newPerson('Olive Organiser');
  await rpc(olive, 'set_payid', { p_value: olive.email });
  const title = `E2E boat trip ${Date.now()}`;
  const collectionId = await rpc<string>(olive, 'create_standalone_collection', {
    p_title: title, p_per_person_cents: 2500, p_min_people: 2, p_deadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    p_max_people: null, p_target_cents: null, p_merchant_note: null,
  });
  const { link_code: code } = await rpc<{ link_code: string }>(olive, 'get_collection', { p_id: collectionId });

  // COL-H3: signed out, the link shows what it is and what it costs; the preview names nobody's email or PayID
  const page = await (await browser.newContext()).newPage();
  // Realtime frames are [joinRef, ref, topic, event, payload]. The link page can join its channel more than once while it
  // settles, so track the latest join and wait for that channel's "Subscribed to PostgreSQL" before the organiser acts:
  // the join reply comes earlier, and on CI's slower runner a change landing in between was never pushed.
  let lastJoin = '';
  const listening = new Set<string>();
  const frame = (data: unknown) => { try { const m = JSON.parse(String(data)); return Array.isArray(m) ? m : []; } catch { return []; } };
  page.on('websocket', (ws) => {
    ws.on('framesent', (f) => { const [, , topic, event] = frame(f.payload); if (event === 'phx_join' && String(topic).includes('collect-link:')) lastJoin = topic; });
    ws.on('framereceived', (f) => {
      const [, , topic, event, payload] = frame(f.payload);
      if (event === 'system' && payload?.extension === 'postgres_changes' && payload?.status === 'ok') listening.add(topic);
    });
  });
  const preview = page.waitForResponse((r) => r.url().includes('/rpc/get_collection_preview'));
  await page.goto(`/c/${code}`);
  const body = await (await preview).text();
  expect(body).toContain(title);
  expect(body).not.toContain(olive.email);
  await expect(visible(page, title).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /I'm in, \$25$/ }).filter({ visible: true })).toBeVisible();

  // AUTH-H6: make an account from the link, and land back on it. A laptop-sized window has "Sign in" in the top
  // bar (M2): it only signs in, so nothing is asked until "I'm in" is tapped (COL-H4)
  const asks: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/rpc/request_to_join')) asks.push(r.url()); });
  await button(page, 'Sign in').click();
  await register(page, 'Sid Stranger', uniqueEmail('stranger'));
  await expect(page).toHaveURL(new RegExp(`/c/${code}$`));
  const imIn = page.getByRole('button', { name: /I'm in, \$25$/ }).filter({ visible: true });
  await expect(imIn).toBeVisible();
  expect(asks).toEqual([]);
  const asked = page.waitForResponse((r) => r.url().includes('/rpc/request_to_join'), { timeout: 30_000 });
  await imIn.click();
  expect((await asked).ok()).toBe(true);
  await expect(visible(page, 'Waiting for Olive to let you in. You don\'t owe anything until then.')).toBeVisible();

  // Nobody owes anything yet: the organiser sees a request, not a person in
  const before = await rpc<{ people: unknown[]; requests: { name: string }[] }>(olive, 'get_collection', { p_id: collectionId });
  expect(before.people).toEqual([]);
  expect(before.requests.map((r) => r.name)).toEqual(['Sid Stranger']);

  await expect.poll(() => lastJoin !== '' && listening.has(lastJoin), { timeout: 20_000 }).toBe(true);
  // The organiser lets Sid in from the collection page
  const org = await (await browser.newContext()).newPage();
  await signInAs(org, olive);
  await org.goto(`/collect/${collectionId}`);
  await expect(visible(org, 'Asking to join · 1')).toBeVisible();
  await expect(visible(org, 'Sid Stranger').first()).toBeVisible();
  const approved = org.waitForResponse((r) => r.url().includes('/rpc/approve_request'));
  await org.getByRole('button', { name: /Let in$/ }).filter({ visible: true }).click(); // the name starts with an icon glyph
  expect((await approved).ok()).toBe(true);
  await expect(visible(org, 'Asking to join · 1')).toHaveCount(0);

  // Now Sid owes his share, and his link page says he's in without a reload (COL-H16: the link page's Realtime subscription on his request)
  const after = await rpc<{ people: { name: string; amount_cents: number; state: string }[] }>(olive, 'get_collection', { p_id: collectionId });
  expect(after.people).toEqual([expect.objectContaining({ name: 'Sid Stranger', amount_cents: 2500, state: 'in' })]);
  await expect(visible(page, "You're in.")).toBeVisible({ timeout: 20_000 });
  await button(page, 'Open the collection').click();
  await expect(page).toHaveURL(new RegExp(`/collect/${collectionId}`));
});

// COL-H5 (pay), PAY-H1 and PAY-H11 for a collect share, COL-H7 (book): the end of JRN-6, with the people made on the API
test('a person let in pays the organiser by PayID; the organiser confirms, then books it', async ({ browser }) => {
  const olive = await newPerson('Olive Organiser');
  await rpc(olive, 'set_payid', { p_value: olive.email });
  const collectionId = await rpc<string>(olive, 'create_standalone_collection', {
    p_title: `E2E pay ${Date.now()}`, p_per_person_cents: 3000, p_min_people: 1, p_deadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    p_max_people: null, p_target_cents: null, p_merchant_note: null,
  });
  const { link_code: code } = await rpc<{ link_code: string }>(olive, 'get_collection', { p_id: collectionId });
  const sid = await newPerson('Sid Stranger');
  await rpc(sid, 'request_to_join', { p_code: code });
  await rpc(olive, 'approve_request', { p_collection_id: collectionId, p_user_id: sid.id });

  // Sid: the collection page offers Pay, the pay page shows Olive's PayID and the warning, and I've paid goes through
  const sidPage = await (await browser.newContext()).newPage();
  await signInAs(sidPage, sid);
  await sidPage.goto(`/collect/${collectionId}`);
  await sidPage.getByRole('button', { name: /Pay Olive \$30$/ }).filter({ visible: true }).click();
  await expect(visible(sidPage, olive.email).first()).toBeVisible();
  await expect(visible(sidPage, /If it doesn't, don't pay\./)).toBeVisible();
  const reported = sidPage.waitForResponse((r) => r.url().includes('/rpc/claim_paid'));
  await sidPage.getByRole('button', { name: /I've paid Olive$/ }).filter({ visible: true }).click();
  expect((await reported).ok()).toBe(true);
  await expect(visible(sidPage, 'Waiting for Olive')).toBeVisible();

  // Olive: the row says he's paid; Got it confirms; one confirmed meets the minimum of one
  const org = await (await browser.newContext()).newPage();
  await signInAs(org, olive);
  await org.goto(`/collect/${collectionId}`);
  await expect(visible(org, /Says they've paid/).first()).toBeVisible();
  const confirmed = org.waitForResponse((r) => r.url().includes('/rpc/confirm_received'));
  await org.getByRole('button', { name: /Got it$/ }).filter({ visible: true }).click(); // the name starts with an icon glyph
  expect((await confirmed).ok()).toBe(true);
  await expect(visible(org, /Paid · confirmed/).first()).toBeVisible();

  const booked = org.waitForResponse((r) => r.url().includes('/rpc/mark_booked'));
  const bookButton = org.getByRole('button', { name: /Mark as booked$/ }).filter({ visible: true });
  await bookButton.click();
  await bookButton.last().click(); // the dialog's button, drawn over the page
  expect((await booked).ok()).toBe(true);
  expect((await rpc<{ status: string }>(olive, 'get_collection', { p_id: collectionId })).status).toBe('booked');

  // Sid's own page now says Olive got it
  await sidPage.goto(`/collect/${collectionId}`);
  await expect(visible(sidPage, /Olive got your \$30/).first()).toBeVisible();
});

// COL-H24, COL-H23, COL-H14, PAY-E9: a refund asked for on the screen, answered from Home, and seen by the person who asked
test('someone asks for their money back; the organiser says no from Home, and they see the answer', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  const eventId = await newEvent(hana, `E2E ski ${Date.now()}`, [gus]);
  const collectionId = await rpc<string>(hana, 'create_collection', {
    p_event_id: eventId, p_title: 'Lift passes', p_per_person_cents: 6000, p_min_people: 1, p_deadline: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    p_max_people: null, p_target_cents: null, p_merchant_note: null,
  });
  const share = await rpc<string>(gus, 'join_collection', { p_id: collectionId });
  await rpc(gus, 'claim_paid', { p_obligation_id: share });

  const gusPage = await (await browser.newContext()).newPage();
  await signInAs(gusPage, gus);
  await gusPage.goto(`/collect/${collectionId}`);
  const ask = button(gusPage, 'Ask for a refund');
  await ask.click();
  await ask.last().click(); // the dialog's button, drawn over the page
  await expect(visible(gusPage, 'You asked Hana for your $60 back.')).toBeVisible();

  const org = await (await browser.newContext()).newPage();
  await signInAs(org, hana);
  await visible(org, 'Gus asked for $60 back').click(); // the whole row is the button
  await expect(visible(org, 'Gus asked for $60.00 back')).toBeVisible(); // the sheet, opened by itself
  await expect(button(org, 'Not received')).toBeVisible(); // Hana never confirmed it
  await button(org, 'No refund').click();
  await expect(visible(org, /This also marks Gus's \$60 as arrived/)).toBeVisible(); // over the sheet, not behind it
  const refused = org.waitForResponse((r) => r.url().includes('/rpc/refuse_refund'));
  await button(org, 'No refund').last().click();
  expect((await refused).ok()).toBe(true);
  await expect(visible(org, 'Paid · confirmed · no refund')).toBeVisible();
  await expect(visible(org, 'Gus asked for $60.00 back')).toHaveCount(0);

  await expect(visible(gusPage, 'Hana said no refund.')).toBeVisible(); // live, without a reload
  await expect(button(gusPage, 'Ask for a refund')).toHaveCount(0);
  await gusPage.goto(`/pay/${share}`);
  await expect(visible(gusPage, 'No refund')).toBeVisible();
});

// COL-E26: no PayID yet, so "Ask for money" asks for one first
test('Ask for money on an event asks the host to add a PayID first', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  const eventId = await newEvent(hana, `E2E nopayid ${Date.now()}`);
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, hana);
  await page.goto(`/event/${eventId}?tab=bills`);
  await page.getByRole('button', { name: /Ask for money$/ }).filter({ visible: true }).click();
  await expect(visible(page, "First, add your PayID. That's where everyone sends their share.")).toBeVisible();
});

// J10 (#324): the host asks for a deposit on the screen, a guest pays it, the host checks
test('host asks for a deposit, guest pays, host checks it on the Money tab', async ({ browser }) => {
  const hana = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  await rpc(hana, 'set_payid', { p_value: hana.email });
  const eventId = await newEvent(hana, `E2E deposit ${Date.now()}`, [gus]);
  const open = async (p: typeof hana) => {
    const page = await (await browser.newContext()).newPage();
    await signInAs(page, p);
    await page.goto(`/event/${eventId}?tab=bills`);
    return page;
  };

  const host = await open(hana);
  await host.getByRole('button', { name: /Ask for money$/ }).filter({ visible: true }).click();
  await host.getByLabel('For', { exact: true }).filter({ visible: true }).fill('Deposit for the table');
  await host.getByLabel('Each', { exact: true }).filter({ visible: true }).fill('20');
  const made = host.waitForResponse((r) => r.url().includes('/rpc/create_collection'));
  await host.getByRole('button', { name: 'Ask 1 person for $20.00' }).filter({ visible: true }).click();
  expect((await made).ok()).toBe(true);
  await expect(host).toHaveURL(/\/collect\//);

  const guest = await open(gus);
  await guest.getByRole('button', { name: /Pay \$20$/ }).filter({ visible: true }).click();
  await expect(guest).toHaveURL(/\/pay\//);
  const reported = guest.waitForResponse((r) => r.url().includes('/rpc/claim_paid'));
  await guest.getByRole('button', { name: /I've paid Hana$/ }).filter({ visible: true }).click();
  expect((await reported).ok()).toBe(true);

  await host.goto(`/event/${eventId}?tab=bills`);
  await expect(visible(host, 'Gus says they paid')).toBeVisible();
  await host.getByRole('button', { name: "Check Gus's payment" }).filter({ visible: true }).click();
  const confirmed = host.waitForResponse((r) => r.url().includes('/rpc/confirm_received'));
  await host.getByRole('button', { name: /Got it$/ }).filter({ visible: true }).click();
  expect((await confirmed).ok()).toBe(true);
  await host.goto(`/event/${eventId}?tab=bills`);
  await expect(visible(host, 'Gus paid')).toBeVisible();
});

test('on a phone, the amount box stays clear of the Due button beside it', async ({ browser }) => {
  const olive = await newPerson('Olive Organiser');
  await rpc(olive, 'set_payid', { p_value: olive.email });
  const page = await (await browser.newContext({ viewport: { width: 320, height: 568 } })).newPage();
  await signInAs(page, olive);
  await page.goto('/money');
  await page.getByRole('button', { name: /Ask for money$/ }).filter({ visible: true }).click();
  const each = (await page.getByLabel('Each', { exact: true }).boundingBox())!;
  const due = (await page.getByRole('button', { name: /^Due / }).boundingBox())!;
  expect(each.x + each.width).toBeLessThanOrEqual(due.x);
});
