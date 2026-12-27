import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

// This interface import is emitted by Node, although it is only used as a TS type.
const hooks = registerHooks({ resolve(specifier, context, next) {
  return specifier === './types' && context.parentURL.endsWith('/lib/payments/payid.ts')
    ? { url: 'data:text/javascript,export const PaymentProvider = undefined', shortCircuit: true }
    : next(specifier, context);
} });
const { payid } = await import('../../src/lib/payments/payid.ts');
hooks.deregister();

for (const raw of ['0412 345 678', '(0412) 345-678', '+61412345678', '61412345678']) {
  test(`ACC-H3 mobile PayID ${raw}`, () => {
    assert.equal(payid.normalize(raw), '+61412345678');
    assert.equal(payid.format(payid.normalize(raw)), '0412 345 678');
  });
}

test('ACC-H3 email and checksum-valid ABN are normalized and formatted', () => {
  assert.equal(payid.normalize('  SYNTHETIC@WYA.TEST '), 'synthetic@wya.test');
  // Synthetic checksum-valid digits; no business identity is looked up.
  assert.equal(payid.normalize('10 000 000 000'), '10000000000');
  assert.equal(payid.format('10000000000'), '10 000 000 000');
  assert.equal(payid.format('synthetic@wya.test'), 'synthetic@wya.test');
});

for (const raw of ['', '   ', '123', '0312345678', '041234567', '04123456789', '+640412345678', 'not@email', 'a b@wya.test', '10000000001']) {
  test(`ACC-E8 invalid PayID ${JSON.stringify(raw)}`, () => assert.equal(payid.normalize(raw), null));
}

test('PAY-H4 bank instructions keep amount, reference and payee name', () => {
  assert.deepEqual(payid.instructions({ amount: '$12.34', reference: 'WYA-TEST01', hostName: 'Ava' }), [
    'Open your banking app and choose Pay → PayID.', "Paste Ava's PayID and check the name matches.",
    'Send $12.34 with WYA-TEST01 as the description.',
  ]);
});
