// UI kit pieces sit below the flow level: no path in docs/flows/ is about a Chip or a Sticker.
// Segmented is the one exception (ACC-H6, the Light/Dark/Auto picker). Everything else is named by piece.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text, ScrollView } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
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
import { haptics } from '@/lib/haptics';
import { TestTheme } from './theme';

// The nearest host view around a node (getByText gives the Text; its parent can be a composite)
const boxOf = (node: ReactTestInstance) => { let n = node.parent!; while (typeof n.type !== 'string') n = n.parent!; return n; };

const options = [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];

afterEach(async () => { await act(async () => {}); });

describe.each(['light', 'dark'] as const)('%s UI', (name) => {
  const wrap = ({ children }: { children: React.ReactNode }) => <TestTheme name={name}>{children}</TestTheme>;

  test('TextField labels optional input, forwards editing and focus, and shows hint text', () => {
    const onChangeText = jest.fn();
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    render(<TextField label="Name" optional hint="Please enter a name" onChangeText={onChangeText} onFocus={onFocus} onBlur={onBlur} multiline />, { wrapper: wrap });
    expect(screen.getByTestId('active-theme')).toHaveTextContent(name);
    expect(screen.getByText(/optional/)).toBeTruthy();
    expect(screen.getByText('Please enter a name')).toBeTruthy();
    const input = screen.getByLabelText('Name');
    fireEvent.changeText(input, 'Ava');
    fireEvent(input, 'focus', {});
    fireEvent(input, 'blur', {});
    expect(onChangeText).toHaveBeenCalledWith('Ava');
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  // TextField has no error prop (#258 asked for error text): screens show errors themselves, so only the hint is covered.
  test('TextField shows no hint text when none is given', () => {
    render(<TextField label="Name" />, { wrapper: wrap });
    expect(screen.queryByText('Please enter a name')).toBeNull();
    expect(screen.queryByText(/optional/)).toBeNull();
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
    fireEvent.press(screen.getByText('Light'));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Dark'));
    expect(onChange).toHaveBeenCalledWith('dark');
    expect(screen.getByRole('tab', { name: 'Dark' })).not.toBeSelected();
  });

  // Segmented has no disabled prop: the only pressable-but-inert state is the selected option.
  test('Segmented gives a select haptic for a new option and none for the selected one', () => {
    const select = jest.spyOn(haptics, 'select').mockImplementation(() => {});
    const tap = jest.spyOn(haptics, 'tap').mockImplementation(() => {});
    render(<Segmented options={options} value="light" onChange={jest.fn()} />, { wrapper: wrap });
    fireEvent.press(screen.getByText('Light'));
    expect(select).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Dark'));
    expect(select).toHaveBeenCalledTimes(1);
    expect(tap).not.toHaveBeenCalled();
    select.mockRestore();
    tap.mockRestore();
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
    fireEvent.press(screen.getByRole('tab'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  // Chip has no disabled prop: without onPress it is a static tag, so there is nothing to press.
  test('a Chip without an action is a static tag, not a tab', () => {
    render(<Chip label="Owes $5" count={2} />, { wrapper: wrap });
    expect(screen.getByText('Owes $5')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
  });

  test('a pressable Chip gives a select haptic, not a tap haptic', () => {
    const select = jest.spyOn(haptics, 'select').mockImplementation(() => {});
    const tap = jest.spyOn(haptics, 'tap').mockImplementation(() => {});
    render(<Chip label="Going" onPress={jest.fn()} />, { wrapper: wrap });
    expect(screen.getByRole('tab', { name: 'Going' })).not.toBeSelected();
    fireEvent.press(screen.getByRole('tab'));
    expect(select).toHaveBeenCalledTimes(1);
    expect(tap).not.toHaveBeenCalled();
    select.mockRestore();
    tap.mockRestore();
  });

  test('ChipRow ignores the current option and passes a new value', () => {
    const onChange = jest.fn();
    render(<ChipRow options={options} value="light" onChange={onChange} />, { wrapper: wrap });
    fireEvent.press(screen.getByText('Light'));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Dark'));
    expect(onChange).toHaveBeenCalledWith('dark');
  });

  test('static Chip and EmptyState render help and an actionable recovery', () => {
    const onPress = jest.fn();
    render(<EmptyState title="Nothing yet" body="Try again" art={<Chip label="Empty" />} action={<PressableScale onPress={onPress}><Text>Retry</Text></PressableScale>} />, { wrapper: wrap });
    expect(screen.getByText('Empty')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
    fireEvent.press(screen.getByText('Retry'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('PressableScale forwards press lifecycle and blocks a disabled press', () => {
    const onPress = jest.fn();
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    const view = render(<PressableScale onPress={onPress} onPressIn={onPressIn} onPressOut={onPressOut}><Text>Tap</Text></PressableScale>, { wrapper: wrap });
    fireEvent(screen.getByText('Tap'), 'pressIn', {});
    fireEvent(screen.getByText('Tap'), 'pressOut', {});
    fireEvent.press(screen.getByText('Tap'));
    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPressOut).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
    view.rerender(<PressableScale disabled onPress={onPress}><Text>Tap</Text></PressableScale>);
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('button')).toHaveProp('accessibilityState', expect.objectContaining({ disabled: true }));
    fireEvent.press(screen.getByText('Tap'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('PressableScale gives a light tap haptic on press, unless it is disabled or opts out', () => {
    const tap = jest.spyOn(haptics, 'tap').mockImplementation(() => {});
    const onPress = jest.fn();
    const view = render(<PressableScale onPress={onPress}><Text>Tap</Text></PressableScale>, { wrapper: wrap });
    fireEvent.press(screen.getByText('Tap'));
    expect(tap).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
    view.rerender(<PressableScale haptic={false} onPress={onPress}><Text>Tap</Text></PressableScale>);
    fireEvent.press(screen.getByText('Tap'));
    expect(tap).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(2);
    view.rerender(<PressableScale disabled onPress={onPress}><Text>Tap</Text></PressableScale>);
    fireEvent.press(screen.getByText('Tap'));
    expect(tap).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(2);
    tap.mockRestore();
  });

  test('Card renders static children and supports a labelled action', () => {
    const onPress = jest.fn();
    const view = render(<Card padded={false} raised={false} tone="alt"><Text>Summary</Text></Card>, { wrapper: wrap });
    expect(screen.getByText('Summary')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    view.rerender(<Card onPress={onPress} accessibilityLabel="Open summary"><Text>Summary</Text></Card>);
    fireEvent.press(screen.getByLabelText('Open summary'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('Avatar renders an initial or unknown fallback and replaces it with a photo', () => {
    const view = render(<Avatar name="ava" seed="synthetic-1" ring />, { wrapper: wrap });
    expect(screen.getByText('A')).toBeTruthy();
    view.rerender(<Avatar name={null} seed="synthetic-1" />);
    expect(screen.getByText('?')).toBeTruthy();
    view.rerender(<Avatar name="Ava" seed="synthetic-1" url="https://example.test/avatar.jpg" />);
    expect(screen.queryByText('A')).toBeNull();
    expect(screen.queryByText('?')).toBeNull();
  });

  // #599: half an emoji shows as a broken symbol
  test.each([
    ['🎉 Party Pat', '🎉'], ['👨‍👩‍👧 Family', '👨‍👩‍👧'], ['🇦🇺 Aussie', '🇦🇺'], ['👍🏽 Sam', '👍🏽'], ['❤️ Jo', '❤️'], ['  éva', 'É'], ['   ', '?'], ['', '?'],
  ])('Avatar shows the whole first character of %j', (person, initial) => {
    render(<Avatar name={person} seed="synthetic-1" />, { wrapper: wrap });
    expect(screen.getByText(initial)).toBeTruthy();
  });

  test('AvatarStack handles no people, hidden labels and overflow grammar', () => {
    const people = [{ id: 'a', name: 'Ava Guest' }, { id: 'b', name: null }, { id: 'c', name: 'Cal Guest' }];
    const view = render(<AvatarStack people={[]} />, { wrapper: wrap });
    expect(screen.queryByText(/other/)).toBeNull();
    view.rerender(<AvatarStack people={people} max={1} />);
    expect(screen.getByText('Ava + 2 others')).toBeTruthy();
    view.rerender(<AvatarStack people={people} max={2} label={false} />);
    expect(screen.getByLabelText('Ava, Someone + 1 other')).toBeTruthy();
    view.rerender(<AvatarStack people={people.slice(0, 2)} />);
    expect(screen.getByText('Ava and Someone')).toBeTruthy();
  });

  test('Sticker sets its size, colours and tilt from its props', () => {
    const view = render(<Sticker label="You are in" size="sm" tilt={7} bg="#112233" fg="#ddeeff" />, { wrapper: wrap });
    const label = screen.getByText('You are in');
    expect(label).toHaveStyle({ fontSize: 12, color: '#ddeeff' });
    expect(boxOf(label)).toHaveStyle({ backgroundColor: '#112233', transform: [{ rotate: '7deg' }] });
    view.rerender(<Sticker label="You are in" />);
    expect(screen.getByText('You are in')).toHaveStyle({ fontSize: 13 });
    expect(boxOf(screen.getByText('You are in'))).not.toHaveStyle({ transform: [{ rotate: '7deg' }] });
  });

  test('Sticker with wobble still shows its label', () => {
    render(<Sticker label="8 going" wobble tilt={-7} />, { wrapper: wrap });
    expect(screen.getByText('8 going')).toBeTruthy();
  });

  test.each([0, 1, 9, 10])('IconButton announces unread badge %i and calls its action', (badge) => {
    const onPress = jest.fn();
    render(<IconButton icon="notifications-outline" label="Activity" onPress={onPress} badge={badge} dot tone="dark" />, { wrapper: wrap });
    const count = badge > 9 ? '9+' : String(badge);
    const label = badge ? `Activity, ${count} unread` : 'Activity';
    fireEvent.press(screen.getByLabelText(label));
    expect(onPress).toHaveBeenCalledTimes(1);
    if (badge) expect(screen.getByText(count)).toBeTruthy();
  });

  test('ListRow renders slots, subtitle and callback inside a ListGroup', () => {
    const onPress = jest.fn();
    render(<ListGroup tone="alt">{false}<ListRow title="Ava" subtitle="Going" leading={<Text>Face</Text>} trailing={<Text>$5</Text>} onPress={onPress} chevron /><ListRow title={<Text>Ben</Text>} icon="person" /></ListGroup>, { wrapper: wrap });
    for (const text of ['Ava', 'Going', 'Face', '$5', 'Ben']) expect(screen.getByText(text)).toBeTruthy();
    fireEvent.press(screen.getByText('Ava'));
    expect(onPress).toHaveBeenCalledTimes(1);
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
