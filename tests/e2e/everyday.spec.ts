// Everyday paths that had no test (coverage tables in docs/flows/): coming back to an invite,
// leaving a half-written event, taking back a poll vote, paying from a split card, changing a PayID.
import { expect, test, type Page } from '@playwright/test';
import { api, button, field, newEvent, newPerson, rpc, signInAs, type Person } from './helpers';

const ADDRESS = '7 Test Lane, Sydney'; // newEvent's
const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();

async function hostAndEvent(going: Person[] = []) {
  const host = await newPerson('Hana Host');
  const eventId = await newEvent(host, `E2E everyday ${Date.now()}`, going);
  const code = await rpc<string>(host, 'get_invite_code', { p_event_id: eventId });
  return { host, eventId, code };
}

test('a guest or the host who reopens the invite lands on the event (INV-H3)', async ({ page, browser }) => {
  const gus = await newPerson('Gus Guest');
  const { host, eventId, code } = await hostAndEvent([gus]);
  await signInAs(page, gus);
  await page.goto(`/invite/${code}`);
  await expect(page).toHaveURL(new RegExp(`/event/${eventId}`));
  const hostPage = await browser.newPage();
  await signInAs(hostPage, host);
  await hostPage.goto(`/invite/${code}`);
  await expect(hostPage).toHaveURL(new RegExp(`/event/${eventId}`));
  await hostPage.close();
});

test('someone waiting for approval sees the waiting screen again, with no second use counted (INV-H5)', async ({ page }) => {
  const { host, eventId, code } = await hostAndEvent();
  await rpc(host, 'set_invite_limits', { p_event_id: eventId, p_expires_at: null, p_max_uses: null, p_requires_approval: true });
  const ask = await newPerson('Ash Asking');
  await rpc(ask, 'accept_invite', { p_code: code });
  const uses = () => api<{ uses: number }[]>(`/rest/v1/event_invites?event_id=eq.${eventId}&select=uses`, { as: host });
  const before = await uses();
  await signInAs(page, ask);
  await page.goto(`/invite/${code}`);
  await expect(visible(page, 'Hana will let you know')).toBeVisible();
  await expect(page.getByText(ADDRESS)).toHaveCount(0);
  expect(await uses()).toEqual(before);
});

test('on a used-up link, someone who declined still opens the event, without the address (INV-H6)', async ({ page }) => {
  const nina = await newPerson('Nina Nope');
  const { host, eventId, code } = await hostAndEvent([nina]);
  await api(`/rest/v1/rsvps?event_id=eq.${eventId}&user_id=eq.${nina.id}`, { as: nina, method: 'PATCH', body: { status: 'no' } });
  await rpc(host, 'set_invite_limits', { p_event_id: eventId, p_expires_at: null, p_max_uses: 1, p_requires_approval: false });
  await signInAs(page, nina);
  await page.goto(`/invite/${code}`);
  await expect(page).toHaveURL(new RegExp(`/event/${eventId}`));
  await expect(button(page, /Change your answer/)).toBeVisible();
  await expect(page.getByText(ADDRESS)).toHaveCount(0);
});

test('a guest signed out on a used-up link signs in and gets to the event (INV-H7)', async ({ page }) => {
  const gus = await newPerson('Gus Guest');
  const { host, eventId, code } = await hostAndEvent([gus]);
  await rpc(host, 'set_invite_limits', { p_event_id: eventId, p_expires_at: null, p_max_uses: 1, p_requires_approval: false });
  await page.goto(`/invite/${code}`);
  await expect(visible(page, 'This invite is used up')).toBeVisible();
  await button(page, "I'm already on it: sign in").click();
  await button(page, 'Set a password? Use it instead').click();
  await field(page, 'Password').fill(gus.password);
  await field(page, 'Email').fill(gus.email);
  await button(page, 'Sign in').click();
  await expect(page).toHaveURL(new RegExp(`/event/${eventId}`), { timeout: 30_000 });
  await expect(visible(page, ADDRESS)).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a half-written event is still there after looking at another tab (CRT-H5)', async ({ page }) => {
    await signInAs(page, await newPerson('Hana Host'));
    await button(page, /Create event/).click();
    await field(page, "What's it called?").fill('Half a picnic');
    await field(page, 'Where').fill('42 Test Street');
    await page.getByRole('tab', { name: /Chats/ }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/chats/);
    await button(page, /Create event/).click();
    await expect(field(page, "What's it called?")).toHaveValue('Half a picnic');
    await expect(field(page, 'Where')).toHaveValue('42 Test Street');
  });
});

test('tapping your own poll pick again takes the vote back (CHAT-H10)', async ({ page }) => {
  const { host, eventId } = await hostAndEvent();
  await rpc(host, 'create_poll', { p_event_id: eventId, p_question: 'Where to eat?', p_options: ['Pizza', 'Sushi'], p_multi: false });
  await signInAs(page, host);
  await page.goto(`/event/${eventId}?tab=chat`);
  const pizza = (votes: string) => page.getByRole('radio', { name: `Pizza, ${votes}` }).filter({ visible: true });
  await pizza('0 votes').click();
  await expect(pizza('1 vote')).toBeChecked();
  await pizza('1 vote').click();
  await expect(pizza('0 votes')).not.toBeChecked();
});

test('the person who owes taps Pay on a split card and reaches the pay page (CHAT-H11)', async ({ page }) => {
  const gus = await newPerson('Gus Guest');
  const { host, eventId } = await hostAndEvent([gus]);
  await rpc(host, 'set_payid', { p_value: host.email });
  await rpc(host, 'create_split', { p_event_id: eventId, p_description: 'Dinner', p_total_cents: 4000, p_participants: [host.id, gus.id] });
  await signInAs(page, gus);
  await page.goto(`/event/${eventId}?tab=chat`);
  await page.getByRole('button', { name: /Pay Hana \$20/ }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/pay\//);
  await expect(visible(page, host.email)).toBeVisible();
});

test('changing a PayID replaces the old one (ACC-H10)', async ({ page }) => {
  const pat = await newPerson('Pat Payid');
  await rpc(pat, 'set_payid', { p_value: pat.email });
  await signInAs(page, pat);
  await page.goto('/account');
  await visible(page, 'Get paid by PayID').click();
  await button(page, 'Change').click();
  const next = `new-${pat.email}`;
  await field(page, 'Your PayID').fill(next);
  const saved = page.waitForResponse((r) => r.url().includes('/rpc/set_payid'));
  await button(page, 'Save').click();
  expect((await saved).ok()).toBe(true);
  const stored = await api<{ value: string }[]>('/rest/v1/payment_methods?provider=eq.payid&select=value', { as: pat });
  expect(stored).toEqual([{ value: next }]);
  await page.reload();
  await expect(visible(page, next)).toBeVisible();
});
