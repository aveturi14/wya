import { Redirect, useLocalSearchParams } from 'expo-router';

// Registering merged into code sign-in (J11): the same "Email me a code" makes new accounts.
// The route stays so old links and "Get started" still land somewhere.
export default function RegisterScreen() {
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  return <Redirect href={{ pathname: '/(auth)/login', params: returnTo ? { returnTo } : {} }} />;
}
