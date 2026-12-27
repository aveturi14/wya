// Run from the repo with the site running on port 3100.
import { test, expect } from "@playwright/test";

for (const width of [390, 1280, 1440]) {
  test(
    "the story settles at each step and closes in one viewport at " + width,
    async ({ page }) => {
      const height = width === 390 ? 844 : 800;
      await page.setViewportSize({ width, height });
      await page.goto("http://localhost:3100");
      await expect(page.locator("html")).toHaveClass(/motion/);
      const next = async (selector) => {
        await page.keyboard.press("PageDown");
        await expect
          .poll(async () =>
            Math.abs((await page.locator(selector).boundingBox()).y),
          )
          .toBeLessThan(1);
      };
      await next(".result-stop");
      const device = (await page.locator(".device").boundingBox());
      const text = (await page.locator(".result").boundingBox());
      expect(
        width === 390
          ? text.y + text.height <= device.y
          : device.x + device.width <= text.x,
      ).toBe(true);
      await expect(page.locator("#dot")).toBeHidden();
      await next("[data-scene=crowd]");
      await expect(page.locator(".counter")).toHaveText("10");
      await expect(page.locator(".tally")).toHaveText("showed up");
      for (const name of [
        "make",
        "send",
        "answer",
        "vote",
        "collect",
        "split",
      ]) {
        await next("[data-scene=" + name + "]");
      }
      await page.getByLabel(/Fries/).check();
      await expect(page.locator(".ticket")).toContainText("$26");
      await expect(page.locator(".confirm b")).toHaveText("$26.00");
      await page.keyboard.press("End");
      await expect
        .poll(async () =>
          Math.abs((await page.locator("footer").boundingBox()).y),
        )
        .toBeLessThan(1);
      expect(
        (await page.locator("footer").boundingBox()).height,
      ).toBeLessThanOrEqual(height + 1);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    },
  );
}
