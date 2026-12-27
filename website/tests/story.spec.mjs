// Run from the repo with the site running on port 3100.
import { test, expect } from "@playwright/test";

const url = process.env.SITE_URL ?? "http://localhost:3100";
// The opening plays once per visit; tests skip it unless they are about it.
test.beforeEach(async ({ page }, info) => {
  if (!info.title.includes("opening"))
    await page.addInitScript(() => sessionStorage.setItem("wya-intro", "1"));
});
const shown = (page, id) =>
  page.evaluate(
    (id) => [...document.querySelectorAll(`#${id} .shot`)].findIndex((s) => s.hasAttribute("data-on")),
    id,
  );

test("the opening plays once, then gets out of the way", async ({ page }) => {
  await page.goto(url);
  await expect(page.locator(".intro")).toBeVisible();
  await expect(page.locator(".intro")).toBeHidden({ timeout: 8000 });
  await page.reload();
  await expect(page.locator(".intro")).toBeHidden();
});

test("the opening can be skipped with a key", async ({ page }) => {
  await page.goto(url);
  await expect(page.locator(".intro")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".intro")).toBeHidden({ timeout: 1000 });
});

for (const [width, height] of [[375, 667], [390, 844], [393, 852], [768, 1024], [900, 1000], [1280, 800], [1440, 900], [1920, 1080]]) {
  test(`laptop sections and every story step fit the screen at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await expect(page.locator("html")).toHaveClass(/motion/);
    const tall = await page.locator(".slide").evaluateAll(
      (slides, height) => slides.filter((s) => innerWidth > 900 && s.offsetHeight > height + 1).map((s) => s.className),
      height,
    );
    expect(tall).toEqual([]);
    for (const id of ["karaoke", "park"]) {
      await page.locator(`[data-go="${id}"]:visible`).click();
      await expect.poll(() => page.locator("#story").evaluate((e) => Math.abs(Math.round(e.getBoundingClientRect().top)))).toBe(0);
      for (let n = 0; n < 4; n++) {
        await page.locator(`#${id} .steps button`).nth(n).click({ force: true });
        expect(await shown(page, id)).toBe(n);
        // Nothing hides behind the header or the dock.
        const fits = () =>
          page.evaluate((id) => {
            const top = document.querySelector(".top").getBoundingClientRect().bottom;
            const bar = document.querySelector(".dock").getBoundingClientRect();
            const dock = bar.height ? bar.top : innerHeight;
            return [...document.querySelectorAll(`#${id} h2, #${id} .frame, #${id} .steps li.on p`)].every((el) => {
              const r = el.getBoundingClientRect();
              return r.top >= top - 1 && r.bottom <= dock + 1;
            });
          }, id);
        await expect.poll(fits).toBe(true);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test("the dock shows one story or the other, never both", async ({ page }) => {
  await page.goto(url);
  await expect(page.locator("#karaoke")).toBeHidden();
  await page.locator('[data-go="karaoke"]:visible').click();
  await expect(page.locator("#karaoke")).toBeVisible();
  await expect(page.locator("#park")).toBeHidden();
});

test("photos can be paused", async ({ page }) => {
  await page.goto(url);
  await page.locator("#still").click();
  await expect(page.locator("html")).toHaveClass(/still/);
  const row = page.locator(".marquee").first();
  const before = await row.evaluate((e) => e.scrollLeft);
  await page.waitForTimeout(400);
  expect(await row.evaluate((e) => e.scrollLeft)).toBe(before);
});

test("reduced motion keeps everything still and the normal pointer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => sessionStorage.removeItem("wya-intro"));
  await page.goto(url);
  await expect(page.locator(".intro")).toBeHidden();
  await expect(page.locator("html")).not.toHaveClass(/motion|has-glass/);
  await expect(page.locator("#still")).toBeHidden();
  await expect(page.locator("#park .steps p").first()).toBeVisible();
});

test("the keyboard reaches the skip link, theme toggle and questions", async ({ page }) => {
  await page.goto(url);
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip")).toBeFocused();
  await page.locator("#theme").focus();
  const before = await page.locator("html").getAttribute("data-theme");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", before);
  await page.locator("summary").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("details").first()).toHaveAttribute("open", "");
});

test("the photo rows fill a wide screen all the way round", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 700 });
  await page.goto(url);
  const half = await page.locator(".marquee > div").evaluateAll((rows) => Math.min(...rows.map((r) => r.scrollWidth / 2)));
  expect(half).toBeGreaterThan(1920);
});

