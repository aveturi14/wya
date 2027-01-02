// The host's Create, in two steps, ending on It's live with the invite link copied (J6: H1, H2, H3, P3 path).
// CRT-H1. Uses an isolated host account.
import { expect, test } from '@playwright/test';
import { button, field, newPerson, signInAs } from './helpers';

test('the host creates an event in two steps, copies the link from It\'s live and opens the event', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const host = await newPerson('Hana Host');
  await signInAs(page, host);

  const title = `Hana's picnic ${Date.now()}`;
  await page.goto('/create');
  // What keeps iPhone browsers from running the time box off the screen and zooming in on a tapped field. Chromium does neither.
  const time = page.locator('input[type=time]').filter({ visible: true });
  await expect(time).toHaveCSS('appearance', 'none');
  await expect(time).toHaveCSS('font-size', '16px');
  await expect(field(page, "What's it called?")).toHaveCSS('font-size', '16px');
  // Step 1 asks only name, when and where: no access settings
  await field(page, "What's it called?").fill(title);
  await field(page, 'Where').fill('42 Test Street, Sydney');
  await expect(page.getByText('Guest limit')).toHaveCount(0);
  const next = button(page, 'Next');
  await expect(next).toHaveCount(1);
  await next.click();

  // Step 2 lets the host set a public note separately from the description.
  await expect(page.getByText('All optional').filter({ visible: true })).toBeVisible();
  const inviteNote = 'Bring something to share.';
  await field(page, 'Visible to anyone with the invite').fill(inviteNote);
  await field(page, "What's the plan?").fill('Use the side gate at the venue.');
  await button(page, 'Create').click();

  // It's live: the event with a sticker and the three ways to send it
  await expect(page.getByText("it's live!").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/\w{3} \d{1,2} \w{3} · 7:00 PM/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('WhatsApp').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Text', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByText('Copy link', { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText('Copied', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(title);
  expect(copied).toMatch(/\/invite\/[A-Za-z0-9_-]+/);

  await page.getByText('Go to the event').filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/event\/[0-9a-f-]{36}/);
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('42 Test Street, Sydney').filter({ visible: true }).first()).toBeVisible();

  // Edit opens with both saved fields and can clear the note without clearing the description.
  const eventPath = new URL(page.url()).pathname;
  const editPath = eventPath.replace('/event/', '/event/edit/');
  await page.goto(editPath);
  await expect(field(page, 'Visible to anyone with the invite')).toHaveValue(inviteNote);
  await field(page, 'Visible to anyone with the invite').fill('  ');
  await button(page, 'Save').click();
  await expect(page).toHaveURL(new RegExp(`${eventPath}$`));
  await page.goto(editPath);
  await expect(field(page, 'Visible to anyone with the invite')).toHaveValue('');
  await expect(field(page, "What's the plan?")).toHaveValue('Use the side gate at the venue.');
});

test('on a phone, a swipe up that starts on the calendar scrolls the page, and a swipe sideways changes the month', async ({ browser }) => {
  // 320 wide is the narrowest iPhone (a small one with Larger Text display)
  const page = await (await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true })).newPage();
  await signInAs(page, await newPerson('Cal Host'));
  await page.goto('/create');
  await button(page, /Add an end time$/).click();
  // The narrowest time box, beside the remove button: room for "10:00 PM"
  expect.soft((await page.getByLabel('Ends time').boundingBox())!.width).toBeGreaterThanOrEqual(96);

  await button(page, /^Starts date,/).click();
  const calendar = page.getByRole('group').filter({ visible: true });
  await expect(calendar).toBeVisible();
  const month = (await calendar.getAttribute('aria-label'))!;
  const touch = await page.context().newCDPSession(page);
  // A finger, move by move: the browser's own made-up scroll does nothing on CI's Linux
  const swipe = async (dx: number, dy: number) => {
    const box = (await calendar.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 12; i++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 12, y: y + (dy * i) / 12 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  // Clear of the bottom bar, which would take the swipe
  await calendar.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const before = (await calendar.boundingBox())!.y;
  await swipe(0, -120);
  await expect.poll(async () => (await calendar.boundingBox())!.y).toBeLessThan(before - 50);
  await expect(calendar).toHaveAttribute('aria-label', month);
  await swipe(-120, 0);
  await expect(calendar).not.toHaveAttribute('aria-label', month);
});
