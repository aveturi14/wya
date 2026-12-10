// The changed-code coverage rule (scripts/diff-coverage.mjs) counts the right lines.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedLines, lineHits, measure } from '../../scripts/diff-coverage.mjs';

const diff = [
  'diff --git a/lib/money.ts b/lib/money.ts',
  '--- a/lib/money.ts',
  '+++ b/lib/money.ts',
  '@@ -3,0 +4,3 @@ export',
  '+a', '+b', '+c',
  '@@ -10 +13 @@',
  '+d',
  'diff --git a/docs/x.md b/docs/x.md',
  '+++ b/docs/x.md',
  '@@ -1 +1 @@',
  'diff --git a/lib/types.d.ts b/lib/types.d.ts',
  '+++ b/lib/types.d.ts',
  '@@ -1 +1 @@',
  'diff --git a/lib/gone.ts b/lib/gone.ts',
  '+++ /dev/null',
  '@@ -1,4 +0,0 @@',
].join('\n');

test('only app TypeScript files, added and changed lines, deletions ignored', () => {
  const c = changedLines(diff);
  assert.deepEqual([...c.keys()], ['lib/money.ts']);
  assert.deepEqual([...c.get('lib/money.ts')], [4, 5, 6, 13]);
});

test('reports are merged, keeping the highest count', () => {
  const h = lineHits(['SF:/r/lib/money.ts\nDA:4,0\nDA:5,0\nend_of_record', 'SF:/r/lib/money.ts\nDA:4,3\nend_of_record'], '/r');
  assert.equal(h.get('lib/money.ts').get(4), 3);
  assert.equal(h.get('lib/money.ts').get(5), 0);
});

test('non-executable lines are skipped; untested ones are listed', () => {
  const changed = new Map([['lib/money.ts', new Set([4, 5, 6, 13])]]);
  const hits = new Map([['lib/money.ts', new Map([[4, 2], [5, 0], [13, 1]])]]); // 6 is a comment
  assert.deepEqual(measure(changed, hits), { covered: 2, total: 3, pct: (200 / 3), misses: [{ file: 'lib/money.ts', lines: [5] }] });
});

test('a changed file no report knows counts as untested', () => {
  const r = measure(new Map([['app/new.tsx', new Set([1, 2])]]), new Map());
  assert.equal(r.pct, 0);
  assert.deepEqual(r.misses, [{ file: 'app/new.tsx', lines: [1, 2] }]);
});

test('no app code changed passes', () => {
  assert.equal(measure(new Map(), new Map()).pct, 100);
});