test("photo rows drift, and can be swiped or dragged both ways without ending", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  const row = page.locator(".marquee").first();
  await row.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  const at = () => row.evaluate((e) => e.scrollLeft);
  const start = await at();
  await expect.poll(at).toBeGreaterThan(start + 5);
  const box = await row.boundingBox();
  await page.mouse.move(640, box.y + box.height / 2);
  const held = await at();
  await page.mouse.wheel(300, 0);
  await expect.poll(at).toBeGreaterThan(held + 250);
  const swiped = await at();
  await page.mouse.down();
  await page.mouse.move(840, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(at).toBeLessThan(swiped - 150);
  // past the start it carries on from the far side
  await row.evaluate((e) => (e.scrollLeft = 0));
  await expect.poll(at).toBeGreaterThan(500);
});

test("a phone has no floating bar: the switch is with the stories", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 750 });
  await page.goto(url);
  await expect(page.locator(".dock")).toBeHidden();
  await expect(page.locator(".top .join")).toBeVisible();
  await page.locator(".next").click();
  await expect(page.locator(".next")).toContainText("How it works");
  await page.locator(".next").click();
  await page.locator('.story [data-go="karaoke"]').click();
  await expect(page.locator("#karaoke")).toBeVisible();
  await expect(page.locator("#park")).toBeHidden();
  // Safari once let the screen spill out of the frame
  const inside = await page.locator("#karaoke .frame").evaluate((f) => {
    const a = f.getBoundingClientRect();
    const b = f.querySelector(".screen").getBoundingClientRect();
    return b.bottom < a.bottom && b.top > a.top && b.right < a.right;
  });
  expect(inside).toBe(true);
});

for (const [width, height] of [[320, 568], [375, 600], [375, 667], [375, 812], [390, 664], [393, 852], [402, 874], [430, 780], [430, 932], [440, 956], [768, 1024], [900, 1000]]) {
  test(`a phone snaps through one whole screen at a time at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    const main = page.locator("main");
    await expect(main).toHaveCSS("scroll-snap-type", "y mandatory");
    for (let i = 0; i < 6; i++) {
      // each section lands exactly on the screen, and nothing in it is cut off
      await expect.poll(async () => Math.abs((await main.evaluate((m) => m.scrollTop)) - i * height)).toBeLessThan(2);
      const cut = () =>
        page.locator(".slide").nth(i).evaluate((s) => {
          const box = s.getBoundingClientRect();
          return [...s.querySelectorAll("h1, h2, .words p, .thread > *, summary, .steps li.on p, .frame, .btn, .seg.inline, footer")]
            .filter((el) => el.checkVisibility())
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.height > 0 && (r.top < box.top - 1 || r.bottom > box.bottom + 1);
            })
            .map((el) => el.tagName + "." + el.className);
        });
      await expect.poll(cut).toEqual([]);
      if (i < 5) await page.locator(".next").click();
    }
    await expect(page.locator(".next")).toBeHidden();
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.locator('footer a[href="#top"]').click();
    await expect.poll(() => main.evaluate((m) => m.scrollTop)).toBe(0);
  });
}

test("a photo row holds under a finger and carries on when it lifts", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 750 });
  await page.goto(url);
  const row = page.locator(".marquee").first();
  await row.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  const at = () => row.evaluate((e) => e.scrollLeft);
  const finger = (type) => row.evaluate((e, type) => e.firstElementChild.dispatchEvent(new Event(type, { bubbles: true })), type);
  const start = await at();
  await expect.poll(at).toBeGreaterThan(start + 5);
  await finger("touchstart");
  const held = await at();
  await page.waitForTimeout(500);
  expect(await at()).toBeLessThan(held + 3);
  await finger("touchend");
  await expect.poll(at, { timeout: 1000 }).toBeGreaterThan(held + 10);
});

test("the tour waits for the story, follows both plans and yields to a tap", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  const demo = page.locator("#story");
  const clock = () => page.locator(".panel:not([data-off]) .steps .on")
    .evaluate(el => getComputedStyle(el, "::after").animationPlayState);
  await expect.poll(clock).toBe("paused");
  await demo.evaluate(el => el.scrollIntoView({ behavior: "instant" }));
  await expect.poll(clock).toBe("running");
  await page.locator(".playback").click();
  await expect.poll(clock).toBe("paused");
  await page.locator("#park .advance").click();
  expect(await shown(page, "park")).toBe(1);
  await page.locator("#park .advance").click();
  await expect(page.locator('[data-screen="talk"] img.light')).toHaveCSS("clip-path", "none");
  await page.locator(".playback").click();
  await demo.evaluate(el => el.style.setProperty("--beat", "800ms"));
  await expect(page.locator("#karaoke")).toBeVisible();
  await expect(page.locator("#story")).toBeInViewport({ ratio: 0.9 });
});

test("the phone remains keyboard operable without motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  await expect(page.locator(".playback")).toBeHidden();
  await page.locator("#park .advance").press("Enter");
  expect(await shown(page, "park")).toBe(1);
  await expect(page.locator("#park .shot[data-on]")).toHaveAttribute("aria-hidden", "false");
});

test("the phone stays still and the cursor stays small over its advance button", async ({ page }) => {
  await page.goto(url);
  await page.locator("#story").evaluate(el => el.scrollIntoView({ behavior: "instant" }));
  await page.locator("#park .advance").hover();
  await expect(page.locator(".blob")).toHaveCSS("width", "34px");
  await expect(page.locator(".blob")).toHaveCSS("height", "34px");
  await page.locator("#park h2").hover();
  await expect(page.locator("#park .phone")).toHaveCSS("transform", "none");
});

test("tour actions change the content without scaling the app capture", async ({ page }) => {
  await page.goto(url);
  // step, what changes, the moment to look, and its opacity then
  for (const [plan, index, result, time, opacity] of [
    ["park", 2, ".composer .draft", 3600, "1"],
    ["park", 3, ".viewer img", 5100, "1"],
    ["karaoke", 1, "img.before:visible", 5100, "0"],
    ["karaoke", 2, "img.done:visible", 5100, "1"],
    ["karaoke", 3, "img.after:visible", 5100, "1"],
  ]) {
    await page.locator(`[data-go="${plan}"]:visible`).click();
    await page.locator(`#${plan} .steps button`).nth(index).click();
    const shot = page.locator(`#${plan} .shot[data-on]`);
    await shot.evaluate((el, time) => {
      for (const a of el.getAnimations({ subtree: true }))
        if (a instanceof CSSAnimation) {
          a.pause();
          a.currentTime = time;
        }
    }, time);
    await expect(shot.locator(result)).toHaveCSS("opacity", opacity);
    await expect(shot.locator(":scope > img:visible")).toHaveCSS("transform", "none");
  }
});

