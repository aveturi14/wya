// Welcome: two ways in; on a laptop the words sit left of the posters instead of under them (J13).
import WelcomeScreen from '@/app/(auth)/welcome';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockRouter = { push: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useFocusEffect: jest.fn() }));
let mockWide = false;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide }) }));

const posterIsFirst = () => {
  const tree = JSON.stringify(screen.toJSON());
  return tree.indexOf('Jess turns') < tree.indexOf('actually');
};

test('Get started and I already have an account go to the two sign-in routes', () => {
  render(<WelcomeScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
  expect(mockRouter.push).toHaveBeenLastCalledWith('/(auth)/register');
  fireEvent.press(screen.getByRole('button', { name: 'I already have an account' }));
  expect(mockRouter.push).toHaveBeenLastCalledWith('/(auth)/login');
});

test.each([[false, true], [true, false]])('wide %s: posters before the headline %s', (wide, first) => {
  mockWide = wide;
  render(<WelcomeScreen />);
  expect(posterIsFirst()).toBe(first);
});
