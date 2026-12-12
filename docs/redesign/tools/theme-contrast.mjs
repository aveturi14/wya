// Prints each event theme's lead colour (the one text sits on) and its contrast
// with the poster ink, from constants/eventThemes.ts. Fails if any is under 4.5:1.
// Usage: node docs/redesign/tools/theme-contrast.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = readFileSync(fileURLToPath(new URL('../../../constants/eventThemes.ts', import.meta.url)), 'utf8');
const themes = [...src.matchAll(/look\('(\w+)', '[^']*', '(#[0-9A-Fa-f]{6})', '(#[0-9A-Fa-f]{6})', '(#[0-9A-Fa-f]{6})'\)/g)];

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (x, y) => { const [lo, hi] = [lum(x), lum(y)].sort((p, q) => p - q); return (hi + 0.05) / (lo + 0.05); };

console.assert(Math.abs(ratio('#000000', '#FFFFFF') - 21) < 0.01, 'contrast maths is off');
if (themes.length !== 7) { console.error(`Expected 7 themes, found ${themes.length}: has eventThemes.ts changed shape?`); process.exit(2); }

let failed = false;
for (const [, name, a, b, ink] of themes) {
  const lead = ratio(ink, a) >= ratio(ink, b) ? a : b;
  const r = ratio(ink, lead);
  if (r < 4.5) failed = true;
  console.log(`${r >= 4.5 ? 'ok  ' : 'FAIL'} ${name.padEnd(9)} lead ${lead} (${lead === a ? 'a' : 'b'})  ink ${ink}  ${r.toFixed(1)}:1   other colour ${ratio(ink, lead === a ? b : a).toFixed(1)}:1`);
}
process.exit(failed ? 1 : 0);
