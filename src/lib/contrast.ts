// Colour contrast maths (WCAG 2.2), kept free of React Native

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

