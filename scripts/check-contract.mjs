#!/usr/bin/env node
// Contract check (#194): the app only calls what the database has.
// Reads the schema from a local Postgres built from the migrations (scripts/test-db.sh's stack),
// scans app/, components/, lib/ and hooks/ in src/ for supabase.rpc / supabase.from, and fails when:
//   - an RPC doesn't exist, isn't callable by signed-in users, or is called with argument names it doesn't have
//   - a table or a selected / filtered / written column doesn't exist or isn't granted to `authenticated`
//     (events.address and profiles.phone are the ones that bite)
//   - a hint the app branches on is raised nowhere in the database's functions
// Decision: the generated types (src/lib/database.types.ts, checked in CI) cover names, arguments and columns at typecheck time; this script still covers what types can't see: column grants, callability by signed-in users, hints, unused functions.
// Unused public functions are only a warning: some are for Edge Functions, triggers' helpers or the dashboard.
//
//   node scripts/check-contract.mjs              (DB: $SUPABASE_DB_URL or the local stack's default)
//   node --test supabase/tests/contract/*.test.mjs         (self-tests: no database needed)
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIRS = ['src/app', 'src/components', 'src/lib', 'src/hooks'];

// Known failures the check found in real code. Each names the issue; the entry must still fire or the check fails
// (so the list shrinks as bugs are fixed). key = the `key` printed with the error.
export const ALLOWLIST = [
  // { key: 'rpc-args:some_fn:p_arg', issue: '#000', why: 'one line' },
];

// ---- schema -----------------------------------------------------------------

const SCHEMA_SQL = `
select jsonb_build_object(
  'functions', coalesce((select jsonb_agg(jsonb_build_object(
      'name', p.proname, 'argNames', p.proargnames, 'argModes', p.proargmodes, 'defaults', p.pronargdefaults,
      'trigger', p.prorettype = 'pg_catalog.trigger'::regtype,
      'callable', has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute')))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind in ('f', 'p')), '[]'),
  'tables', coalesce((select jsonb_object_agg(c.relname, (select jsonb_object_agg(a.attname, jsonb_build_object(
        'select', has_column_privilege('authenticated', c.oid, a.attnum, 'select'),
        'insert', has_column_privilege('authenticated', c.oid, a.attnum, 'insert'),
        'update', has_column_privilege('authenticated', c.oid, a.attnum, 'update')))
      from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped))
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')), '{}'),
  'hints', coalesce((select jsonb_agg(distinct m[1])
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
    lateral regexp_matches(p.prosrc, 'hint\\s*=\\s*''([^'']+)''', 'g') m
    where n.nspname not in ('pg_catalog', 'information_schema')), '[]'))`;

export function loadSchema(dbUrl) {
  const out = execFileSync('psql', [dbUrl, '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', SCHEMA_SQL], { encoding: 'utf8', maxBuffer: 1 << 26 });
  return JSON.parse(out);
}

// ---- reading source ---------------------------------------------------------

/** Blank out comments (keeps offsets and newlines) so apostrophes in comments can't confuse string handling. */
export function stripComments(s) {
  let out = '', i = 0, q = null;
  while (i < s.length) {
    const c = s[i], d = s[i + 1];
    if (q) {
      out += c;
      if (c === '\\') { out += s[i + 1] ?? ''; i += 2; continue; }
      if (c === q) q = null;
      i++;
    } else if (c === '/' && d === '/') {
      while (i < s.length && s[i] !== '\n') { out += ' '; i++; }
    } else if (c === '/' && d === '*') {
      while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) { out += s[i] === '\n' ? '\n' : ' '; i++; }
      out += '  '; i += 2;
    } else {
      if (c === "'" || c === '"' || c === '`') q = c;
      out += c; i++;
    }
  }
  return out;
}

/** Index of the bracket that closes the one at `open` (strings skipped). */
function closeOf(s, open) {
  let depth = 0, q = null;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === "'" || c === '"' || c === '`') q = c;
    else if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

