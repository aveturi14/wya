#!/usr/bin/env node
// Dependency audit gate (#200): fails on a high or critical advisory that has a fix, unless
// scripts/audit-waivers.json waives it and the waiver hasn't expired.
//   node scripts/audit-gate.mjs . website
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function gate(report, waivers, today) {
  // A registry error must not read as "nothing found"
  if (!report.vulnerabilities) throw new Error(`npm audit gave no result: ${JSON.stringify(report.error ?? report)}`);
  const failures = new Map();
  for (const [name, entry] of Object.entries(report.vulnerabilities)) {
    for (const advisory of entry.via) {
      // Strings in `via` only point at another package, which has its own entry
      if (typeof advisory !== 'object' || !['high', 'critical'].includes(advisory.severity) || entry.fixAvailable === false) continue;
      const id = advisory.url.split('/').pop();
      const waiver = waivers.find((w) => w.id === id);
      // A waiver without a date counts as expired
      if (waiver && today <= waiver.expires) continue;
      failures.set(id, `${id} ${advisory.severity} ${name}${waiver ? ` (waiver expired ${waiver.expires})` : ''} ${advisory.url}`);
    }
  }
  return [...failures.values()];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const waivers = JSON.parse(readFileSync(new URL('./audit-waivers.json', import.meta.url), 'utf8'));
  const today = new Date().toISOString().slice(0, 10);
  let failed = false;
  for (const dir of process.argv.slice(2)) {
    let out;
    try {
      out = execFileSync('npm', ['audit', '--json', '--package-lock-only'], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 26 });
    } catch (e) {
      out = e.stdout; // npm exits 1 when it finds anything
    }
    const failures = gate(JSON.parse(out), waivers, today);
    console.log(`${dir}: ${failures.length ? failures.join('\n') : 'no unwaived high or critical alerts with a fix'}`);
    failed ||= failures.length > 0;
  }
  process.exit(failed ? 1 : 0);
}
