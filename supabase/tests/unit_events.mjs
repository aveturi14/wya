import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const calls = [];
let response = { data: [] };
globalThis.wyaEventClient = { rpc: async (...args) => { calls.push(args); return response; } };
const hooks = registerHooks({ resolve(specifier, context, next) {
  const source = specifier === '@/lib/supabase' ? 'export const supabase = globalThis.wyaEventClient' : specifier === '@/lib/types' ? 'export const Event = undefined' : null;
  return source ? { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true } : next(specifier, context);
} });
const { EVENT_COLUMNS, withAddresses } = await import('../../src/lib/events.ts');
hooks.deregister();

test('EVT-H1 public event projection never includes address or a wildcard', () => {
  const columns = EVENT_COLUMNS.split(',').map((c) => c.trim());
  assert.ok(columns.includes('id')); assert.ok(columns.includes('host_id'));
  assert.ok(!columns.includes('address')); assert.ok(!columns.includes('*'));
  assert.ok(!columns.includes('latitude')); assert.ok(!columns.includes('longitude')); // ROLE-D10
  assert.equal(new Set(columns).size, columns.length);
});

test('EVT-H1 withAddresses joins by event id, preserves fields and leaves hidden addresses null', async () => {
  calls.length = 0;
  response = { data: [{ event_id: 'b', address: 'Synthetic hall' }] };
  const rows = [{ id: 'a', title: 'Picnic' }, { id: 'b', title: 'Dinner' }];
  assert.deepEqual(await withAddresses(rows), [{ ...rows[0], address: null }, { ...rows[1], address: 'Synthetic hall' }]);
  assert.deepEqual(calls, [['get_event_addresses', { p_event_ids: ['a', 'b'] }]]);
  assert.deepEqual(rows, [{ id: 'a', title: 'Picnic' }, { id: 'b', title: 'Dinner' }]);
});

test('EVT-H1 empty lists make no address request and failed reads hide every address', async () => {
  calls.length = 0; assert.deepEqual(await withAddresses([]), []); assert.deepEqual(calls, []);
  response = { data: null, error: { message: 'Failed to fetch' } };
  assert.deepEqual(await withAddresses([{ id: 'a', address: 'stale' }]), [{ id: 'a', address: null }]);
});
