import Button from '@/components/ui/Button';
import { fireEvent, render, screen } from '@testing-library/react-native';

test('pressing calls onPress', () => {
  const onPress = jest.fn();
  render(<Button title="I'm in" onPress={onPress} />);
  fireEvent.press(screen.getByText("I'm in"));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('disabled ignores presses', () => {
  const onPress = jest.fn();
  render(<Button title="Save" onPress={onPress} disabled />);
  fireEvent.press(screen.getByText('Save'));
  expect(onPress).not.toHaveBeenCalled();
});

test('loading hides the title and ignores presses', () => {
  const onPress = jest.fn();
  render(<Button title="Save" onPress={onPress} loading accessibilityLabel="Save" />);
  expect(screen.queryByText('Save')).toBeNull();
  fireEvent.press(screen.getByLabelText('Save'));
  expect(onPress).not.toHaveBeenCalled();
});