function splitTop(s, sep = ',') {
  const parts = []; let depth = 0, q = null, cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === '\\') cur += s[++i] ?? ''; else if (c === q) q = null; continue; }
    if (c === "'" || c === '"' || c === '`') q = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    if (c === sep && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

const lineOf = (s, idx) => s.slice(0, idx).split('\n').length;
const strLit = (a) => { const m = /^\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*(?:as const\s*)?$/s.exec(a); return m ? m[2] : null; };

/** Keys of an object literal `{ a, b: 1, 'c': 2 }`; `dynamic` when it has a spread. */
function objectKeys(text) {
  const t = text.trim();
  if (!t.startsWith('{')) return null;
  const keys = []; let dynamic = false;
  for (const part of splitTop(t.slice(1, -1))) {
    if (part.trim().startsWith('...')) { dynamic = true; continue; }
    const m = /^\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_$][\w$]*))\s*(?::|$)/.exec(part);
    if (m) keys.push(m[1] ?? m[2] ?? m[3]); else dynamic = true; // [computed] keys
  }
  return { keys, dynamic };
}

/** Top-level string constants (EVENT_COLUMNS = '...') across all files, for `${EVENT_COLUMNS}` in selects. */
function collectConstants(files) {
  const consts = {};
  for (const { text } of files) {
    for (const m of text.matchAll(/\bconst\s+([A-Z][A-Z0-9_]*)\s*=\s*(['"`])((?:\\.|(?!\2)[^\\])*)\2/gs)) consts[m[1]] = m[3];
  }
  return consts;
}

// ---- finding calls ----------------------------------------------------------

/** Every supabase call the check cares about, as plain data. */
export function extract(files) {
  const consts = collectConstants(files);
  const rpcs = [], froms = [], hints = [];
  for (const { file, text } of files) {
    const at = (i) => `${file}:${lineOf(text, i)}`;

    for (const m of text.matchAll(/\.rpc\(\s*/g)) {
      const open = text.indexOf('(', m.index), close = closeOf(text, open);
      const [first, second] = splitTop(text.slice(open + 1, close));
      let names = [];
      const lit = strLit(first ?? '');
      if (lit) names = [lit];
      else {
        // a variable (`fn`): use the quoted names where it is declared, e.g. fn: 'lock_receipt' | 'cancel_receipt'
        const id = /^\s*([A-Za-z_$][\w$]*)\s*$/.exec(first ?? '')?.[1];
        const decl = id && new RegExp(`\\b${id}\\??\\s*[:=][^{;]*`).exec(text.slice(0, m.index));
        if (decl) names = [...decl[0].matchAll(/'([a-z][a-z0-9_]*)'/g)].map((x) => x[1]);
        if (!names.length) { rpcs.push({ at: at(m.index), name: null, dynamic: first?.trim() }); continue; }
      }
      const args = second === undefined ? { keys: [], dynamic: false } : objectKeys(second) ?? { keys: [], dynamic: true };
      for (const name of names) rpcs.push({ at: at(m.index), name, keys: args.keys, dynamicArgs: args.dynamic || names.length > 1 && second !== undefined && !objectKeys(second) });
    }

    for (const m of text.matchAll(/\.from\(\s*(['"])([a-z_][a-z0-9_]*)\1\s*\)/g)) {
      if (/\bstorage\s*$/.test(text.slice(0, m.index))) continue; // supabase.storage.from('bucket')
      const call = { at: at(m.index), table: m[2], selects: [], writes: [], filters: [] };
      let pos = m.index + m[0].length;
      for (;;) { // walk the chain: .select(...).eq(...).order(...)
        const nx = /^\s*\.([A-Za-z_]+)\s*(<[^(]*>)?\(/.exec(text.slice(pos));
        if (!nx) break;
        const open = pos + nx[0].length - 1, close = closeOf(text, open);
        if (close < 0) break;
        const args = splitTop(text.slice(open + 1, close)), name = nx[1];
        if (name === 'select' && args.length) call.selects.push(expandSelect(args[0], consts));
        else if (['insert', 'update', 'upsert'].includes(name) && args[0]) {
          const o = objectKeys(args[0]); if (o) call.writes.push({ kind: name === 'update' ? 'update' : 'insert', keys: o.keys });
        } else if (FILTERS.has(name) && args[0]) {
          const col = strLit(args[0]); if (col && /^[a-z_][a-z0-9_]*$/.test(col)) call.filters.push(col);
        }
        pos = close + 1;
      }
      froms.push(call);
    }

    for (const m of text.matchAll(/(?:\.hint|errorHint\([^)]*\))\s*[!=]==?\s*'([^']+)'/g)) hints.push({ at: at(m.index), hint: m[1] });
  }
  return { rpcs, froms, hints };
}

const FILTERS = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'contains', 'order']);

/** The select string with `${CONST}` filled in; null when it can't be read (a variable). */
function expandSelect(arg, consts) {
  const lit = strLit(arg);
  if (lit !== null) return lit.replace(/\$\{\s*([A-Z0-9_]+)\s*\}/g, (_, n) => consts[n] ?? '?');
  const id = /^\s*([A-Z][A-Z0-9_]*)\s*$/.exec(arg)?.[1];
  return id && consts[id] ? consts[id] : null;
}

// ---- checking ---------------------------------------------------------------

/** Columns a select string reads: [{ table, col }] plus `*` markers and embeds (checked on their own table). */
function selectedColumns(table, sel, schema, out, at) {
  for (const raw of splitTop(sel)) {
    const item = raw.trim();
    if (!item) continue;
    const emb = /^(?:\w+\s*:\s*)?(\w+)(?:![\w]+)*\s*\(([\s\S]*)\)$/.exec(item);
    if (emb) { if (schema.tables[emb[1]]) selectedColumns(emb[1], emb[2], schema, out, at); continue; } // FK aliases: can't tell the table
    if (item === '*') { out.push({ table, col: '*', at }); continue; }
    const col = item.replace(/^\w+\s*:(?!:)/, '').replace(/::.*$/, '').replace(/->.*$/, '').trim();
    if (/^[a-z_][a-z0-9_]*$/.test(col)) out.push({ table, col, at });
  }
}

/** Returns [{ key, at, msg }]. `key` is stable: it's what the allowlist names. */
export function check({ rpcs, froms, hints }, schema) {
  const errors = [];
  const fail = (key, at, msg) => errors.push({ key, at, msg });
  const byName = new Map();
  for (const f of schema.functions) byName.set(f.name, [...(byName.get(f.name) ?? []), f]);
  const inputs = (f) => (f.argNames ?? []).filter((_, i) => !f.argModes || 'ibv'.includes(f.argModes[i]));

  for (const c of rpcs) {
    if (!c.name) continue; // a name the check can't read (reported as a note)
    const fns = byName.get(c.name);
    if (!fns) { fail(`rpc-missing:${c.name}`, c.at, `rpc('${c.name}'): no function public.${c.name} in the database. Is the migration missing?`); continue; }
    if (!fns.some((f) => f.callable)) { fail(`rpc-not-callable:${c.name}`, c.at, `rpc('${c.name}'): not executable by signed-in users or anon.`); continue; }
    if (c.dynamicArgs) continue;
    const fits = fns.some((f) => {
      const names = inputs(f), need = names.length - f.defaults;
      return c.keys.every((k) => names.includes(k)) && names.slice(0, need).every((n) => c.keys.includes(n));
    });
    if (!fits) {
      const sig = fns.map((f) => `(${inputs(f).join(', ')})`).join(' or ');
      const bad = c.keys.filter((k) => !fns.some((f) => inputs(f).includes(k)));
      fail(`rpc-args:${c.name}:${bad[0] ?? 'missing'}`, c.at, `rpc('${c.name}', { ${c.keys.join(', ')} }): the database takes ${sig}${bad.length ? `; unknown argument ${bad.join(', ')}` : ''}.`);
    }
  }

  for (const c of froms) {
    const cols = schema.tables[c.table];
    if (!cols) { fail(`table-missing:${c.table}`, c.at, `from('${c.table}'): no table or view public.${c.table}.`); continue; }
    const reads = [];
    for (const sel of c.selects) if (sel) selectedColumns(c.table, sel, schema, reads, c.at);
    for (const f of c.filters) reads.push({ table: c.table, col: f, at: c.at });
    for (const r of reads) {
      const tcols = schema.tables[r.table];
      if (r.col === '*') {
        const hidden = Object.entries(tcols).filter(([, p]) => !p.select).map(([n]) => n);
        if (hidden.length) fail(`select-star:${r.table}:${hidden[0]}`, r.at, `${r.table}: select('*') fails because ${hidden.join(', ')} can't be read. List the columns.`);
      } else if (!tcols[r.col]) fail(`column-missing:${r.table}.${r.col}`, r.at, `${r.table}.${r.col}: no such column.`);
      else if (!tcols[r.col].select) fail(`column-unreadable:${r.table}.${r.col}`, r.at, `${r.table}.${r.col}: not selectable by signed-in users${r.table === 'events' && r.col === 'address' ? ' (use withAddresses)' : ''}.`);
    }
    for (const w of c.writes) for (const k of w.keys) {
      if (!cols[k]) fail(`column-missing:${c.table}.${k}`, c.at, `${c.table}.${k}: no such column.`);
      else if (!cols[k][w.kind]) fail(`column-unwritable:${c.table}.${k}`, c.at, `${c.table}.${k}: signed-in users can't ${w.kind} it.`);
    }
  }

  const raised = new Set(schema.hints);
  for (const h of hints) if (!raised.has(h.hint)) fail(`hint:${h.hint}`, h.at, `the app branches on hint '${h.hint}', but no function raises it (hint = '${h.hint}').`);
  return errors;
}

/** Public functions signed-in users can call that no app code calls (warning only). */
export function unusedFunctions({ rpcs }, schema) {
  const used = new Set(rpcs.map((r) => r.name));
  return [...new Set(schema.functions.filter((f) => f.callable && !f.trigger && !used.has(f.name)).map((f) => f.name))].sort();
}

// ---- running ----------------------------------------------------------------

export function readSources(root = ROOT, dirs = SOURCE_DIRS) {
  const files = [];
  const walk = (p) => {
    for (const n of readdirSync(p)) {
      const f = join(p, n);
      if (statSync(f).isDirectory()) { if (n !== 'node_modules') walk(f); } else if (/\.(ts|tsx)$/.test(n)) files.push({ file: f.slice(root.length + 1), text: stripComments(readFileSync(f, 'utf8')) });
    }
  };
  for (const d of dirs) if (existsSync(join(root, d))) walk(join(root, d));
  return files;
}

/** Splits errors into real failures and allowlisted ones; a stale allowlist entry is itself a failure. */
export function applyAllowlist(errors, allow = ALLOWLIST) {
  const keys = new Set(errors.map((e) => e.key));
  const failures = errors.filter((e) => !allow.some((a) => a.key === e.key));
  const allowed = errors.filter((e) => allow.some((a) => a.key === e.key));
  const stale = allow.filter((a) => !keys.has(a.key));
  return { failures, allowed, stale };
}

function main() {
  const t0 = Date.now();
  const dbUrl = process.env.SUPABASE_DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
  const schema = loadSchema(dbUrl);
  const calls = extract(readSources());
  const { failures, allowed, stale } = applyAllowlist(check(calls, schema));
  const unread = calls.rpcs.filter((r) => !r.name).length;

  console.log(`Checked ${calls.rpcs.length} rpc calls, ${calls.froms.length} table reads/writes, ${new Set(calls.hints.map((h) => h.hint)).size} hints against ${schema.functions.length} functions and ${Object.keys(schema.tables).length} tables${unread ? ` (${unread} rpc call(s) with a computed name were skipped)` : ''}.`);
  const unused = unusedFunctions(calls, schema);
  if (unused.length) console.log(`warning: ${unused.length} public function(s) callable by signed-in users that the app never calls: ${unused.join(', ')}`);
  for (const e of allowed) console.log(`allowed (${ALLOWLIST.find((a) => a.key === e.key).issue}): ${e.at}: ${e.msg}`);
  for (const a of stale) console.log(`FAIL: allowlist entry '${a.key}' (${a.issue}) no longer fires; remove it from scripts/check-contract.mjs.`);
  for (const e of failures) console.log(`FAIL [${e.key}] ${e.at}: ${e.msg}`);
  console.log(`${failures.length || stale.length ? 'Contract check FAILED' : 'Contract check passed'} in ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
  process.exit(failures.length || stale.length ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
