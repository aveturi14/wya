import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text, ScrollView } from 'react-native';
import TextField from '@/components/ui/TextField';
import Segmented from '@/components/ui/Segmented';
import Switch from '@/components/ui/Switch';
import Chip, { ChipRow } from '@/components/ui/Chip';
import EmptyState from '@/components/ui/EmptyState';
import PressableScale from '@/components/ui/PressableScale';
import Card from '@/components/ui/Card';
import { Avatar, AvatarStack } from '@/components/ui/Avatar';
import Sticker from '@/components/ui/Sticker';
import IconButton from '@/components/ui/IconButton';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import ScrollBox from '@/components/ui/ScrollBox';
import Logo from '@/components/ui/Logo';
import { TestTheme } from './theme';

/* eslint-disable @typescript-eslint/no-require-imports -- extend the official animation mock locally */
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
/* eslint-enable @typescript-eslint/no-require-imports */

jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), select: jest.fn() } }));

const options = [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];

afterEach(async () => { await act(async () => {}); });

describe.each(['light', 'dark'] as const)('%s UI', (name) => {
  const wrap = ({ children }: { children: React.ReactNode }) => <TestTheme name={name}>{children}</TestTheme>;

  test('TextField labels optional input, forwards editing and focus, and shows hint text', () => {
    const onChangeText = jest.fn(); const onFocus = jest.fn(); const onBlur = jest.fn();
    render(<TextField label="Name" optional hint="Please enter a name" onChangeText={onChangeText} onFocus={onFocus} onBlur={onBlur} multiline />, { wrapper: wrap });
    expect(screen.getByTestId('active-theme')).toHaveTextContent(name);
    expect(screen.getByText(/optional/)).toBeTruthy();
    expect(screen.getByText('Please enter a name')).toBeTruthy();
    const input = screen.getByLabelText('Name');
    fireEvent.changeText(input, 'Ava'); fireEvent(input, 'focus', {}); fireEvent(input, 'blur', {});
    expect(onChangeText).toHaveBeenCalledWith('Ava');
    expect(onFocus).toHaveBeenCalledTimes(1); expect(onBlur).toHaveBeenCalledTimes(1);
  });

  test('TextField can show and hide a secure value and forwards noneditable state', () => {
    render(<TextField label="Password" required secure editable={false} />, { wrapper: wrap });
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', true);
    expect(screen.getByLabelText('Password')).toHaveProp('editable', false);
    fireEvent.press(screen.getByLabelText('Show password'));
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', false);
    fireEvent.press(screen.getByLabelText('Hide password'));
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', true);
  });

  test('ACC-H6 Segmented announces selection and changes only a different option', () => {
    const onChange = jest.fn();
    render(<Segmented options={options} value="light" onChange={onChange} stretch />, { wrapper: wrap });
    expect(screen.getByRole('tab', { name: 'Light' })).toBeSelected();
    fireEvent.press(screen.getByText('Light')); expect(onChange).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Dark')); expect(onChange).toHaveBeenCalledWith('dark');
  });

  test('Switch forwards checked, disabled and value changes', () => {
    const onValueChange = jest.fn();
    const view = render(<Switch accessibilityLabel="Reminders" value onValueChange={onValueChange} />, { wrapper: wrap });
    fireEvent(screen.getByRole('switch'), 'valueChange', false);
    expect(onValueChange).toHaveBeenCalledWith(false);
    view.rerender(<Switch accessibilityLabel="Reminders" value={false} disabled onValueChange={onValueChange} />);
    expect(screen.getByRole('switch')).toHaveProp('disabled', true);
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });

  test('Chip shows a zero count, announces selection and calls its action', () => {
    const onPress = jest.fn();
    render(<Chip label="Going" count={0} on onPress={onPress} icon="people-outline" />, { wrapper: wrap });
    expect(screen.getByRole('tab', { name: 'Going, 0' })).toBeSelected();
    expect(screen.getByText('0')).toBeTruthy();
    fireEvent.press(screen.getByRole('tab')); expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('ChipRow ignores the current option and passes a new value', () => {
    const onChange = jest.fn();
    render(<ChipRow options={options} value="light" onChange={onChange} />, { wrapper: wrap });
    fireEvent.press(screen.getByText('Light')); expect(onChange).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Dark')); expect(onChange).toHaveBeenCalledWith('dark');
  });

  test('static Chip and EmptyState render help and an actionable recovery', () => {
    const onPress = jest.fn();
    render(<EmptyState title="Nothing yet" body="Try again" art={<Chip label="Empty" />} action={<PressableScale onPress={onPress}><Text>Retry</Text></PressableScale>} />, { wrapper: wrap });
    expect(screen.getByText('Empty')).toBeTruthy(); expect(screen.getByText('Try again')).toBeTruthy();
    fireEvent.press(screen.getByText('Retry')); expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('PressableScale forwards press lifecycle and blocks a disabled press', () => {
    const onPress = jest.fn(); const onPressIn = jest.fn(); const onPressOut = jest.fn();
    const view = render(<PressableScale onPress={onPress} onPressIn={onPressIn} onPressOut={onPressOut}><Text>Tap</Text></PressableScale>, { wrapper: wrap });
    fireEvent(screen.getByText('Tap'), 'pressIn', {}); fireEvent(screen.getByText('Tap'), 'pressOut', {}); fireEvent.press(screen.getByText('Tap'));
    expect(onPressIn).toHaveBeenCalledTimes(1); expect(onPressOut).toHaveBeenCalledTimes(1); expect(onPress).toHaveBeenCalledTimes(1);
    view.rerender(<PressableScale disabled onPress={onPress}><Text>Tap</Text></PressableScale>);
    expect(screen.getByRole('button')).toBeDisabled(); fireEvent.press(screen.getByText('Tap'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('Card renders static children and supports a labelled action', () => {
    const onPress = jest.fn();
    const view = render(<Card padded={false} raised={false} tone="alt"><Text>Summary</Text></Card>, { wrapper: wrap });
    expect(screen.getByText('Summary')).toBeTruthy(); expect(screen.queryByRole('button')).toBeNull();
    view.rerender(<Card onPress={onPress} accessibilityLabel="Open summary"><Text>Summary</Text></Card>);
    fireEvent.press(screen.getByLabelText('Open summary')); expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('Avatar renders an initial or unknown fallback and replaces it with a photo', () => {
    const view = render(<Avatar name="ava" seed="synthetic-1" ring />, { wrapper: wrap });
    expect(screen.getByText('A')).toBeTruthy();
    view.rerender(<Avatar name={null} seed="synthetic-1" />); expect(screen.getByText('?')).toBeTruthy();
    view.rerender(<Avatar name="Ava" seed="synthetic-1" url="https://example.test/avatar.jpg" />);
    expect(screen.queryByText('A')).toBeNull(); expect(screen.queryByText('?')).toBeNull();
  });

  test('AvatarStack handles no people, hidden labels and overflow grammar', () => {
    const people = [{ id: 'a', name: 'Ava Guest' }, { id: 'b', name: null }, { id: 'c', name: 'Cal Guest' }];
    const view = render(<AvatarStack people={[]} />, { wrapper: wrap });
    expect(screen.queryByText(/other/)).toBeNull();
    view.rerender(<AvatarStack people={people} max={1} />); expect(screen.getByText('Ava + 2 others')).toBeTruthy();
    view.rerender(<AvatarStack people={people} max={2} label={false} />); expect(screen.getByLabelText('Ava, Someone + 1 other')).toBeTruthy();
    view.rerender(<AvatarStack people={people.slice(0, 2)} />); expect(screen.getByText('Ava and Someone')).toBeTruthy();
  });

  test('Sticker renders its label in small, tilted and animated variants', () => {
    const view = render(<Sticker label="You are in" size="sm" tilt={7} />, { wrapper: wrap });
    expect(screen.getByText('You are in')).toBeTruthy();
    view.rerender(<Sticker label="8 going" wobble tilt={-7} />); expect(screen.getByText('8 going')).toBeTruthy();
  });

  test.each([0, 1, 9, 10])('IconButton announces unread badge %i and calls its action', (badge) => {
    const onPress = jest.fn();
    render(<IconButton icon="notifications-outline" label="Activity" onPress={onPress} badge={badge} dot tone="dark" />, { wrapper: wrap });
    const count = badge > 9 ? '9+' : String(badge);
    const label = badge ? `Activity, ${count} unread` : 'Activity';
    fireEvent.press(screen.getByLabelText(label)); expect(onPress).toHaveBeenCalledTimes(1);
    if (badge) expect(screen.getByText(count)).toBeTruthy();
  });

  test('ListRow renders slots, subtitle and callback inside a ListGroup', () => {
    const onPress = jest.fn();
    render(<ListGroup tone="alt">{false}<ListRow title="Ava" subtitle="Going" leading={<Text>Face</Text>} trailing={<Text>$5</Text>} onPress={onPress} chevron /><ListRow title={<Text>Ben</Text>} icon="person" /></ListGroup>, { wrapper: wrap });
    for (const text of ['Ava', 'Going', 'Face', '$5', 'Ben']) expect(screen.getByText(text)).toBeTruthy();
    fireEvent.press(screen.getByText('Ava')); expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('empty ListGroup renders no content', () => {
    render(<ListGroup>{null}{false}</ListGroup>, { wrapper: wrap });
    expect(screen.toJSON()).toEqual(expect.objectContaining({ props: expect.objectContaining({ testID: 'active-theme' }) }));
  });

  test('ScrollBox keeps children and the requested scrolling limit', () => {
    render(<ScrollBox maxHeight={120}><Text>Long guest list</Text></ScrollBox>, { wrapper: wrap });
    expect(screen.getByText('Long guest list')).toBeTruthy();
    expect(screen.UNSAFE_getByType(ScrollView).props.style).toEqual({ maxHeight: 120, flexGrow: 0 });
  });

  test('Logo renders the wordmark at the requested size', () => {
    render(<Logo size={40} />, { wrapper: wrap });
    expect(screen.getByText('wya.')).toHaveStyle({ fontSize: 40 });
  });
});
