import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const names = [];
globalThis.wyaRealtimeClient = { channel: (name) => { names.push(name); return { name }; } };
const hooks = registerHooks({ resolve(specifier, context, next) {
  return specifier === '@/lib/supabase'
    ? { url: 'data:text/javascript,export const supabase = globalThis.wyaRealtimeClient', shortCircuit: true }
    : next(specifier, context);
} });
const { freshChannel } = await import('../../src/lib/realtime.ts');
hooks.deregister();

test('COL-H16 helper quick resubscriptions get distinct channels even in the same millisecond', (t) => {
  t.mock.method(Date, 'now', () => 1000);
  let random = 0; t.mock.method(Math, 'random', () => ++random / 101);
  const channels = Array.from({ length: 100 }, () => freshChannel('event:test'));
  assert.equal(new Set(names).size, 100);
  assert.ok(names.every((name) => name.startsWith('event:test:')));
  assert.deepEqual(channels.map((channel) => channel.name), names);
});
