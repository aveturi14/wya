#!/usr/bin/env node
// Nothing secret may ship in the app (#200). Never prints what it found: CI logs are public.
//   node scripts/check-bundle-secrets.mjs dist app.json eas.json
import { Buffer } from 'node:buffer';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PATTERNS = {
  'service_role': /service_role/,
  'SUPABASE_SERVICE': /SUPABASE_SERVICE/,
  // supabase-js ships the bare prefix, so only a prefix with a key behind it counts
  'sb_secret_ key': /sb_secret_[A-Za-z0-9_-]{8,}/,
  'private key': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
};

const jwtRole = (token) => {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).role;
  } catch {
    return undefined;
  }
};

export function findSecrets(text) {
  const found = Object.keys(PATTERNS).filter((name) => PATTERNS[name].test(text));
  const jwts = text.match(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g) ?? [];
  if (jwts.some((token) => jwtRole(token) === 'service_role')) found.push('service_role JWT');
  return found;
}

/** EXPO_PUBLIC_ values end up in the app, so a key among them must be a publishable one. */
export function badPublicValues(env) {
  return Object.entries(env)
    .filter(([name, value]) => /^EXPO_PUBLIC_.*(KEY|SECRET|TOKEN|PASSWORD)/.test(name) && value)
    .filter(([, value]) => !/^(sb_publishable_|pk_)/.test(value) && jwtRole(value) !== 'anon')
    .map(([name]) => name);
}

// shortcut: iPhone bytecode (.hbc) is skipped, its strings run together and look like keys. The web
// bundle gets the same env values; a key written into an .ios file is left to the secrets scan.
const files = (path) =>
  statSync(path).isDirectory() ? readdirSync(path).flatMap((name) => files(join(path, name))) : path.endsWith('.hbc') ? [] : [path];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const paths = process.argv.slice(2);
  const problems = paths.flatMap(files).flatMap((file) => findSecrets(readFileSync(file, 'latin1')).map((what) => `${file}: ${what}`));
  const envs = [process.env];
  for (const path of paths.filter((p) => p.endsWith('eas.json'))) {
    envs.push(...Object.values(JSON.parse(readFileSync(path, 'utf8')).build ?? {}).map((profile) => profile.env ?? {}));
  }
  problems.push(...envs.flatMap(badPublicValues).map((name) => `${name}: not a publishable key`));
  if (!paths.length || problems.length) {
    console.error(paths.length ? `Secrets in what ships:\n${problems.join('\n')}` : 'Name the folders and files to check.');
    process.exit(1);
  }
  console.log(`No secrets found in ${paths.join(', ')}.`);
}
