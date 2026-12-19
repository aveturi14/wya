// You and signing in with a code (J11 #325; Y1, S1): sign out from You, then sign back in with an emailed code.
// Flow rows: ACC-H7, AUTH-H4, AUTH-H10 (docs/flows/account.md, auth.md).
// The local stack has no mail catcher and no send-code function, so the browser is told the code was sent and
// the code check answers with a real session (as tests/e2e/invite.spec.ts does). The account is made through the
// API, which needs a password, but the journey never types it: the way back in is the code.
import { expect, test } from '@playwright/test';
import { api, button, field, newPerson } from './helpers';

test('signs out from You, then signs back in with a code; the web forgets the email on sign-out', async ({ page }) => {
  const person = await newPerson('Cody Code');
  const session = await api<object>('/auth/v1/token?grant_type=password', { body: { email: person.email, password: person.password } });
  const cors = { 'access-control-allow-origin': '*' };
  let sentTo = '';
  await page.route('**/functions/v1/send-code', (route) => {
    sentTo = JSON.parse(route.request().postData() ?? '{}').email;
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"sent":true}' });
  });
  await page.route('**/auth/v1/verify', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(session) }));

  // First visit: the code is the main way in, and "Email me a code" makes or finds the account
  await page.goto('/login');
  await field(page, 'Email').fill(person.email);
  await button(page, 'Email me a code').click();
  await expect(page.getByText(`We sent a code to ${person.email}.`, { exact: false }).filter({ visible: true })).toBeVisible();
  await field(page, 'Code').fill('12345678');
  await button(page, 'Continue').click();
  await expect(page).toHaveURL(/\/home/, { timeout: 45_000 });
  expect(sentTo).toBe(person.email);

  // Y1: You has PayID first and no attendance stats; Sign out asks first
  await page.goto('/account');
  await expect(page.getByText('Get paid by PayID').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Came to')).toHaveCount(0);
  await button(page, 'Sign out').click();
  // The confirm dialog's button has the same name and sits on top, so it's the last match
  await button(page, 'Sign out').last().click();
  await expect(page).toHaveURL(/\/welcome/, { timeout: 20_000 });

  // S1: back on Sign in. Browsers get shared, so signing out on the web forgot the email (phones keep it)
  await button(page, 'I already have an account').click();
  await expect(field(page, 'Email')).toHaveValue('');
  await field(page, 'Email').fill(person.email);
  sentTo = '';
  await button(page, 'Email me a code').click();
  await field(page, 'Code').fill('12345678');
  await button(page, 'Continue').click();
  await expect(page).toHaveURL(/\/home/, { timeout: 45_000 });
  expect(sentTo).toBe(person.email);
});
