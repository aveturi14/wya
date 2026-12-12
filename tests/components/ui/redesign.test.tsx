// Redesign J0 (#314): the shared pieces. UI kit pieces sit below the flow level, so tests are named by piece.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { EventThemes, leadColour } from '@/constants/eventThemes';
import { Themes } from '@/constants/theme';
import ActionTiles from '@/components/ui/ActionTiles';
import AmountTotal from '@/components/ui/AmountTotal';
import AnswerButtons from '@/components/ui/AnswerButtons';
import AnswerCounts from '@/components/ui/AnswerCounts';
import DayPicker from '@/components/ui/DayPicker';
import EventTabs from '@/components/ui/EventTabs';
import EventThumb from '@/components/ui/EventThumb';
import GlassPill from '@/components/ui/GlassPill';
import PosterField from '@/components/ui/PosterField';
import StatusLine from '@/components/ui/StatusLine';
import TitleBar from '@/components/ui/TitleBar';
import { TestTheme } from './theme';

afterEach(async () => { await act(async () => {}); });

const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

describe.each(['light', 'dark'] as const)('%s redesign pieces', (name) => {
  const wrap = ({ children }: { children: React.ReactNode }) => <TestTheme name={name}>{children}</TestTheme>;
  const c = Themes[name].colors;

  test('GlassPill has a 55% ink ring and a see-through fill', () => {
    render(<GlassPill />, { wrapper: wrap });
    const s = flat(screen.getByTestId('glass-pill').props.style);
    expect(s.borderWidth).toBe(1.5);
    expect(s.borderColor).toMatch(/0\.55\)$/);
    expect(s.backgroundColor).toBe(`rgba(255, 255, 255, ${name === 'dark' ? 0.14 : 0.68})`);
  });

  test('EventTabs announces the selected tab and changes only on a new one', () => {
    const onChange = jest.fn();
    const options = [{ value: 'details', label: 'Details' }, { value: 'chat', label: 'Chat' }, { value: 'money', label: 'Money' }, { value: 'photos', label: 'Photos' }];
    render(<EventTabs options={options} value="details" onChange={onChange} />, { wrapper: wrap });
    expect(screen.getByRole('tab', { name: 'Details' })).toBeSelected();
    fireEvent.press(screen.getByRole('tab', { name: 'Details' }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('tab', { name: 'Money' }));
    expect(onChange).toHaveBeenCalledWith('money');
  });

  test.each(['sunset', 'ocean', 'lime'] as const)('PosterField (%s) prints the title on the lead colour in the poster ink', (theme) => {
    const t = EventThemes[theme];
    render(<PosterField theme={theme} title="Friday dinner at Lucio's" accent="Bring your appetite" meta={'Sat 19 Dec · 7:30 PM'} />, { wrapper: wrap });
    const title = screen.getByRole('header', { name: "Friday dinner at Lucio's" });
    expect(title).toHaveStyle({ color: t.posterInk });
    expect(title.props.numberOfLines).toBe(3);
    let box = title.parent;
    while (box && !flat(box.props.style)?.backgroundColor) box = box.parent;
    expect(flat(box!.props.style).backgroundColor).toBe(leadColour(t).lead);
    expect(screen.getByText('Bring your appetite')).toBeTruthy();
  });

  test('PosterField with a photo prints white text and never a lead colour', () => {
    render(<PosterField theme="sunset" imageUrl="https://example.test/p.jpg" title="Picnic" meta="Sun 20 Dec" />, { wrapper: wrap });
    expect(screen.getByRole('header', { name: 'Picnic' })).toHaveStyle({ color: '#FFFFFF' });
    expect(screen.getByText('Sun 20 Dec')).toHaveStyle({ color: '#FFFFFF' });
  });

  test('TitleBar shows name and date, goes back and keeps one action', () => {
    const onBack = jest.fn();
    render(<TitleBar title="Friday dinner" date="Sat 19 Dec" onBack={onBack} action={<Text>Add</Text>} />, { wrapper: wrap });
    expect(screen.getByRole('header', { name: 'Friday dinner' })).toBeTruthy();
    expect(screen.getByText('Sat 19 Dec')).toBeTruthy();
    expect(screen.getByText('Add')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  test('StatusLine says where you stand in words and offers Change', () => {
    const onChange = jest.fn();
    const view = render(<StatusLine answer="going" onChange={onChange} />, { wrapper: wrap });
    expect(screen.getByText("You're in")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Change your answer: You're in"));
    expect(onChange).toHaveBeenCalledTimes(1);
    view.rerender(<StatusLine answer="not_going" onChange={onChange} />);
    expect(screen.getByText("You can't make it")).toBeTruthy();
  });

  test('AnswerButtons fills only I\'m in, in the lead colour, or ink on a photo poster', () => {
    const onAnswer = jest.fn();
    const view = render(<AnswerButtons theme="ocean" onAnswer={onAnswer} />, { wrapper: wrap });
    const box = (label: string) => flat(screen.getByRole('button', { name: label }).props.style);
    expect(box("I'm in").backgroundColor).toBe(leadColour(EventThemes.ocean).lead);
    expect(box('Maybe').backgroundColor).toBe(c.surfaceAlt);
    expect(box("Can't go").backgroundColor).toBe(c.surfaceAlt);
    fireEvent.press(screen.getByRole('button', { name: "Can't go" }));
    expect(onAnswer).toHaveBeenCalledWith('not_going');
    view.rerender(<AnswerButtons theme="ocean" photo stacked onAnswer={onAnswer} />);
    expect(box("I'm in").backgroundColor).toBe(c.primary);
  });

  test('AnswerButtons are blocked while an answer is saving', () => {
    const onAnswer = jest.fn();
    render(<AnswerButtons theme="lime" busy onAnswer={onAnswer} />, { wrapper: wrap });
    fireEvent.press(screen.getByRole('button', { name: "I'm in" }));
    expect(onAnswer).not.toHaveBeenCalled();
  });

  test('ActionTiles label every tile and fill only the main one', () => {
    const invite = jest.fn();
    render(<ActionTiles theme="sunset" tiles={[{ label: 'Invite', icon: 'person-add-outline', onPress: invite, main: true }, { label: 'Remind', onPress: jest.fn() }, { label: 'Manage', onPress: jest.fn() }]} />, { wrapper: wrap });
    expect(flat(screen.getByLabelText('Invite').props.style).backgroundColor).toBe(leadColour(EventThemes.sunset).lead);
    expect(flat(screen.getByLabelText('Remind').props.style).backgroundColor).toBe(c.surfaceAlt);
    fireEvent.press(screen.getByLabelText('Invite'));
    expect(invite).toHaveBeenCalledTimes(1);
  });

  test('AnswerCounts writes out every count, including zero and no answers at all', () => {
    const view = render(<AnswerCounts counts={{ going: 6, maybe: 2, waiting: 3, notGoing: 2 }} />, { wrapper: wrap });
    expect(screen.getByLabelText("6 in, 2 maybe, 3 waiting, 2 can't")).toBeTruthy();
    view.rerender(<AnswerCounts counts={{ going: 0, maybe: 0, waiting: 0, notGoing: 0 }} />);
    expect(screen.getByLabelText("0 in, 0 maybe, 0 waiting, 0 can't")).toBeTruthy();
  });

  test('EventThumb is a 48pt, radius-12 thumbnail hidden from screen readers', () => {
    const view = render(<EventThumb title="Friday dinner" theme="violet" />, { wrapper: wrap });
    const word = screen.getByText('Friday', { includeHiddenElements: true });
    let box = word.parent!;
    while (typeof box.type !== 'string') box = box.parent!;
    expect(flat(box.props.style)).toEqual(expect.objectContaining({ width: 48, height: 48, borderRadius: 12 }));
    view.rerender(<EventThumb title="Friday dinner" theme="violet" imageUrl="https://example.test/p.jpg" />);
    expect(screen.queryByText('Friday', { includeHiddenElements: true })).toBeNull();
  });

  test('AmountTotal shows both totals in words, with zero amounts', () => {
    const view = render(<AmountTotal oweCents={2000} owedCents={4500} />, { wrapper: wrap });
    expect(screen.getByText('You owe')).toBeTruthy();
    expect(screen.getByText('Owed to you')).toBeTruthy();
    expect(screen.getByText('$20')).toBeTruthy();
    expect(screen.getByText('$45')).toHaveStyle({ color: c.successText });
    view.rerender(<AmountTotal oweCents={0} owedCents={0} />);
    expect(screen.getAllByText('$0')).toHaveLength(2);
    expect(screen.getAllByText('$0')[1]).toHaveStyle({ color: c.text });
  });

  test('DayPicker reads full dates, marks the chosen day and keeps limits', () => {
    const onChange = jest.fn();
    render(<DayPicker value={new Date(2026, 11, 19)} onChange={onChange} min={new Date(2026, 11, 12)} />, { wrapper: wrap });
    expect(screen.getByRole('header', { name: 'December 2026' })).toBeTruthy();
    expect(screen.getByLabelText('Saturday, 19 December 2026')).toBeSelected();
    expect(screen.getByLabelText('Friday, 11 December 2026')).toBeDisabled();
    fireEvent.press(screen.getByLabelText('Monday, 21 December 2026'));
    expect(onChange).toHaveBeenCalledWith(new Date(2026, 11, 21));
  });

  test('DayPicker month arrows browse and keep the chosen day', () => {
    render(<DayPicker value={new Date(2026, 11, 19)} onChange={jest.fn()} />, { wrapper: wrap });
    fireEvent.press(screen.getByLabelText('Next month'));
    expect(screen.getByRole('header', { name: 'January 2027' })).toBeTruthy();
    expect(screen.getByLabelText('Sunday, 31 January 2027')).not.toBeSelected();
    fireEvent.press(screen.getByLabelText('Previous month'));
    expect(screen.getByLabelText('Saturday, 19 December 2026')).toBeSelected();
  });
});
