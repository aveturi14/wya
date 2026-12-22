import NotFound from '@/app/+not-found';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockRouter = { replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useFocusEffect: jest.fn() }));

test('says Page not found, and Go home goes to the root', () => {
  render(<NotFound />);
  expect(screen.getByText('Page not found')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Go home' }));
  expect(mockRouter.replace).toHaveBeenCalledWith('/');
});
