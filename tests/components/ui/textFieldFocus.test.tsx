// The web's focus edge on a text field (#599). Its own file: the style is built once per theme, as the web sees it.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import TextField from '@/components/ui/TextField';
import { TestTheme } from './theme';

test.each(['light', 'dark'] as const)('%s: a focused field on the web has one edge, not a second ring', (name) => {
  jest.replaceProperty(Platform, 'OS', 'web');
  render(<TestTheme name={name}><TextField label="Name" /></TestTheme>);
  const box = () => { let n = screen.getByLabelText('Name').parent!; while (typeof n.type !== 'string' || (n.type as string) === 'TextInput') n = n.parent!; return StyleSheet.flatten(n.props.style); };
  fireEvent(screen.getByLabelText('Name'), 'focus');
  const style = box() as Record<string, unknown>;
  expect(style.outlineColor).toBe(style.borderColor);
  expect(style.outlineOffset).toBe(-1);
  expect(style.borderWidth).toBe(1);
});
