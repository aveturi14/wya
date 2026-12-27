import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseReceiptRows } from '../../src/lib/receiptRows.ts';

test('BILL-H4 receipt rows ignore metadata and preserve quantities, thousands and cents', () => {
  const result = parseReceiptRows(['Synthetic cafe', 'Table 12', '2x Tea @ 3.50 7.00 AUD', 'Dinner 1,250.50', 'Subtotal 1,257.50', 'Total (inc GST) 1,257.50']);
  assert.equal(result.totalCents, 125750); assert.equal(result.subtotalCents, 125750);
  assert.deepEqual(result.lines.map((l) => [l.name, l.quantity, l.amount_cents]), [['Tea', 2, 700], ['Dinner', 1, 125050]]);
});

test('BILL-E6 empty or nonreceipt rows never invent a total', () => {
  for (const rows of [[], ['Not a receipt', 'Table 12', 'Call us']]) assert.deepEqual(parseReceiptRows(rows), { lines: [], totalCents: null, subtotalCents: null });
});

test('BILL-E15 a misread amount remains visible for the payer to correct', () => {
  const result = parseReceiptRows(['Food 90.00', 'Total 9.00']);
  assert.equal(result.lines[0].amount_cents, 9000); assert.equal(result.totalCents, 900);
});

test('BILL-H4 GST included is not charged again; tax on top is included only to reach total', () => {
  const included = parseReceiptRows(['Food 10.00', 'Subtotal 10.00', 'GST 0.91', 'Total (inc GST) 10.00']);
  assert.equal(included.lines.length, 1);
  const extra = parseReceiptRows(['Food 10.00', 'Subtotal 10.00', 'Tax 1.00', 'Total 11.00', 'Suggested tip 3.00']);
  assert.deepEqual(extra.lines.map((l) => l.amount_cents), [1000, 100]);
});

test('BILL-H4 discounts and mismatched printed subtotals are retained for review', () => {
  const result = parseReceiptRows(['Food 10.00', 'Discount -2.00', 'Subtotal 8.00', 'Total 8.00']);
  assert.equal(result.subtotalCents, null);
  assert.deepEqual(result.lines.map((l) => [l.kind, l.amount_cents]), [['item', 1000], ['adjustment', -200]]);
});
