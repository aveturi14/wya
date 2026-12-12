// Colour contrast maths (WCAG 2.2). Pure, so the unit tests can import it without React Native.

function luminance(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** The contrast ratio of two solid colours, from 1 to 21. */
export function contrastRatio(a: string, b: string) {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (hi + 0.05) / (lo + 0.05);
}

/** Ink or white, whichever has more contrast on a solid colour (for text on event colours and faces). */
export function inkOn(hex: string) {
  // Compared with pure black, as it always has been; the ink we print is a hair softer
  return contrastRatio(hex, '#000000') >= contrastRatio(hex, '#FFFFFF') ? '#0B0B0D' : '#FFFFFF';
}

/** A colour with black laid over it at `alpha` (0–1): what a dark shade turns a photo into. */
export function shadeOver(hex: string, alpha: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - alpha)));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
