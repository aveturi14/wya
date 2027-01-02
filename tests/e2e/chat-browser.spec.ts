// The chat in a phone browser (#597): where it opens, a dropped connection, long words, the message box and a failed load.
import { expect, test, type Locator, type Page, type WebSocketRoute } from '@playwright/test';
import { api, button, field, newEvent, newPerson, rpc, signInAs, type Person } from './helpers';

test.use({ viewport: { width: 390, height: 740 } });
test.setTimeout(90_000);

const say = (as: Person, eventId: string, content: string) =>
  api('/rest/v1/chat_messages', { as, body: { event_id: eventId, user_id: as.id, kind: 'text', content } });
const text = (page: Page, value: string) => page.getByText(value, { exact: true }).filter({ visible: true });
/** The chat's scrolling box, found from something in it: how far it is from the newest message, and from its sides. */
const scroller = <T>(inside: Locator, read: string) => inside.evaluate((el, code) => {
  let node = el.parentElement!;
  while (!/auto|scroll/.test(getComputedStyle(node).overflowY)) node = node.parentElement!;
  return new Function('n', `return ${code}`)(node);
}, read) as Promise<T>;
const fromBottom = (inside: Locator) => scroller<number>(inside, 'Math.round(n.scrollHeight - n.scrollTop - n.clientHeight)');

async function openChat(page: Page, title: string) {
  const host = await newPerson('Hana Host');
  const gus = await newPerson('Gus Guest');
  const id = await newEvent(host, title, [gus]);
  const open = async () => {
    await signInAs(page, host);
    await page.goto(`/event/${id}?tab=chat`);
  };
  return { host, gus, id, open };
}

test('opens at the newest message under polls and bills, and leaves you alone when you have scrolled up', async ({ page }) => {
  const { host, gus, id, open } = await openChat(page, 'Card chat');
  await rpc(host, 'set_payid', { p_value: host.email });
  await say(gus, id, 'Very first message');
  for (let i = 1; i <= 6; i++) {
    await rpc(host, 'create_poll', { p_event_id: id, p_question: `Poll ${i}?`, p_options: ['Pizza', 'Sushi', 'Tacos', 'Pho'], p_multi: false });
    await rpc(host, 'create_split', { p_event_id: id, p_description: `Bill ${i}`, p_total_cents: 4000, p_participants: [host.id, gus.id] });
  }
  await say(gus, id, 'Newest message');
  await open();
  const newest = text(page, 'Newest message');
  await expect(text(page, 'Poll 6?')).toBeAttached();
  await expect(async () => expect(await fromBottom(newest)).toBeLessThan(4)).toPass();
  // A fresh local stack can miss the first live inserts: keep saying something until one shows
  await expect(async () => {
    await say(gus, id, 'Are you there?');
    await expect(text(page, 'Are you there?').first()).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expect(async () => expect(await fromBottom(newest)).toBeLessThan(4)).toPass();

  // Scrolled up to read: a new arrival must not pull you down
  await newest.hover();
  await page.mouse.wheel(0, -900);
  await expect(async () => expect(await fromBottom(newest)).toBeGreaterThan(600)).toPass();
  const before = await scroller<number>(newest, 'n.scrollTop');
  await say(gus, id, 'Arrived while reading');
  await expect(text(page, 'Arrived while reading')).toBeAttached();
  await page.waitForTimeout(1000); // nothing should happen, so there is nothing to wait on
  expect(Math.abs(await scroller<number>(newest, 'n.scrollTop') - before)).toBeLessThan(4);
});

test('a message sent while the live connection was down shows once it is back', async ({ page }) => {
  const live: WebSocketRoute[] = [];
  let down = false;
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, (ws) => {
    if (down) { ws.close(); return; }
    ws.connectToServer();
    live.push(ws);
  });
  const { gus, id, open } = await openChat(page, 'Offline chat');
  await say(gus, id, 'Before');
  await open();
  await expect(text(page, 'Before')).toBeVisible();
  await page.waitForTimeout(3000); // let the subscription settle (docs/TESTING.md, realtime in e2e)
  down = true;
  await Promise.all(live.splice(0).map((ws) => ws.close()));
  await say(gus, id, 'Sent while you were away');
  await page.waitForTimeout(1000);
  await expect(text(page, 'Sent while you were away')).toHaveCount(0);
  down = false;
  await expect(text(page, 'Sent while you were away')).toBeVisible({ timeout: 30_000 });
  await expect(text(page, 'Before')).toHaveCount(1);
});

test('a long link and a long word wrap inside the screen', async ({ page }) => {
  const { gus, id, open } = await openChat(page, 'Long chat');
  const link = `https://example.com/${'a'.repeat(300)}`;
  await say(gus, id, link);
  await say(gus, id, 'z'.repeat(200));
  await say(gus, id, 'Last one');
  await open();
  await expect(text(page, 'Last one')).toBeVisible();
  for (const word of [link, 'z'.repeat(200)]) {
    const box = (await text(page, word).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
  expect(await scroller<number>(text(page, 'Last one'), 'n.scrollWidth - n.clientWidth')).toBeLessThanOrEqual(0);
});

test('the message box grows with its text up to a limit and shrinks after sending', async ({ page }) => {
  const { open } = await openChat(page, 'Box chat');
  await open();
  const box = field(page, 'Message');
  const height = async () => Math.round((await box.boundingBox())!.height);
  await box.fill('one');
  const single = await height();
  await box.fill('one\ntwo\nthree');
  await expect(async () => expect(await height()).toBeGreaterThan(single + 30)).toPass();
  expect(await box.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  await box.fill('line\n'.repeat(20));
  await expect(async () => expect(await height()).toBe(120)).toPass();
  await button(page, 'Send message').click();
  await expect(box).toHaveValue('');
  await expect(async () => expect(await height()).toBe(single)).toPass();
});

test('a chat that fails to load says so and can try again', async ({ page }) => {
  const { gus, id, open } = await openChat(page, 'Broken chat');
  await say(gus, id, 'Hello there');
  await page.route(/\/rest\/v1\/chat_messages\?/, (route) => route.fulfill({ status: 500, json: { message: 'boom' } }));
  await open();
  await expect(text(page, "Couldn't load this chat")).toBeVisible();
  await expect(page.getByText('No messages yet. Say hi 👋')).toHaveCount(0);
  await page.unroute(/\/rest\/v1\/chat_messages\?/);
  await button(page, /Try again$/).click();
  await expect(text(page, 'Hello there')).toBeVisible();
});
