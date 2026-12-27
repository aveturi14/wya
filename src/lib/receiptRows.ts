/**
 * Turns the rows read off a receipt (modules/receipt-ocr) into bill lines. Only rows ending in an
 * amount with cents count, so addresses, dates and table numbers are ignored. The payer checks
 * everything, and the editor won't send a bill whose lines don't add up to the total.
 */
import type { ParsedBillLine } from './billText';

const MONEY = /(-)?\s?\$?\s?(\d{1,3}(?:,\d{3})+|\d+)[.,](\d{2})(?:\s?(?:EUR|CHF|AUD|USD|GBP))?\s*$/;
const SUBTOTAL = /sub\s*-?\s*total/i;
const TAX = /\b(gst|vat|mwst|tax|taxes)\b/i;
const TOTAL = /\b(total|amount\W*due|balance\W*due)\b/i;
const EXTRA = /\b(surcharges?|service|tip|gratuity|fee|delivery|corkage|discount|voucher|promo)\b|%\s*off/i;

export function parseReceiptRows(rows: string[]) {
  const lines: ParsedBillLine[] = [];
  const later: ParsedBillLine[] = []; // tax and extras that may already be inside the item prices
  let totalCents: number | null = null;
  let subtotalCents: number | null = null;
  let pastItems = false;

  for (const row of rows) {
    const money = row.match(MONEY);
    if (!money) continue;
    const value = Number(money[2].replace(/,/g, '')) * 100 + Number(money[3]);
    const cents = money[1] ? -value : value;
    const label = row.slice(0, money.index).trim();

    if (SUBTOTAL.test(label)) { subtotalCents = cents; pastItems = true; continue; }
    // "Total taxes" is tax; "Total (inc GST)" is the total
    const isTax = TAX.test(label) && !(TOTAL.test(label) && /\binc/i.test(label));
    if (!isTax && TOTAL.test(label)) { totalCents ??= cents; pastItems = true; continue; }

    // "2xLatte  à  4.50 CHF" → 2 × "Latte"
    let name = label.replace(/\s+(à|@)\s.*$|\s+(à|@)$/, '').replace(/[\s$:-]+$/, '').replace(/\s{2,}/g, ' ');
    let quantity = 1;
    const lead = name.match(/^(\d{1,2})(?:\s*[x×]\s*|\s+)(\D.*)$/i);
    if (lead) { quantity = Number(lead[1]) || 1; name = lead[2]; }
    name = name.slice(0, 80).trim();
    if (!name || cents === 0) continue;

    const line: ParsedBillLine = { name, quantity, amount_cents: cents, kind: 'item' };
    if (isTax || EXTRA.test(name) || cents < 0) {
      const extra = { ...line, quantity: 1, kind: 'adjustment' as const };
      (isTax || pastItems ? later : lines).push(extra);
    } else if (!pastItems) {
      lines.push(line);
    }
  }

  // Add a tax or extra from below the items only if it's what makes the bill add up
  const sum = () => lines.reduce((t, l) => t + l.amount_cents, 0);
  for (const extra of later) {
    if (totalCents != null && sum() !== totalCents && sum() + extra.amount_cents <= totalCents) lines.push(extra);
  }

  // The editor compares the subtotal with the items alone; some receipts print it after discounts
  const items = lines.filter((l) => l.kind === 'item').reduce((t, l) => t + l.amount_cents, 0);
  return { lines, totalCents, subtotalCents: subtotalCents === items ? subtotalCents : null };
}