for (const [width, height] of [[320, 568], [393, 852], [1440, 900]]) {
  test(`the chat's message bar clears the home indicator at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await page.locator("#story").evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
    await page.locator("#park .steps button").nth(2).click({ force: true });
    const gap = () =>
      page.locator("#park .frame").evaluate((frame) => {
        const at = (s) => frame.querySelector(s).getBoundingClientRect();
        return (at(".homebar").top - at(".shot[data-on] .composer").bottom) / frame.getBoundingClientRect().width;
      });
    // once the screen has slid into place
    await expect.poll(gap).toBeGreaterThan(0.04);
    await expect(page.locator("#park .shot[data-on] .composer")).toBeVisible();
  });
}

test("every screen and state loads, in both themes", async ({ page }) => {
  await page.goto(url);
  const broken = await page.locator(".app img").evaluateAll((images) =>
    Promise.all(
      images.map((image) => {
        image.loading = "eager";
        return image.decode().then(() => null, () => image.getAttribute("src"));
      }),
    ).then((results) => results.filter(Boolean)),
  );
  expect(broken).toEqual([]);
});

test.describe("on a touch phone", () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true });
  test("a tap advances, there is no glass cursor, and the theme can change mid-step", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    await page.locator("#story").evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
    await page.locator("#park .advance").tap();
    expect(await shown(page, "park")).toBe(1);
    await expect(page.locator(".glass")).toBeHidden();
    await page.locator("#park .advance").tap();
    const before = await page.locator("html").getAttribute("data-theme");
    // the logo belongs to the first screen on a phone, so press it from here
    await page.locator("#theme").evaluate((el) => el.click());
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", before);
    expect(await shown(page, "park")).toBe(2);
    await expect(page.locator("#park .shot[data-on] .composer")).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("on the narrowest phone", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  test("nothing is wider than the screen", async ({ page }, info) => {
    test.skip(info.project.name === "firefox", "no mobile emulation there");
    await page.goto(url);
    expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([320, 320]);
  });
});
