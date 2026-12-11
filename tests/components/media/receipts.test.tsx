import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import DraftEditor, { Draft, draftCheck, draftFrom } from '@/components/receipts/DraftEditor';
import { ClaimedBar, ClaimList, PeopleStatus, ShareCard } from '@/components/receipts/ClaimView';
import { wineReceipt as receipt } from '@/tests/components/support/fixtures';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
let mockKey = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `synthetic-line-${++mockKey}` }));

afterEach(async () => { await act(async () => {}); });

function Editor({ initial, observe = jest.fn() }: { initial: Draft; observe?: (draft: Draft) => void }) {
  const [draft, setDraft] = useState(initial);
  return <DraftEditor draft={draft} onChange={(next) => { observe(next); setDraft(next); }} />;
}

test('BILL-H5 typed lines fill an empty total and description and report skipped text', () => {
  const observe = jest.fn();
  render(<Editor initial={{ description: 'The bill', lines: [], total: '', subtotal: '' }} observe={observe} />);
  expect(screen.getByText('Add these lines')).toBeDisabled();
  fireEvent.changeText(screen.getByLabelText('Type or paste the bill'), 'Dinner: pizza 20, service 10%, missing price');
  fireEvent.press(screen.getByText('Add these lines'));
  expect(screen.getByLabelText('What was it?')).toHaveProp('value', 'Dinner');
  expect(screen.getByLabelText('Total (incl. GST)')).toHaveProp('value', '22.00');
  expect(screen.getByText('Added 2. Skipped (no price): missing price')).toBeTruthy();
  const last = observe.mock.calls.at(-1)?.[0]; expect(draftCheck(last).ok).toBe(true);
});

test('BILL-E5 paste with no prices explains recovery and leaves the draft unchanged', () => {
  const observe = jest.fn(); render(<Editor initial={{ description: 'Dinner', lines: [], total: '12.00', subtotal: '' }} observe={observe} />);
  fireEvent.changeText(screen.getByLabelText('Type or paste the bill'), 'no amounts here'); fireEvent.press(screen.getByText('Add these lines'));
  expect(screen.getByText(/Couldn.t find any prices/)).toBeTruthy(); expect(observe).not.toHaveBeenCalled();
});

test('BILL-H5 adding pasted lines preserves a payer-entered description and printed total', () => {
  render(<Editor initial={{ description: 'My dinner', lines: [], total: '100.00', subtotal: '' }} />);
  fireEvent.changeText(screen.getByLabelText('Type or paste the bill'), 'Other title: Food 10'); fireEvent.press(screen.getByText('Add these lines'));
  expect(screen.getByLabelText('What was it?')).toHaveProp('value', 'My dinner');
  expect(screen.getByLabelText('Total (incl. GST)')).toHaveProp('value', '100.00');
  expect(screen.getByText(/Something is missing/)).toBeTruthy();
});

