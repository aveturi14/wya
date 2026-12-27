// node supabase/tests/receipt_rows.mjs — rows as Apple Vision reads them off real receipts
import assert from 'node:assert/strict';
import { parseReceiptRows } from '../../src/lib/receiptRows.ts';

const check = (name, rows, total, count) => {
  const r = parseReceiptRows(rows);
  assert.equal(r.totalCents, total, `${name}: total`);
  assert.equal(r.lines.length, count, `${name}: lines ${JSON.stringify(r.lines)}`);
  assert.equal(r.lines.reduce((t, l) => t + l.amount_cents, 0), total, `${name}: adds up`);
  return r;
};

const swiss = check('prices per unit', [
  'Rech. Nr. 4572  30.07.2007/13:29:17', '2xLatte Macchiato  à  4.50 CHF  9.00', '1xGloki  à  5.00',
  '1xSchweinschnitzel à 22.00  CHF  22.00', '1xChässpätzli à 18.50  CHF  18.50', 'Total : CHF  54.50',
  'Incl. 7.6% MwSt  54.50 CHF: 3.85', 'Entspricht in Euro  36.33 EUR'], 5450, 4);
assert.deepEqual(swiss.lines[0], { name: 'Latte Macchiato', quantity: 2, amount_cents: 900, kind: 'item' });

check('tax added on top', ['Minneapolis MN 55414', 'Egg Bowl  $15.25', 'Honey Lite  $6.50',
  'Subtotal  $21.75', 'Tax  $2.13', 'Total  $23.88'], 2388, 3);

check('suggested tips ignored', ['CAUSA DE POLLO  $8.95', 'PESCADO AL AJILLO  $15.95', 'Subtotal  $24.90',
  'Total Taxes  $2.00', 'Grand Total  $26.90', 'Amount Due:  $26.90', '$7.43  $9.90  $12.38'], 2690, 3);

const tilda = check('discount and gratuity', ['1 Wagyu Beef Tartare  32.00', '2 Scotch Fillet 400g  138.00',
  '1 Tilda 46% Off  -78.20', '46.00 %', '7% Gratuity  6.43', '7.00 %', 'Subtotal  $91.80',
  'Gratuity/Surcharges  $6.43', 'Total Due $98.23'], 9823, 4);
assert.equal(tilda.subtotalCents, null);

check('GST already included', ['2 Soft Drink (Glass)  $9.80', '1 Nachos (Regular)  $18.95',
  'GST Component: $2.61', '# indicates item is GST Free  Total (inc GST): $28.75'], 2875, 2);

// A misread price must not be hidden: the lines no longer add up, so the editor blocks sending
const bad = parseReceiptRows(['1 Mango Margarita  130.90', 'Total  $30.90']);
assert.notEqual(bad.lines[0].amount_cents, bad.totalCents);
console.log('PASS receipt rows');
