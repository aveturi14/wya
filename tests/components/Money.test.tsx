import Money from '@/components/ui/Money';
import { render, screen } from '@testing-library/react-native';

test('shows cents only when there are some', () => {
  render(<><Money cents={3960} /><Money cents={3000} /><Money cents={0} /></>);
  expect(screen.getByText('$39.60')).toBeTruthy();
  expect(screen.getByText('$30')).toBeTruthy();
  expect(screen.getByText('$0')).toBeTruthy();
});

test('a ready-made value is shown as given', () => {
  render(<Money value="−$5.00" />);
  expect(screen.getByText('−$5.00')).toBeTruthy();
});
