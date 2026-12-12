// npm test — the redesign's colour rules (J0, #314)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventThemes, leadColour, PHOTO_SHADE, PHOTO_INK } from '../../constants/eventThemes.ts';
import { contrastRatio, inkOn, shadeOver } from '../../lib/contrast.ts';

test('contrast maths matches the known extremes', () => {
  assert.ok(Math.abs(contrastRatio('#000000', '#FFFFFF') - 21) < 0.01);
  assert.equal(contrastRatio('#7B4DFF', '#7B4DFF'), 1);
  assert.equal(inkOn('#FFFFFF'), '#0B0B0D');
  assert.equal(inkOn('#000000'), '#FFFFFF');
});

test('every theme has seven names and a lead colour that passes 4.5:1 against its poster ink', () => {
  assert.equal(Object.keys(EventThemes).length, 7);
  for (const t of Object.values(EventThemes)) {
    const { lead, side } = leadColour(t);
    assert.deepEqual(new Set([lead, side]), new Set([t.a, t.b]), t.name);
    const r = contrastRatio(t.posterInk, lead);
    assert.ok(r >= 4.5, `${t.name}: lead ${lead} is ${r.toFixed(2)}:1 on ${t.posterInk}`);
    assert.ok(r >= contrastRatio(t.posterInk, side), `${t.name}: the lead should be the better of the two`);
  }
});

test('the side colour can fail on its own, which is why text never sits on it', () => {
  // Ocean's second colour is about 1.6:1 with white: the lead rule is what keeps it readable
  const { lead, side } = leadColour(EventThemes.ocean);
  assert.equal(lead, EventThemes.ocean.a);
  assert.ok(contrastRatio('#FFFFFF', side) < 3);
});

test('white text on the photo shade stays at 4.5:1 or better, even on a near-white photo', () => {
  for (const [mode, shade] of Object.entries(PHOTO_SHADE)) {
    for (const photo of ['#FFFFFF', '#FAFAFA', '#F2EFE6']) {
      const r = contrastRatio(PHOTO_INK, shadeOver(photo, shade.text));
      assert.ok(r >= 4.5, `${mode} on ${photo}: ${r.toFixed(2)}:1`);
    }
  }
});
