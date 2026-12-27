import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBillText, billTotal } from '../../src/lib/billText.ts';

for (const [text, cents] of [['Item 0', 0], ['Item 0.01', 1], ['Item 0.29', 29], ['Item $1.05', 105], ['Item 1,250.50', 125050], ['Discount 5.25', -525]]) {
  test(`BILL-H5 typed money ${text}`, () => assert.equal(billTotal(parseBillText(text).lines), cents));
}

test('BILL-H5 percentages round to the nearest cent using the item subtotal', () => {
  const parsed = parseBillText('Dinner: Food 0.05, service 10%, discount 10%, tip 1');
  assert.equal(parsed.description, 'Dinner');
  assert.deepEqual(parsed.lines.map((l) => [l.kind, l.amount_cents]), [['item', 5], ['adjustment', 100], ['adjustment', 1]]);
  assert.equal(billTotal(parsed.lines), 106);
  assert.equal(billTotal([]), 0);
});

test('BILL-H5 quantities describe line totals rather than multiplying the price', () => {
  for (const text of ['2 x Drinks 26', 'Drinks x2 26', '2 Drinks 26', '2 × Drinks 26']) {
    assert.deepEqual(parseBillText(text).lines, [{ name: 'Drinks', quantity: 2, amount_cents: 2600, kind: 'item' }]);
  }
});

test('BILL-E5 unreadable parts are reported and tax or payment totals are not charged again', () => {
  const parsed = parseBillText('Food 12; missing amount; 0 Drinks 5\nGST 1.20\nSubtotal 12\nTotal 12\nCard 12');
  assert.equal(billTotal(parsed.lines), 1200);
  assert.deepEqual(parsed.skipped, ['missing amount', '0 Drinks 5']);
});

test('BILL-H5 discounts and negative prices become adjustments and names stop at 80 characters', () => {
  const parsed = parseBillText(`${'a'.repeat(81)} 10, Refund -2, voucher 3, discount 10%`);
  assert.equal(parsed.lines[0].name.length, 80);
  assert.deepEqual(parsed.lines.slice(1).map((l) => [l.kind, l.amount_cents]), [['adjustment', -200], ['adjustment', -300], ['adjustment', -100]]);
});
