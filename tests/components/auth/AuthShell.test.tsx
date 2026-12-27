// The frame every sign-in screen shares (#433): heading, box, error and notice, Back.
import AuthShell from '@/components/AuthShell';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useFocusEffect: jest.fn() }));

beforeEach(() => Object.values(mockRouter).forEach((m) => m.mockClear()));

const shell = (props: Partial<Parameters<typeof AuthShell>[0]> = {}) => render(
  <AuthShell heading="What's your email?" subheading="We'll send you a code." links={<Text>A link</Text>} action={<Text>The button</Text>} {...props}>
    <Text>The box</Text>
  </AuthShell>,
);

test('shows the heading, the line under it, the box, the links and the button', () => {
  shell();
  expect(screen.getByRole('header')).toHaveTextContent("What's your email?");
  expect(screen.getByText("We'll send you a code.")).toBeTruthy();
  expect(screen.getByText('The box')).toBeTruthy();
  expect(screen.getByText('A link')).toBeTruthy();
  expect(screen.getByText('The button')).toBeTruthy();
});

test('announces an error, shows a notice, and drops both when cleared', () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  shell({ error: 'Enter your email', notice: 'A reset link is on its way.' });
  expect(screen.getByRole('alert')).toHaveTextContent('Enter your email');
  expect(screen.getByText('A reset link is on its way.')).toBeTruthy();
  expect(announce).toHaveBeenCalledWith('Enter your email');
  screen.rerender(<AuthShell heading="What's your email?" error=""><Text>The box</Text></AuthShell>);
  expect(screen.queryByText('Enter your email')).toBeNull();
  expect(screen.queryByText('A reset link is on its way.')).toBeNull();
  announce.mockRestore();
});

test('Back goes back when there is history', () => {
  mockRouter.canGoBack.mockReturnValue(true);
  shell();
  fireEvent.press(screen.getByLabelText('Back'));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

test('Back opens Welcome when the page was opened directly', () => {
  mockRouter.canGoBack.mockReturnValue(false);
  shell();
  fireEvent.press(screen.getByLabelText('Back'));
  expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/welcome');
});
