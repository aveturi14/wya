// Redesign J0 (#314): the shared pieces. UI kit pieces sit below the flow level, so tests are named by piece.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { addMonths, format, startOfDay } from 'date-fns';
import { EventThemes, leadColour } from '@/constants/eventThemes';
import { POSTER_GLYPH_WIDTHS } from '@/constants/posterMetrics';
import { Themes } from '@/constants/theme';
import ActionTiles from '@/components/ui/ActionTiles';
import AmountTotal from '@/components/ui/AmountTotal';
import AnswerButtons from '@/components/ui/AnswerButtons';
import AnswerCounts from '@/components/ui/AnswerCounts';
import DayPicker from '@/components/ui/DayPicker';
import EventThumb from '@/components/ui/EventThumb';
import EventPoster from '@/components/event/EventPoster';
import GlassPill from '@/components/ui/GlassPill';
import StatusLine from '@/components/ui/StatusLine';
import TitleBar from '@/components/ui/TitleBar';
import { haptics } from '@/lib/haptics';
import { TestTheme } from './theme';

// Phone or desktop layout, per test
let mockWide = false;
let mockHeight = 844;
// AmountTotal formats with billMoney, whose module reaches the Supabase client
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide, width: mockWide ? 1280 : 390, height: mockHeight, contentWidth: 0 }) }));
afterEach(() => { mockWide = false; mockHeight = 844; jest.restoreAllMocks(); });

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



  // The narrowest and widest the header gets on a small phone and beside a laptop's card
  test.each([324, 500])('no word of a title is wider than the %ipt the plain header has (#404)', (width) => {
    for (const title of ['Gallery opening', 'Housewarming']) {
      const event = { title, cover_image: null, poster_line: null, kind: 'open' as const, date: '2026-12-19T19:30:00', end_date: null };
      const { unmount } = render(<EventPoster event={event} host={null} isHost={false} maxTitle={44} />, { wrapper: wrap });
      const header = () => screen.getByRole('header', { name: title });
      let box = header().parent!;
      while (!box.props.onLayout) box = box.parent!;
      fireEvent(box, 'layout', { nativeEvent: { layout: { width } } });
      const { fontSize, letterSpacing } = StyleSheet.flatten(header().props.style);
      for (const word of title.toUpperCase().split(' ')) {
        const drawn = [...word].reduce((w, ch) => w + POSTER_GLYPH_WIDTHS[ch] * fontSize + letterSpacing, 0);
        expect(drawn).toBeLessThanOrEqual(width);
      }
      unmount();
    }
  });

  // A flyer keeps its words: taller than wide is shown whole, at most 420 high; the rest fill a 4:3 frame
  test.each([
    ['a tall flyer', 358, 600, 900, { width: 280, aspectRatio: 600 / 900 }],
    ['a nearly square tall photo, held to the page width', 358, 900, 1000, { width: 358, aspectRatio: 0.9 }],
    ['a wide photo', 358, 1600, 900, { width: '100%', aspectRatio: 4 / 3 }],
    ['a square photo', 358, 800, 800, { width: '100%', aspectRatio: 4 / 3 }],
  ])('the header photo: %s (#408)', (_, page, w, h, frame) => {
    const event = { title: 'Dinner', cover_image: 'https://wya.test/flyer.jpg', poster_line: null, kind: 'open' as const, date: '2026-12-19T19:30:00', end_date: null };
    render(<EventPoster event={event} host={null} isHost={false} />, { wrapper: wrap });
    let box = screen.getByTestId('event-photo').parent!;
    while (!box.props.onLayout) box = box.parent!;
    fireEvent(box, 'layout', { nativeEvent: { layout: { width: page } } });
    const source = { width: w, height: h };
    fireEvent(screen.getByTestId('event-photo'), 'load', { source, nativeEvent: { source } });
    expect(flat(screen.getByTestId('event-photo').props.style)).toMatchObject(frame);
  });

  // Half a small phone, so the invite's answer buttons stay on screen; a laptop keeps the full 420
  test.each([
    ['a small phone', false, 667, 667 / 2 * (600 / 900)],
    ['a short laptop window', true, 700, 280],
  ])('a tall photo on %s (#408)', (_, wide, height, expected) => {
    mockWide = wide; mockHeight = height;
    const event = { title: 'Dinner', cover_image: 'https://wya.test/flyer.jpg', poster_line: null, kind: 'open' as const, date: '2026-12-19T19:30:00', end_date: null };
    render(<EventPoster event={event} host={null} isHost={false} />, { wrapper: wrap });
    let box = screen.getByTestId('event-photo').parent!;
    while (!box.props.onLayout) box = box.parent!;
    fireEvent(box, 'layout', { nativeEvent: { layout: { width: 343 } } });
    const source = { width: 600, height: 900 };
    fireEvent(screen.getByTestId('event-photo'), 'load', { source, nativeEvent: { source } });
    expect(flat(screen.getByTestId('event-photo').props.style).width).toBeCloseTo(expected);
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
