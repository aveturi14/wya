// Redesign J0 (#314): the shared pieces. UI kit pieces sit below the flow level, so tests are named by piece.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { addMonths, format, startOfDay } from 'date-fns';
import { EventThemes, leadColour, POSTER_FADE } from '@/constants/eventThemes';
import { Themes, TOUCH } from '@/constants/theme';
import ActionTiles from '@/components/ui/ActionTiles';
import AmountTotal from '@/components/ui/AmountTotal';
import AnswerButtons from '@/components/ui/AnswerButtons';
import AnswerCounts from '@/components/ui/AnswerCounts';
import DayPicker from '@/components/ui/DayPicker';
import EventTabs, { nearestTab, TAB_HEIGHT, TAB_SLOP } from '@/components/ui/EventTabs';
import EventThumb from '@/components/ui/EventThumb';
import GlassPill from '@/components/ui/GlassPill';
import PosterField from '@/components/ui/PosterField';
import StatusLine from '@/components/ui/StatusLine';
import TitleBar from '@/components/ui/TitleBar';
import { haptics } from '@/lib/haptics';
import { TestTheme } from './theme';

// Phone or desktop layout, per test
let mockWide = false;
// AmountTotal formats with billMoney, whose module reaches the Supabase client
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide, width: mockWide ? 1280 : 390, height: 800, contentWidth: 0 }) }));
afterEach(() => { mockWide = false; jest.restoreAllMocks(); });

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
    expect(screen.getByText('$20.00')).toBeTruthy();
    expect(screen.getByText('$45.00')).toHaveStyle({ color: c.successText });
    view.rerender(<AmountTotal oweCents={0} owedCents={0} />);
    expect(screen.getAllByText('$0.00')).toHaveLength(2);
    expect(screen.getAllByText('$0.00')[1]).toHaveStyle({ color: c.text });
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

  test('EventTabs: a dragged pill settles on the nearest tab, never past either end', () => {
    expect(nearestTab(0, 88, 4)).toBe(0);
    expect(nearestTab(40, 88, 4)).toBe(0);
    expect(nearestTab(50, 88, 4)).toBe(1);
    expect(nearestTab(300, 88, 4)).toBe(3);
    expect(nearestTab(900, 88, 4)).toBe(3);
    expect(nearestTab(-20, 88, 4)).toBe(0);
    expect(nearestTab(50, 0, 4)).toBe(0); // before the track has a width
  });

  test('EventTabs: each tab is a 44pt target', () => {
    expect(TAB_HEIGHT + TAB_SLOP * 2).toBeGreaterThanOrEqual(TOUCH);
    render(<EventTabs options={[{ value: 'a', label: 'Details' }, { value: 'b', label: 'Chat' }]} value="a" onChange={jest.fn()} />, { wrapper: wrap });
    const tab = screen.getByRole('tab', { name: 'Chat' });
    expect(tab.props.hitSlop).toEqual({ top: TAB_SLOP, bottom: TAB_SLOP });
  });

  test.each([[false, POSTER_FADE.phone], [true, POSTER_FADE.desktop]])('PosterField fades into the page (wide %s: %ipt)', (wide, fade) => {
    mockWide = wide;
    render(<PosterField theme="sunset" title="Picnic" />, { wrapper: wrap });
    expect(flat(screen.getByTestId('poster-fade').props.style)).toEqual(expect.objectContaining({ height: fade, bottom: -fade }));
    expect(flat(screen.getByTestId('poster-field').props.style).marginBottom).toBe(fade);
  });

  test.each([[false, 4 / 3], [true, 4 / 5]])('PhotoPosterField frames the photo (wide %s) and fades over 38', (wide, ratio) => {
    mockWide = wide;
    render(<PosterField theme="sunset" imageUrl="https://example.test/p.jpg" title="Picnic" />, { wrapper: wrap });
    expect(flat(screen.getByTestId('poster-photo').props.style)).toEqual(expect.objectContaining({ aspectRatio: ratio, borderRadius: 18 }));
    expect(flat(screen.getByTestId('poster-fade').props.style).height).toBe(POSTER_FADE.photo);
  });

  test('only answers and tabs buzz: tiles, Change and calendar days stay quiet', () => {
    const tap = jest.spyOn(haptics, 'tap').mockImplementation(() => {});
    const select = jest.spyOn(haptics, 'select').mockImplementation(() => {});
    render(<>
      <ActionTiles tiles={[{ label: 'Remind', onPress: jest.fn() }]} />
      <StatusLine answer="going" onChange={jest.fn()} />
      <DayPicker value={new Date(2026, 11, 19)} onChange={jest.fn()} />
    </>, { wrapper: wrap });
    fireEvent.press(screen.getByLabelText('Remind'));
    fireEvent.press(screen.getByLabelText("Change your answer: You're in"));
    fireEvent.press(screen.getByLabelText('Monday, 21 December 2026'));
    expect(tap).not.toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
    render(<AnswerButtons theme="sunset" onAnswer={jest.fn()} />, { wrapper: wrap });
    fireEvent.press(screen.getByRole('button', { name: "I'm in" }));
    expect(tap).toHaveBeenCalledTimes(1);
  });

  test('AnswerCounts keeps waiting apart from the empty track', () => {
    render(<AnswerCounts counts={{ going: 1, maybe: 1, waiting: 1, notGoing: 1 }} />, { wrapper: wrap });
    const parts = screen.getAllByTestId('answer-bar-part', { includeHiddenElements: true });
    expect(flat(parts[2].props.style).backgroundColor).toBe(c.textMuted);
  });

  test('DayPicker opens on the first day it can pick and keeps one day in the tab order', () => {
    const first = startOfDay(addMonths(new Date(), 3));
    render(<DayPicker value={null} onChange={jest.fn()} min={first} />, { wrapper: wrap });
    expect(screen.getByRole('header', { name: format(first, 'MMMM yyyy') })).toBeTruthy();
    const day = screen.getByLabelText(format(first, 'EEEE, d MMMM yyyy'));
    expect(day.props.tabIndex).toBe(0);
    expect(screen.getAllByRole('button').filter((b) => b.props.tabIndex === 0)).toHaveLength(1);
  });

  test('DayPicker keyboard moves stop at the limits instead of landing on a day it cannot pick', () => {
    const preventDefault = jest.fn();
    render(<DayPicker value={new Date(2026, 11, 12)} onChange={jest.fn()} min={new Date(2026, 11, 12)} max={new Date(2026, 11, 20)} />, { wrapper: wrap });
    const grid = screen.UNSAFE_getByProps({ role: 'group' });
    fireEvent(grid, 'keyDown', { key: 'ArrowLeft', preventDefault });
    expect(screen.getByLabelText('Saturday, 12 December 2026').props.tabIndex).toBe(0);
    fireEvent(grid, 'keyDown', { key: 'PageDown', preventDefault });
    expect(screen.getByLabelText('Sunday, 20 December 2026').props.tabIndex).toBe(0);
    expect(screen.getByRole('header', { name: 'December 2026' })).toBeTruthy();
    expect(preventDefault).toHaveBeenCalledTimes(2);
  });

  test('DayPicker months whose days are all out of range leave the arrows reachable', () => {
    render(<DayPicker value={new Date(2026, 11, 19)} onChange={jest.fn()} max={new Date(2026, 11, 31)} />, { wrapper: wrap });
    fireEvent.press(screen.getByLabelText('Next month'));
    expect(screen.getByLabelText('Friday, 1 January 2027')).toBeDisabled();
    expect(screen.getAllByRole('button').filter((b) => b.props.tabIndex === 0)).toHaveLength(0);
    expect(screen.getByLabelText('Previous month')).toBeTruthy();
  });
});
