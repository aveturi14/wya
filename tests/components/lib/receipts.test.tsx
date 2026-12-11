import { billMoney, firstName, getReceipt, parseCents, receiptPhotoUrl, saveDraft, scanReceipt, uploadReceiptPhoto } from '@/lib/receipts';

const mockRpc = jest.fn();
const mockInvoke = jest.fn();
const mockSignedUrl = jest.fn();
const mockUploadFile = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    functions: { invoke: (...a: unknown[]) => mockInvoke(...a) },
    storage: { from: () => ({ createSignedUrl: (...a: unknown[]) => mockSignedUrl(...a) }) },
  },
}));
jest.mock('@/lib/album', () => ({ shrink: async () => ({ uri: 'file:///small.jpg' }) }));
jest.mock('@/lib/upload', () => ({ uploadFile: (...a: unknown[]) => mockUploadFile(...a) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid-1' }));

beforeEach(() => [mockRpc, mockInvoke, mockSignedUrl, mockUploadFile].forEach((m) => m.mockReset()));

test('BILL-H5 parseCents reads typed amounts', () => {
  expect(parseCents('12.5')).toBe(1250);
  expect(parseCents('$12.50')).toBe(1250);
  expect(parseCents(' $ 1,234.5 ')).toBe(123450);
  expect(parseCents('-5')).toBe(-500);
});

test('BILL-H5 firstName falls back when there is no name', () => {
  expect(firstName('Gary Guest')).toBe('Gary');
  expect(firstName(undefined)).toBe('Someone');
  expect(firstName(null, 'Them')).toBe('Them');
});

test('BILL-H5 billMoney always shows cents and puts the minus sign before the dollar sign', () => {
  expect([billMoney(0), billMoney(1200), billMoney(5), billMoney(-250)]).toEqual(['$0.00', '$12.00', '$0.05', '-$2.50']);
});

test('BILL-E31 getReceipt returns null when there is no such bill, and throws on a database error', async () => {
  mockRpc.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: null, error: { message: 'x' } });
  expect(await getReceipt('r1')).toBeNull();
  await expect(getReceipt('r1')).rejects.toEqual({ message: 'x' });
});

test('BILL-E1 the receipt photo is stored in the payer\'s own folder as a JPEG', async () => {
  mockUploadFile.mockResolvedValue('e1/u1/uuid-1.jpg');
  await uploadReceiptPhoto('e1', 'u1', { uri: 'blob:x' } as never);
  expect(mockUploadFile).toHaveBeenCalledWith('receipts', 'e1/u1/uuid-1.jpg', 'file:///small.jpg', 'image/jpeg');
});

test('BILL-E42 the receipt photo link is private and short-lived, and null when it cannot be signed', async () => {
  mockSignedUrl.mockResolvedValueOnce({ data: { signedUrl: 'https://s/r' } }).mockResolvedValueOnce({ data: null });
  expect(await receiptPhotoUrl('p')).toBe('https://s/r');
  expect(mockSignedUrl).toHaveBeenCalledWith('p', 1800);
  expect(await receiptPhotoUrl('p')).toBeNull();
});

test('BILL-E25 saveDraft sends only the line columns the database takes, and throws a refusal', async () => {
  mockRpc.mockResolvedValue({ error: null });
  await saveDraft('r1', [{ key: 'k', name: 'Pizza', quantity: 2, amount_cents: 2400, kind: 'item' }], 2400, null, 'Dinner', 'manual');
  expect(mockRpc).toHaveBeenCalledWith('save_receipt_draft', {
    p_receipt_id: 'r1', p_items: [{ name: 'Pizza', quantity: 2, amount_cents: 2400, kind: 'item', rate_bp: undefined, flagged: undefined }],
    p_total_cents: 2400, p_printed_subtotal_cents: undefined, p_source: 'manual', p_description: 'Dinner',
  });
  mockRpc.mockResolvedValue({ error: { message: 'Total is wrong' } });
  await expect(saveDraft('r1', [], 0, null, '', 'manual')).rejects.toEqual({ message: 'Total is wrong' });
});

test('BILL-H4 a scan that works says whether the lines add up', async () => {
  mockInvoke.mockResolvedValue({ data: { adds_up: true }, error: null });
  expect(await scanReceipt('r1')).toEqual({ ok: true, addsUp: true });
  mockInvoke.mockResolvedValue({ data: {}, error: null });
  expect(await scanReceipt('r1')).toEqual({ ok: true, addsUp: false });
});

const httpError = (status: number, body: unknown) => ({ context: new Response(JSON.stringify(body), { status }) });

test.each([
  ['BILL-E12', 'not_a_receipt'], ['BILL-E6', 'no_items'], ['BILL-E10', 'rate_limited'], ['BILL-E9', 'not_configured'],
])('%s the function answering "%s" is passed on with its message', async (_id, code) => {
  mockInvoke.mockResolvedValue({ data: null, error: httpError(422, { error: code, message: 'msg' }) });
  expect(await scanReceipt('r1')).toEqual({ ok: false, code, message: 'msg' });
});

test('BILL-E9 a function that is not deployed (404) counts as not set up', async () => {
  mockInvoke.mockResolvedValue({ data: null, error: httpError(404, {}) });
  expect(await scanReceipt('r1')).toEqual({ ok: false, code: 'not_configured', message: '' });
});

test('BILL-E8 no response at all (offline, blocked) says the reader could not be reached', async () => {
  mockInvoke.mockResolvedValue({ data: null, error: new Error('Failed to fetch') });
  const r = await scanReceipt('r1');
  expect(r).toMatchObject({ ok: false, code: 'failed' });
  expect(r.ok === false && r.message).toMatch(/reach the receipt reader/);
});

test('BILL-E13 an unknown error code becomes a plain failure with the message, or a default', async () => {
  mockInvoke.mockResolvedValueOnce({ data: null, error: httpError(500, { error: 'weird', message: 'upstream down' }) });
  expect(await scanReceipt('r1')).toEqual({ ok: false, code: 'failed', message: 'upstream down' });
  mockInvoke.mockResolvedValueOnce({ data: null, error: { context: new Response('not json', { status: 500 }) } });
  expect(await scanReceipt('r1')).toEqual({ ok: false, code: 'failed', message: "Couldn't read it this time." });
});
