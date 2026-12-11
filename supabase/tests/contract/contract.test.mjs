// Self-tests for scripts/check-contract.mjs. They use a tiny schema in fixtures/schema.json, so no database is needed:
//   node --test supabase/tests/contract/*.test.mjs
// Each broken fixture is a bit of app code the check must catch (#194).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyAllowlist, check, extract, stripComments, unusedFunctions } from '../../../scripts/check-contract.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const schema = JSON.parse(readFileSync(join(dir, 'schema.json'), 'utf8'));
const run = (name) => {
  const calls = extract([{ file: name, text: stripComments(readFileSync(join(dir, name), 'utf8')) }]);
  return { calls, errors: check(calls, schema) };
};
const keys = (name) => run(name).errors.map((e) => e.key);

test('code that matches the schema passes', () => assert.deepEqual(run('good.fixture').errors, []));
test('comments and strings are not calls', () => {
  const { calls, errors } = run('comments_and_strings.fixture');
  assert.equal(calls.rpcs.length, 1);
  assert.deepEqual(errors, []);
});

const broken = {
  'a renamed RPC argument': ['renamed_argument.fixture', 'rpc-args:get_thing:event_id'],
  'a function no migration creates': ['missing_function.fixture', 'rpc-missing:does_not_exist'],
  'a function signed-in users cannot run': ['not_callable.fixture', 'rpc-not-callable:internal_thing'],
  'a required argument left out': ['missing_argument.fixture', 'rpc-args:make_thing:missing'],
  'a direct events.address select': ['direct_address.fixture', 'column-unreadable:events.address'],
  "select('*') on events": ['star_select.fixture', 'select-star:events:address'],
  'events.address embedded in another select': ['embedded_address.fixture', 'column-unreadable:events.address'],
  'a direct profiles.phone select': ['phone_select.fixture', 'column-unreadable:profiles.phone'],
  'a column that does not exist': ['unknown_column.fixture', 'column-missing:events.nope'],
  'a table that does not exist': ['unknown_table.fixture', 'table-missing:ghosts'],
  'a column signed-in users cannot write': ['unwritable_column.fixture', 'column-unwritable:profiles.id'],
  'a hint nothing raises': ['unknown_hint.fixture', 'hint:has_money_typo'],
};
for (const [what, [file, key]] of Object.entries(broken)) {
  test(`catches ${what}`, () => assert.ok(keys(file).includes(key), `expected ${key}, got ${JSON.stringify(keys(file))}`));
}

test('every unknown hint is reported', () => assert.deepEqual(keys('unknown_hint.fixture'), ['hint:has_money_typo', 'hint:also_missing']));

test('an allowlist entry hides a known failure and goes stale when it stops firing', () => {
  const entry = { key: 'rpc-missing:does_not_exist', issue: '#0' };
  assert.deepEqual(applyAllowlist(run('missing_function.fixture').errors, [entry]).failures, []);
  assert.deepEqual(applyAllowlist([], [entry]).stale, [entry]);
});

test('unused functions are listed, internal ones are not', () => {
  assert.deepEqual(unusedFunctions(run('good.fixture').calls, schema), ['unused_thing']);
});