test('BILL-E38 draft editor adds, names and removes items and adjustments', () => {
  render(<Editor initial={{ description: '', lines: [], total: '', subtotal: '' }} />);
  fireEvent.press(screen.getByText('Add an item'));
  expect(screen.getByText('Every line needs a name and an amount.')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Line name'), 'Soup'); fireEvent.changeText(screen.getByLabelText('Soup amount'), '12.34');
  fireEvent.changeText(screen.getByLabelText('Total (incl. GST)'), '12.34');
  expect(screen.getByText('1 item. They add up to the total.')).toBeTruthy();
  fireEvent.press(screen.getByText('Add a surcharge or discount')); expect(screen.getAllByLabelText('Line name')).toHaveLength(2);
  fireEvent.press(screen.getByLabelText('Remove line')); fireEvent.press(screen.getByLabelText('Remove Soup'));
  expect(screen.queryByLabelText('Line name')).toBeNull();
});

test('BILL-E15 subtotal mismatch is explained and a corrected total adds up', () => {
  render(<Editor initial={{ ...draftFrom(receipt), subtotal: '29.00' }} />);
  expect(screen.getByText(/items come to \$30.00, but the receipt says \$29.00/)).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Subtotal on the receipt'), '30.00');
  expect(screen.getByText('1 item. They add up to the printed subtotal.')).toBeTruthy();
});

test('BILL-H5 editing flagged amounts clears the flag and a fixed amount replaces a percentage', () => {
  const observe = jest.fn(); render(<Editor initial={{ ...draftFrom(receipt), lines: draftFrom(receipt).lines.map((line) => ({ ...line, flagged: true })) }} observe={observe} />);
  expect(screen.getAllByText('Check this line')).toHaveLength(2);
  fireEvent.changeText(screen.getByLabelText('Service 10% amount'), '-1.25');
  expect(observe.mock.calls.at(-1)?.[0].lines[1]).toEqual(expect.objectContaining({ amount_cents: -125, flagged: false, rate_bp: null }));
});

test.each([
  ['no item', { lines: [] }], ['no name', { lines: [{ ...draftFrom(receipt).lines[0], name: '' }] }],
  ['zero item', { lines: [{ ...draftFrom(receipt).lines[0], amount_cents: 0 }] }],
  ['negative item', { lines: [{ ...draftFrom(receipt).lines[0], amount_cents: -1 }] }],
  ['bad total', { total: 'not money' }], ['zero total', { total: '0' }], ['bad subtotal', { subtotal: 'not money' }],
  ['subtotal mismatch', { subtotal: '29.99' }], ['total mismatch', { total: '33.01' }],
])('BILL-E14 / BILL-E15 draftCheck rejects %s', (_, patch) => {
  expect(draftCheck({ ...draftFrom(receipt), ...patch }).ok).toBe(false);
});

test('BILL-H5 draftFrom keeps quantities, flags and percentage metadata', () => {
  const draft = draftFrom(receipt);
  expect(draft.lines[0]).toEqual(expect.objectContaining({ key: 'wine', quantity: 3 }));
  expect(draft.lines[1]).toEqual(expect.objectContaining({ rate_bp: 1000 })); expect(draftCheck(draft).ok).toBe(true);
});

test('BILL-H2 / BILL-E39 ClaimList selects the current person and blocks units claimed by others', () => {
  const onToggle = jest.fn(); const onSetUnits = jest.fn();
  render(<ClaimList receipt={receipt} myId="guest" editable onToggle={onToggle} onSetUnits={onSetUnits} />);
  const item = screen.getByRole('checkbox', { name: 'Wine, $30.00' }); expect(item).toBeChecked();
  fireEvent.press(item); expect(onToggle).toHaveBeenCalledWith(receipt.lines[0]);
  fireEvent.press(screen.getByLabelText('I had 2 of 3')); expect(onSetUnits).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('I had 1 of 3')); expect(onSetUnits).toHaveBeenLastCalledWith(receipt.lines[0], 1);
  fireEvent.press(screen.getByText('Shared')); expect(onSetUnits).toHaveBeenLastCalledWith(receipt.lines[0], null);
  expect(screen.getByText('You ×1 · Ava ×2')).toBeTruthy();
});

test('BILL-E20 locked ClaimList blocks ticks; payer edit mode routes items and extras to editing', () => {
  const onToggle = jest.fn(); const onEditLine = jest.fn();
  const view = render(<ClaimList receipt={receipt} myId="guest" editable={false} onToggle={onToggle} />);
  expect(screen.getByRole('checkbox')).toBeDisabled(); fireEvent.press(screen.getByRole('checkbox')); expect(onToggle).not.toHaveBeenCalled();
  view.rerender(<ClaimList receipt={receipt} myId="guest" editable={false} onToggle={onToggle} onEditLine={onEditLine} />);
  fireEvent.press(screen.getByRole('button', { name: 'Wine, $30.00' })); expect(onEditLine).toHaveBeenLastCalledWith(receipt.lines[0]);
  fireEvent.press(screen.getByText('Service 10%')); expect(onEditLine).toHaveBeenLastCalledWith(receipt.lines[1]); expect(onToggle).not.toHaveBeenCalled();
});

