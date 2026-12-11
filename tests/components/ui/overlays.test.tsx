// Sheet, ListSection, ImageLightbox, Poster and EventHeader sit below the flow level: no path in docs/flows/
// is about the piece itself, so tests are named by piece. Each flow's own tests cover where it opens them.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Image as ExpoImage } from 'expo-image';
import { Modal, StyleSheet, Text } from 'react-native';
import { eventTheme, PHOTO_INK } from '@/constants/eventThemes';
import Sheet from '@/components/ui/Sheet';
import ListSection from '@/components/ui/ListSection';
import ImageLightbox from '@/components/ui/ImageLightbox';
import Poster, { fitTitle, posterDate, PosterThumb, PosterGlow } from '@/components/ui/Poster';
import EventHeader from '@/components/ui/EventHeader';
import { TestTheme } from './theme';

jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: true }) }));

afterEach(async () => { await act(async () => {}); });

describe.each(['light', 'dark'] as const)('%s overlays', (name) => {
  const wrap = ({ children }: { children: React.ReactNode }) => <TestTheme name={name}>{children}</TestTheme>;

  test('Sheet stays hidden until opened, renders its footer and closes from the scrim or back', () => {
    const onClose = jest.fn();
    const view = render(<Sheet visible={false} onClose={onClose}><Text>Private content</Text></Sheet>, { wrapper: wrap });
    expect(screen.queryByText('Private content')).toBeNull();
    view.rerender(<Sheet visible onClose={onClose} title="Invite" subtitle="Choose people" scroll={false} height="60%" footer={<Text>Done</Text>}><Text>Private content</Text></Sheet>);
    expect(screen.getByRole('header', { name: 'Invite' })).toBeTruthy();
    expect(screen.getByText('Choose people')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Close'));
    fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test('ListSection expands, opens full screen and returns to the collapsed list', () => {
    render(<ListSection title="Guests" count={1} subtitle="Coming along" footer={<Text>Done</Text>}><Text>Ava Guest</Text></ListSection>, { wrapper: wrap });
    expect(screen.queryByText('Ava Guest')).toBeNull();
    fireEvent.press(screen.getByLabelText('Expand Guests'));
    expect(screen.getByLabelText('Collapse Guests')).toHaveProp('accessibilityState', expect.objectContaining({ expanded: true }));
    expect(screen.getByText('Ava Guest')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Show Guests full screen'));
    fireEvent.press(screen.getByLabelText('Close full screen'));
    fireEvent.press(screen.getByLabelText('Collapse Guests'));
    expect(screen.queryByText('Ava Guest')).toBeNull();
    expect(screen.queryByText('Done')).toBeNull();
  });

  test('ImageLightbox starts at the requested photo, bounds navigation and closes', () => {
    const onClose = jest.fn();
    const view = render(<ImageLightbox images={['https://example.test/1.jpg', 'https://example.test/2.jpg']} startIndex={0} onClose={onClose} />, { wrapper: wrap });
    expect(screen.getByText('1 of 2')).toBeTruthy();
    expect(screen.queryByLabelText('Previous image')).toBeNull();
    fireEvent.press(screen.getByLabelText('Next image'));
    expect(screen.getByText('2 of 2')).toBeTruthy();
    expect(screen.queryByLabelText('Next image')).toBeNull();
    fireEvent.press(screen.getByLabelText('Previous image'));
    expect(screen.getByText('1 of 2')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
    view.rerender(<ImageLightbox images={['https://example.test/1.jpg']} startIndex={null} onClose={onClose} />);
    expect(screen.queryByLabelText('Close')).toBeNull();
  });

  test('Poster exposes the event summary and renders its fitted title after layout', () => {
    render(<Poster title="Dinner party" theme="ocean" open place="Town hall" line="Join us" stickers={[{ label: '8 going' }]} wobble={false} />, { wrapper: wrap });
    const poster = screen.getByRole('image', { name: 'Join us. Dinner party. TIME TBD, Town hall. 8 going' });
    fireEvent(poster, 'layout', { nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } } });
    expect(screen.getByText('TOWN HALL')).toBeTruthy();
    expect(screen.getByText('8 going')).toBeTruthy();
    expect(screen.getAllByText(/DINNER|PARTY/).map((node) => node.props.children).join(' ')).toBe('DINNER PARTY');
  });

  test('Poster shows only the parts it is given', () => {
    render(<Poster title="Picnic" theme="ocean" />, { wrapper: wrap });
    const poster = screen.getByRole('image', { name: 'Picnic' });
    fireEvent(poster, 'layout', { nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } } });
    expect(screen.getByText('PICNIC')).toBeTruthy();
    expect(screen.queryByText('TIME TBD')).toBeNull();
    expect(screen.queryByText(/\d{4}/)).toBeNull();
  });

  test('Poster shows only the first three stickers and the place only when wide enough', () => {
    const stickers = [{ label: 'One' }, { label: 'Two' }, { label: 'Three' }, { label: 'Four' }];
    render(<Poster title="Picnic" theme="ocean" place="Park" stickers={stickers} wobble={false} />, { wrapper: wrap });
    const poster = screen.getByRole('image');
    fireEvent(poster, 'layout', { nativeEvent: { layout: { width: 200, height: 240, x: 0, y: 0 } } });
    expect(screen.queryByText('PARK')).toBeNull();
    fireEvent(poster, 'layout', { nativeEvent: { layout: { width: 300, height: 240, x: 0, y: 0 } } });
    expect(screen.getByText('PARK')).toBeTruthy();
    for (const label of ['One', 'Two', 'Three']) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText('Four')).toBeNull();
  });

  test('Poster with a photo uses the photo ink and an unknown theme falls back without crashing', () => {
    render(<><Poster title="Picnic" theme="unknown" imageUrl="https://example.test/cover.jpg" /><Poster title="Plain" theme="ocean" /></>, { wrapper: wrap });
    const [photo, plain] = screen.getAllByRole('image');
    fireEvent(photo, 'layout', { nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } } });
    fireEvent(plain, 'layout', { nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } } });
    expect(screen.getByText('PICNIC')).toHaveStyle({ color: PHOTO_INK });
    expect(screen.getByText('PLAIN')).toHaveStyle({ color: eventTheme('ocean').posterInk });
    expect(screen.UNSAFE_getAllByType(ExpoImage).map((i) => i.props.source)).toContainEqual({ uri: 'https://example.test/cover.jpg' });
  });

  test('PosterThumb shows the first word of the title, or the photo instead, hidden from screen readers', () => {
    const view = render(<PosterThumb title="Picnic in the park" theme="ocean" small />, { wrapper: wrap });
    const word = screen.getByText('PICNIC', { includeHiddenElements: true });
    expect(word).toBeTruthy();
    expect(screen.queryByText(/PARK/, { includeHiddenElements: true })).toBeNull();
    expect(word.parent?.parent).toHaveProp('importantForAccessibility', 'no-hide-descendants');
    view.rerender(<PosterThumb title="Picnic" theme={null} imageUrl="https://example.test/cover.jpg" size={60} />);
    expect(screen.queryByText('PICNIC', { includeHiddenElements: true })).toBeNull();
    expect(screen.UNSAFE_getAllByType(ExpoImage).map((i) => i.props.source)).toContainEqual({ uri: 'https://example.test/cover.jpg' });
  });

  test('PosterGlow is hidden from screen readers and scales its opacity by strength', () => {
    const opacityOf = (strength: number) => {
      const { unmount } = render(<PosterGlow theme="ocean" strength={strength} />, { wrapper: wrap });
      const [, glow] = screen.toJSON() as unknown as { props: Record<string, unknown>; children: { props: { style: unknown } }[] }[];
      const opacity = (StyleSheet.flatten(glow.children[0].props.style as never) as { opacity: number }).opacity;
      expect(glow.props.importantForAccessibility).toBe('no-hide-descendants');
      unmount();
      return opacity;
    };
    const full = opacityOf(1);
    expect(full).toBeGreaterThan(0);
    expect(opacityOf(0.5)).toBeCloseTo(full / 2);
  });

  test('EventHeader renders subtitle, trailing content and back callback', () => {
    const onBack = jest.fn();
    render(<EventHeader title="Dinner" theme="ocean" subtitle="Photos" onBack={onBack} right={<Text>Share</Text>} />, { wrapper: wrap });
    expect(screen.getByRole('header', { name: 'Dinner' })).toBeTruthy();
    expect(screen.getByText('Photos')).toBeTruthy();
    expect(screen.getByText('Share')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

test('fitTitle preserves every word within three lines and the configured size limits', () => {
  for (const title of ['', 'Dinner', 'A very long gathering with all our friends', 'SUPERCALIFRAGILISTICEXPIALIDOCIOUS']) {
    const fit = fitTitle(title, 240, 150, 64);
    expect(fit.lines.join(' ')).toBe(title.toUpperCase());
    expect(fit.lines.length).toBeLessThanOrEqual(3);
    expect(fit.size).toBeGreaterThanOrEqual(12);
    expect(fit.size).toBeLessThanOrEqual(64);
  }
  expect(fitTitle('Dinner', 0, 150, 64)).toEqual({ lines: ['DINNER'], size: 12 });
});

test('posterDate marks open and undated events as time to be decided', () => {
  expect(posterDate(null)).toBe('TIME TBD');
  expect(posterDate('2026-12-11T12:00:00Z', true)).toBe('TIME TBD');
  expect(posterDate('2026-12-11T12:00:00Z')).toMatch(/FRI|SAT/);
});

// setup.ts answers useReducedMotion with false; this test turns reduced motion on for itself
test('PosterGlow holds still when the phone asks for reduced motion', () => {
  const reanimated = jest.requireMock('react-native-reanimated');
  const still = jest.spyOn(reanimated, 'useReducedMotion').mockReturnValue(true);
  const breathe = jest.spyOn(reanimated, 'withRepeat');
  render(<PosterGlow theme="ocean" />, { wrapper: ({ children }: { children: React.ReactNode }) => <TestTheme name="light">{children}</TestTheme> });
  expect(breathe).not.toHaveBeenCalled();
  still.mockRestore(); breathe.mockRestore();
});
