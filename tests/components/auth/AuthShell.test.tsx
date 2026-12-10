// The frame every sign-in screen shares: heading + serif accent, error and notice banners, Back.
import './env';
import AuthShell from '@/components/AuthShell';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useFocusEffect: jest.fn() }));

beforeEach(() => Object.values(mockRouter).forEach((m) => m.mockClear()));

const shell = (props: Partial<Parameters<typeof AuthShell>[0]> = {}) => render(
  <AuthShell heading="Welcome" accent="back" subheading="Sign in to see your plans." footer={<Text>Footer link</Text>} {...props}>
    <Text>The form</Text>
  </AuthShell>,
);

test('shows the heading with its accent, the line under it, the form and the footer', () => {
  shell();
  expect(screen.getByRole('header')).toHaveTextContent('Welcome back');
  expect(screen.getByText('Sign in to see your plans.')).toBeTruthy();
  expect(screen.getByText('The form')).toBeTruthy();
  expect(screen.getByText('Footer link')).toBeTruthy();
});

test('shows an error and a notice when given, and drops them when cleared', () => {
  shell({ error: 'Enter your email and password', notice: 'A reset link is on its way.' });
  expect(screen.getByText('Enter your email and password')).toBeTruthy();
  expect(screen.getByText('A reset link is on its way.')).toBeTruthy();
  screen.rerender(
    <AuthShell heading="Welcome" subheading="Sign in to see your plans." error="">
      <Text>The form</Text>
    </AuthShell>,
  );
  expect(screen.queryByText('Enter your email and password')).toBeNull();
  expect(screen.queryByText('A reset link is on its way.')).toBeNull();
  expect(screen.getByRole('header')).toHaveTextContent('Welcome');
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
