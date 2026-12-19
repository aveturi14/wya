// The invite, answer first (J2 #316; G1 to G4, D1 on the laptop-sized default window): a signed-out visitor
// chooses I'm in, saves it with a name, an email and a code, and lands on the event with the address.
// Flow rows: INV-H1, INV-H2, AUTH-H4 (invite route), docs/flows/invite.md and auth.md.
// The local stack has no mail catcher and no send-code function, so the browser is told the code was sent
// and the code check answers with a real session for an account made through the API. Everything after the
// session (accept_invite, saving the answer, the address rule) runs against the real database.
import { expect, test } from '@playwright/test';
import { api, button, field, newPerson, SEED_ADDRESS, SEED_EVENT, signInAs } from './helpers';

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

test("a signed-out visitor who answers Can't go is not given the address", async ({ page }) => {
  // Declining still goes through the same save (the no-account decline is J3's); the access rule holds
  const guest = await newPerson('Nora Nope');
  const session = await api<object>('/auth/v1/token?grant_type=password', { body: { email: guest.email, password: guest.password } });
  const cors = { 'access-control-allow-origin': '*' };
  await page.route('**/functions/v1/send-code', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true}' }));
  await page.route('**/auth/v1/verify', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(session) }));
  await page.goto('/invite/seedinvite');
  await button(page, "Can't go").click();
  await field(page, 'Your name').fill('Nora Nope');
  await field(page, 'Email').fill(guest.email);
  await button(page, 'Email me a code').click();
  await field(page, '8-digit code').fill('12345678');
  await expect(page).toHaveURL(new RegExp(`/event/${SEED_EVENT}`), { timeout: 20_000 });
  await expect(page.getByRole('button', { name: /Can't go/ }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(SEED_ADDRESS)).toHaveCount(0);
  await expect(page.getByText('see you there!')).toHaveCount(0);
});