test('BILL-H1 ClaimList shared caption floors cents, leaving the payer spare cent for the server', () => {
  render(<ClaimList receipt={{ ...receipt, lines: [{ ...receipt.lines[0], amount_cents: 1001, quantity: 1, claims: undefined }] }} myId="guest" editable onToggle={jest.fn()} />);
  expect(screen.getByText('$5.00 each')).toBeTruthy();
});

test('BILL-H1 ShareCard confirms exactly the displayed server amount', () => {
  const onConfirm = jest.fn(); render(<ShareCard receipt={receipt} myId="guest" onConfirm={onConfirm} busy={false} />);
  expect(screen.getByText('$11.00')).toBeTruthy(); expect(screen.getByText('$10.00 food + $1.00 of service')).toBeTruthy();
  fireEvent.press(screen.getByText('Confirm my share')); expect(onConfirm).toHaveBeenCalledWith(1100);
});

test.each(['unclaimed', 'confirmed', 'payer', 'busy', 'stranger'] as const)('BILL-E24 / BILL-H3 ShareCard %s cannot confirm', (state) => {
  const people = receipt.people.map((p) => p.user_id === 'guest' ? { ...p, claimed: state !== 'unclaimed', confirmed: state === 'confirmed', is_payer: state === 'payer' } : p);
  const onConfirm = jest.fn(); render(<ShareCard receipt={{ ...receipt, people }} myId={state === 'stranger' ? 'stranger' : 'guest'} onConfirm={onConfirm} busy={state === 'busy'} />);
  const button = screen.queryByText('Confirm my share'); if (button) fireEvent.press(button);
  expect(onConfirm).not.toHaveBeenCalled();
  if (state === 'confirmed') expect(screen.getByText('Confirmed. Ava locks it once everyone has.')).toBeTruthy();
});

test('BILL-H1 ShareCard shows discounts and PeopleStatus distinguishes payer, waiting and confirmed', () => {
  const r = { ...receipt, people: receipt.people.map((p) => p.user_id === 'guest' ? { ...p, adjust_cents: -100, share_cents: 900 } : p) };
  render(<><ShareCard receipt={r} myId="guest" onConfirm={jest.fn()} busy={false} /><PeopleStatus receipt={r} myId="guest" /></>);
  expect(screen.getByText('$10.00 food − $1.00 of service')).toBeTruthy(); expect(screen.getByText('You')).toBeTruthy();
  expect(screen.getByText('Not confirmed')).toBeTruthy(); expect(screen.getByText('Paid the bill')).toBeTruthy();
});

test.each([0, 1500, 3000, 4000])('BILL-H1 ClaimedBar handles %i claimed cents without overflowing', (claimed_cents) => {
  render(<ClaimedBar receipt={{ ...receipt, claimed_cents }} />);
  expect(screen.getByText(/of \$30\.00 claimed/)).toBeTruthy();
  expect(screen.queryByText('All claimed') != null).toBe(claimed_cents >= 3000);
});

test('BILL-E38 clearing a line amount, or typing a non-number, makes the draft not ok until corrected', () => {
  let current = draftFrom(receipt);
  render(<DraftEditor draft={current} onChange={(next) => { current = next; }} />);
  fireEvent.changeText(screen.getByLabelText('Wine amount'), '');
  expect(screen.getByLabelText('Wine amount')).toHaveProp('value', '');
  expect(draftCheck(current).ok).toBe(false);
  fireEvent.changeText(screen.getByLabelText('Wine amount'), 'abc');
  expect(draftCheck(current).ok).toBe(false);
  expect(draftCheck(current).badLine).toBe(true);
  const before = draftCheck(draftFrom(receipt));
  fireEvent.changeText(screen.getByLabelText('Wine amount'), '12.00');
  expect(current.lines.find((l) => l.name === 'Wine')?.amount_cents).toBe(1200);
  expect(draftCheck(current).badLine).toBe(false);
  expect(draftCheck(current).items).toBe(before.items - (draftFrom(receipt).lines.find((l) => l.name === 'Wine')?.amount_cents ?? 0) + 1200);
});
