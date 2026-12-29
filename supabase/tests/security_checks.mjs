// The two CI checks of #200. Fake secrets are joined at runtime so none is written in the repo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gate } from '../../scripts/audit-gate.mjs';
import { badPublicValues, findSecrets } from '../../scripts/check-bundle-secrets.mjs';

const jwt = (role) => [{ alg: 'HS256' }, { role }].map((p) => Buffer.from(JSON.stringify(p)).toString('base64url')).join('.') + '.sig';

test('secrets in a bundle are found', () => {
  assert.deepEqual(findSecrets(['sb', 'secret', 'a1B2c3D4e5F6'].join('_')), ['sb_secret_ key']);
  assert.deepEqual(findSecrets(`k="${jwt(['service', 'role'].join('_'))}"`), ['service_role JWT']);
  assert.deepEqual(findSecrets(['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ')), ['private key']);
  assert.deepEqual(findSecrets(['SUPABASE', 'SERVICE_ROLE_KEY'].join('_')), ['SUPABASE_SERVICE']);
});

test('what supabase-js and the app really ship passes', () => {
  const prefix = ['sb', 'secret', ''].join('_');
  assert.deepEqual(findSecrets(`e.startsWith("sb_publishable_")||e.startsWith("${prefix}") ${jwt('anon')}`), []);
});

test('public variables hold only publishable keys', () => {
  const env = { EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_x', EXPO_PUBLIC_A_KEY: jwt('anon'), EXPO_PUBLIC_WEB_URL: 'https://a.test' };
  assert.deepEqual(badPublicValues(env), []);
  assert.deepEqual(badPublicValues({ EXPO_PUBLIC_MAIL_TOKEN: 'abc123' }), ['EXPO_PUBLIC_MAIL_TOKEN']);
});

const report = (severity, fixAvailable) => ({
  vulnerabilities: {
    bad: { fixAvailable, via: [{ severity, url: 'https://github.com/advisories/GHSA-test' }] },
    parent: { fixAvailable, via: ['bad'] },
  },
});
const waiver = [{ id: 'GHSA-test', expires: '2027-01-28' }];

test('the audit gate fails on a fixable high alert, until waived and after the waiver ends', () => {
  assert.equal(gate(report('high', true), [], '2027-01-01').length, 1);
  assert.equal(gate(report('critical', { name: 'x' }), [], '2027-01-01').length, 1);
  assert.equal(gate(report('high', true), waiver, '2027-01-28').length, 0);
  assert.match(gate(report('high', true), waiver, '2027-01-29')[0], /waiver expired/);
  assert.equal(gate(report('high', true), [{ id: 'GHSA-test' }], '2027-01-01').length, 1);
});

test('the audit gate passes what it should not stop on, and never passes a failed audit', () => {
  assert.equal(gate(report('moderate', true), [], '2027-01-01').length, 0);
  assert.equal(gate(report('high', false), [], '2027-01-01').length, 0);
  assert.throws(() => gate({ error: { code: 'ENOTFOUND' } }, [], '2027-01-01'), /no result/);
});
