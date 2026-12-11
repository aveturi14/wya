import { ThemeProvider, useTheme } from '@/hooks/useTheme';
import { ReactNode, useLayoutEffect } from 'react';
import { Text } from 'react-native';

export function TestTheme({ name, children }: { name: 'light' | 'dark'; children: ReactNode }) {
  return <ThemeProvider><Preference name={name} />{children}</ThemeProvider>;
}
function Preference({ name }: { name: 'light' | 'dark' }) {
  const { setPreference, theme } = useTheme();
  useLayoutEffect(() => { setPreference(name); }, [name, setPreference]);
  return <Text testID="active-theme">{theme.name}</Text>;
}
