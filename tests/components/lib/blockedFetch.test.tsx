// #564: the two refusals that mean "the wya team blocked this account", read off any request.
import { onBlocked, supabase } from '@/lib/supabase';

const answer = (status: number, body: unknown) => {
  const text = JSON.stringify(body);
  const res = () => ({ ok: status < 300, status, statusText: '', headers: new Headers({ 'content-type': 'application/json' }), json: async () => body, text: async () => text, clone: res });
  globalThis.fetch = jest.fn(async () => res()) as unknown as typeof fetch;
};

jest.mock('@/lib/supabase', () => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://localhost:1';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon';
  return jest.requireActual('@/lib/supabase');
});

const blocked = jest.fn();
beforeEach(() => { blocked.mockClear(); onBlocked(blocked); });

test('AUTH-E43: Auth refusing a banned account', async () => {
  answer(400, { code: 400, error_code: 'user_banned', msg: 'User is banned' });
  await supabase.auth.signInWithPassword({ email: 'gus@wya.test', password: 'x' });
  expect(blocked).toHaveBeenCalled();
});

test('AUTH-E43: the database refusing a token issued before the block', async () => {
  answer(403, { code: '42501', hint: 'account_blocked', message: 'This account is blocked' });
  await supabase.rpc('get_my_phone');
  expect(blocked).toHaveBeenCalled();
});

test('other refusals are not a block', async () => {
  answer(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
  await supabase.auth.signInWithPassword({ email: 'gus@wya.test', password: 'x' });
  expect(blocked).not.toHaveBeenCalled();
});

// the client's refresh timer would outlive the tests
afterAll(() => supabase.auth.stopAutoRefresh());
