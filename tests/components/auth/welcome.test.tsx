// Welcome and sign in are one screen (#426).
import WelcomeScreen from '@/app/(auth)/welcome';
import LoginScreen from '@/app/(auth)/login';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

test('the welcome address shows the sign-in screen', () => {
  expect(WelcomeScreen).toBe(LoginScreen);
});
