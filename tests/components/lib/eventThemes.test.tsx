// The redesign's colour rules (J0, #314): the lead colour and the photo shade.
import { EventThemes, eventLead, leadColour, PHOTO_INK, PHOTO_SHADE } from '@/constants/eventThemes';
import { contrastRatio, inkOn } from '@/lib/contrast';

// A colour with black laid over it at `alpha`: what the shade turns a photo into
const shadeOver = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;
};

test('contrast maths matches the known extremes', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 2);
  expect(contrastRatio('#7B4DFF', '#7B4DFF')).toBe(1);
  expect(inkOn('#FFFFFF')).toBe('#0B0B0D');
  expect(inkOn('#000000')).toBe('#FFFFFF');
});

test.each(Object.values(EventThemes))('$name: the lead colour passes 4.5:1 against its poster ink and beats the side colour', (t) => {
  const { lead, side } = leadColour(t);
  expect(new Set([lead, side])).toEqual(new Set([t.a, t.b]));
  expect(contrastRatio(t.posterInk, lead)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(t.posterInk, lead)).toBeGreaterThanOrEqual(contrastRatio(t.posterInk, side));
});

test('there are seven themes, and a missing or old name still gets one', () => {
  expect(Object.keys(EventThemes)).toHaveLength(7);
  expect(eventLead(null)).toEqual({ ...leadColour(EventThemes.violet), ink: EventThemes.violet.posterInk });
  expect(eventLead('tangerine').lead).toBe(leadColour(EventThemes.sunset).lead);
});

test('the side colour can fail on its own, which is why text never sits on it', () => {
  const { lead, side } = leadColour(EventThemes.ocean);
  expect(lead).toBe(EventThemes.ocean.a);
  expect(contrastRatio('#FFFFFF', side)).toBeLessThan(3);
});

test.each(Object.entries(PHOTO_SHADE))('white text on the %s photo shade stays at 4.5:1 or better, even on a near-white photo', (_, shade) => {
  for (const photo of ['#FFFFFF', '#FAFAFA', '#F2EFE6']) {
    expect(contrastRatio(PHOTO_INK, shadeOver(photo, shade.text))).toBeGreaterThanOrEqual(4.5);
  }
});
