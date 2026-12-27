// Changed-code coverage: of the app lines a PR adds or changes, at least MIN% must run in a test.
// Reads lcov reports (Jest component tests and the node unit tests) and `git diff` against the base.
//   node scripts/diff-coverage.mjs <base-ref> <min-percent> <lcov file>...
// Only lines the coverage tool calls executable count (no comments, types or blank lines).
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

const APP = /^src\/(app|components|hooks|lib)\/.*\.tsx?$/;
const SKIP = /\.d\.ts$/;

/** `git diff -U0` text → Map(file → Set of added/changed line numbers in the new file) */
export function changedLines(diff) {
  const out = new Map();
  let file = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      const path = line.slice(4).replace(/^b\//, '');
      file = path !== '/dev/null' && APP.test(path) && !SKIP.test(path) ? path : null;
      if (file && !out.has(file)) out.set(file, new Set());
    } else if (file && line.startsWith('@@')) {
      const m = /\+(\d+)(?:,(\d+))?/.exec(line);
      const start = Number(m[1]), count = m[2] === undefined ? 1 : Number(m[2]);
      for (let n = start; n < start + count; n++) out.get(file).add(n);
    }
  }
  return out;
}

/** lcov texts → Map(file → Map(line → hits)), keeping the highest count across reports */
export function lineHits(lcovs, root = process.cwd()) {
  const out = new Map();
  for (const text of lcovs) {
    let file = null;
    for (const line of text.split('\n')) {
      if (line.startsWith('SF:')) {
        file = line.slice(3).replace(root + '/', '');
        if (!out.has(file)) out.set(file, new Map());
      } else if (file && line.startsWith('DA:')) {
        const [n, hits] = line.slice(3).split(',').map(Number);
        out.get(file).set(n, Math.max(out.get(file).get(n) ?? 0, hits));
      }
    }
  }
  return out;
}

/** → { covered, total, pct, misses: [{ file, lines }] } over the changed lines that are executable */
export function measure(changed, hits) {
  let covered = 0, total = 0;
  const misses = [];
  for (const [file, lines] of changed) {
    const known = hits.get(file);
    // A changed app file that no report lists at all can't be judged: count its changed lines as missed
    const missed = [];
    for (const n of [...lines].sort((a, b) => a - b)) {
      if (known && !known.has(n)) continue; // not executable
      total++;
      if (known && known.get(n) > 0) covered++; else missed.push(n);
    }
    if (missed.length) misses.push({ file, lines: missed });
  }
  return { covered, total, pct: total ? (100 * covered) / total : 100, misses };
}

const ranges = (ns) => ns.reduce((acc, n) => {
  const last = acc[acc.length - 1];
  if (last && n === last[1] + 1) last[1] = n; else acc.push([n, n]);
  return acc;
}, []).map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', ');

if (import.meta.url === `file://${process.argv[1]}`) {
  const [base, min, ...files] = process.argv.slice(2);
  if (!base || !min || !files.length) { console.error('usage: diff-coverage.mjs <base-ref> <min-percent> <lcov>...'); process.exit(2); }
  const diff = execFileSync('git', ['diff', '-U0', '--no-color', `${base}...HEAD`, '--', 'src/app', 'src/components', 'src/hooks', 'src/lib'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const r = measure(changedLines(diff), lineHits(files.map((f) => readFileSync(f, 'utf8'))));
  const ok = r.pct >= Number(min);
  const report = [
    `### Changed-code coverage: ${r.total ? r.pct.toFixed(1) + '%' : 'no app code changed'} (minimum ${min}%)`,
    '',
    r.total ? `${r.covered} of ${r.total} changed lines run in a test.` : 'Nothing to check.',
    ...(r.misses.length ? ['', '| File | Lines with no test |', '|---|---|', ...r.misses.map((m) => `| \`${m.file}\` | ${ranges(m.lines)} |`)] : []),
    ...(ok ? [] : ['', `Add tests for the lines above (component tests: \`tests/components/\`; pure logic: \`supabase/tests/app_logic.mjs\`), or explain in the PR why they can't be tested.`]),
  ].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');
  process.exit(ok ? 0 : 1);
}
