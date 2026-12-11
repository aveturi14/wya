// A Supabase query stand-in, shared by every test that mocks `supabase.from(...)`.
/**
 * A chainable stand-in for a Supabase query: every method returns the same object and
 * awaiting it gives `result`, so `.select().eq().neq()` all resolve the same way.
 */
export function query(result: unknown, calls: unknown[][] = []) {
  const q: any = new Proxy({}, {
    get: (_t, prop) => (prop === 'then' ? (res: (v: unknown) => unknown) => Promise.resolve(result).then(res) : (...args: unknown[]) => { calls.push([prop, ...args]); return q; }),
  });
  return q;
}
