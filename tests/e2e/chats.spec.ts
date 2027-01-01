// Chats on a laptop (D7, #326): CHAT-H18 list beside the chat, CHAT-H19 a draft per chat.
import { expect, test } from '@playwright/test';
import { api, button, field, newEvent, newPerson, signInAs } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

test('pick, send, switch and keep a half-typed message, then open the event (CHAT-H18, H19)', async ({ page }) => {
  const host = await newPerson('Hana Host');
  const dinner = await newEvent(host, 'Laptop dinner');
  await newEvent(host, 'Laptop hike');
  await signInAs(page, host);
  await page.goto('/chats');

  await expect(page.getByText('Pick a chat')).toBeVisible();
  await button(page, /^Laptop dinner/).click();
  await field(page, 'Message').fill('See you at seven');
  await button(page, 'Send message').click();
  // In the bubble and in the list's preview
  await expect(page.getByText('See you at seven', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('You: See you at seven')).toBeVisible();
  await expect(page).toHaveURL(/\/chats/);

  await field(page, 'Message').fill('half typed');
  await button(page, /^Laptop hike/).click();
  await expect(field(page, 'Message')).toHaveValue('');
  await expect(page.getByText('See you at seven', { exact: true })).toHaveCount(0);
  await button(page, /^Laptop dinner/).click();
  await expect(field(page, 'Message')).toHaveValue('half typed');

  await button(page, 'Open event').click();
  await expect(page).toHaveURL(new RegExp(`/event/${dinner}`));
});

test('report a message and hide its sender; Show and Hidden people undo it (CHAT-H22, H24, H25)', async ({ page }) => {
  const host = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  const dinner = await newEvent(host, 'Report dinner', [gus]);
  await api('/rest/v1/chat_messages', { as: gus, body: { event_id: dinner, user_id: gus.id, kind: 'text', content: 'Rude words here' } });
  await signInAs(page, host);
  await page.goto('/chats');
  await button(page, /^Report dinner/).click();

  await button(page, 'More for Gus Guest’s message').click();
  await button(page, 'Report message').click();
  await page.getByRole('radio', { name: 'Harassment' }).click();
  await button(page, 'Send report').click();
  await button(page, 'Done').click();
  await expect(page.getByText('You reported a message')).toBeVisible();
  await expect(page.getByText('Rude words here', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Gus: Rude words here/)).toHaveCount(0);

  await button(page, 'Show: You reported a message').click();
  await button(page, 'More for Gus Guest’s message').click();
  await button(page, /^Hide Gus Guest/).click();
  await button(page, 'Hide').click();
  await page.goto('/account');
  await button(page, /Hidden people/).click();
  await button(page, 'Stop hiding Gus Guest').click();
  await expect(page.getByText(/You haven’t hidden anyone/)).toBeVisible();
});
