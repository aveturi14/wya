// The invite, answer first (J2 #316; G1 to G4, D1 on the laptop-sized default window): a signed-out visitor
// chooses I'm in, saves it with a name, an email and a code, and lands on the event with the address.
// Flow rows: INV-H1, INV-H2, AUTH-H4 (invite route), docs/flows/invite.md and auth.md.
// The local stack has no mail catcher and no send-code function, so the browser is told the code was sent
// and the code check answers with a real session for an account made through the API. Everything after the
// session (accept_invite, saving the answer, the address rule) runs against the real database.
import { expect, test } from '@playwright/test';
import { api, button, field, newEvent, newPerson, rpc, SEED_ADDRESS, SEED_EVENT, signInAs } from './helpers';

test('a signed-out visitor answers first, saves it with a code, and lands on the event with the address', async ({ page }) => {
  const guest = await newPerson('Alex Rivera');
  const session = await api<object>('/auth/v1/token?grant_type=password', { body: { email: guest.email, password: guest.password } });
  const cors = { 'access-control-allow-origin': '*' };
  await page.route('**/functions/v1/send-code', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true}' }));
  await page.route('**/auth/v1/verify', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(session) }));

  // What the app asks the database for, in order, so "accepted before answered" is checked on the wire
  const calls: string[] = [];
  let saved = '';
  page.on('request', (r) => {
    if (r.url().includes('/rpc/accept_invite')) calls.push('accept_invite');
    if (r.url().includes('/rest/v1/rsvps') && r.method() === 'PATCH') { calls.push('save answer'); saved = r.postData() ?? ''; }
  });

  await page.goto('/invite/seedinvite');
  // G1: the answers come first, and nothing is asked or joined yet
  await expect(button(page, "I'm in")).toBeVisible();
  await expect(button(page, 'Maybe')).toBeVisible();
  await expect(button(page, "Can't go")).toBeVisible();
  // V1: who it's from, and the address line under the answers
  await expect(page.getByText('invited you')).toBeVisible();
  await expect(page.getByText("The address shows once you're in.")).toBeVisible();
  await expect(field(page, 'Your name')).toHaveCount(0);
  await expect(page.getByText(SEED_ADDRESS)).toHaveCount(0);

  // G2: the chosen answer opens "Save your answer"
  await button(page, "I'm in").click();
  await expect(page.getByText(/Save your/).filter({ visible: true })).toBeVisible();
  await field(page, 'Your name').fill('Alex Rivera');
  await field(page, 'Email').fill(guest.email);
  await button(page, 'Email me a code').click();

  // G3: the code goes to the same address; all eight digits at once, as autofill does
  await expect(page.getByText(guest.email).filter({ visible: true })).toBeVisible();
  expect(calls).toEqual([]); // still signed out: nothing joined, nothing saved
  await expect(button(page, 'Confirm')).toHaveCount(0); // the eighth digit is the button
  await field(page, '8-digit code').fill('12345678');

  // G4: the event, already answered, with the address and the celebration
  await expect(page).toHaveURL(new RegExp(`/event/${SEED_EVENT}`), { timeout: 20_000 });
  await expect(page.getByText(SEED_ADDRESS).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /You're in/ }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('see you there!')).toBeVisible({ timeout: 10_000 });
  expect(calls).toEqual(['accept_invite', 'save answer']);
  expect(JSON.parse(saved)).toEqual({ status: 'yes' });
  await expect(page).not.toHaveURL(/welcome=/);
  await page.reload();
  await expect(page.getByText(SEED_ADDRESS).first()).toBeVisible();
  await expect(page.getByText('see you there!')).toHaveCount(0);
});

test('someone already signed in answers the invite with one tap', async ({ page }) => {
  const guest = await newPerson('Sam Signedin');
  await signInAs(page, guest);
  await page.goto('/invite/seedinvite');
  // Joined, but not answered: the invite waits for the tap instead of opening the event
  await expect(button(page, "I'm in")).toBeVisible();
  await expect(field(page, 'Your name')).toHaveCount(0);
  const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/rsvps') && r.request().method() === 'PATCH');
  await button(page, "I'm in").click();
  expect((await saved).ok()).toBe(true);
  await expect(page).toHaveURL(new RegExp(`/event/${SEED_EVENT}`), { timeout: 20_000 });
  await expect(page.getByText(SEED_ADDRESS).first()).toBeVisible();
});

test("Can't go needs no account: the host sees the decline, marked, and nothing unlocks (J3, INV-H13)", async ({ page, browser }) => {
  const host = await newPerson('Hana Host');
  const eventId = await newEvent(host, 'Decline test dinner');
  const code = await rpc<string>(host, 'get_invite_code', { p_event_id: eventId });
  const calls: string[] = [];
  page.on('request', (r) => {
    if (/\/rpc\/(accept_invite|decline_invite)|\/functions\/v1\/send-code|\/rest\/v1\/rsvps/.test(r.url())) calls.push(new URL(r.url()).pathname.split('/').pop() ?? '');
  });

  await page.goto(`/invite/${code}`);
  await button(page, "Can't go").click();
  // G5: two optional fields and Send; no email, no code
  await expect(page.getByText(/No account needed/).filter({ visible: true })).toBeVisible();
  await expect(field(page, 'Email')).toHaveCount(0);
  await field(page, 'Your name').fill('Pat');
  await field(page, 'A note').fill('Have fun! Next time.');
  const sent = page.waitForResponse((r) => r.url().includes('/rpc/decline_invite'));
  await button(page, 'Send').click();
  expect((await sent).ok()).toBe(true);
  // G6: the confirmation; the address and the guest list stay hidden
  await expect(page.getByText("Hana knows you can't make it").filter({ visible: true })).toBeVisible();
  await expect(button(page, "I'm in after all")).toBeVisible();
  await expect(page.getByText('7 Test Lane, Sydney')).toHaveCount(0);
  expect(calls).toEqual(['decline_invite']);

  // H6: the host's list shows it under Can't make it, in italics with a "no account" tag
  const hostPage = await browser.newPage();
  await signInAs(hostPage, host);
  await hostPage.goto(`/event/${eventId}`);
  await hostPage.getByLabel(/Open the guest list/).filter({ visible: true }).first().click();
  await expect(hostPage.getByText("Can't make it · 1").filter({ visible: true })).toBeVisible();
  await expect(hostPage.getByText('Pat').filter({ visible: true })).toBeVisible();
  await expect(hostPage.getByText('no account').filter({ visible: true })).toBeVisible();
  await expect(hostPage.getByText('"Have fun! Next time."').filter({ visible: true })).toBeVisible();
  await hostPage.close();
});
