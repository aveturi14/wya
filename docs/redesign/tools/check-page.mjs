// Renders a redesign mockup page at phone and laptop widths, fails on horizontal
// overflow or page errors, and saves full-page screenshots to look at.
// Usage: node docs/redesign/tools/check-page.mjs docs/redesign/pages/05-guest.html [more pages]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const pages = process.argv.slice(2);
if (!pages.length) { console.error('Give one or more HTML files.'); process.exit(2); }
const out = join(tmpdir(), 'wya-redesign-check');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
let failed = false;
for (const file of pages) {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(resolve(file)).href);
    await page.waitForTimeout(1200); // fonts and the scripts that draw the screens
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    const shot = join(out, `${basename(file, '.html')}-${width}.png`);
    await page.screenshot({ path: shot, fullPage: true });
    const ok = !overflow && !errors.length;
    if (!ok) failed = true;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${file} @${width}px${overflow ? ' horizontal overflow' : ''}${errors.length ? ' errors: ' + errors.join('; ') : ''}\n     ${shot}`);
    await page.close();
  }
}
await browser.close();
console.log('Now open the screenshots and look at them: a page can pass and still look wrong.');
process.exit(failed ? 1 : 0);
