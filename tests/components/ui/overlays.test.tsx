import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Modal, Text } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import ListSection from '@/components/ui/ListSection';
import ImageLightbox from '@/components/ui/ImageLightbox';
import Poster, { fitTitle, posterDate, PosterThumb, PosterGlow } from '@/components/ui/Poster';
import EventHeader from '@/components/ui/EventHeader';
import { TestTheme } from './theme';

/* eslint-disable @typescript-eslint/no-require-imports -- extend the official animation mock locally */
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
/* eslint-enable @typescript-eslint/no-require-imports */

/* eslint-disable @typescript-eslint/no-require-imports -- official native mocks */
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('react-native-gesture-handler', () => ({ ...jest.requireActual('react-native-gesture-handler'), GestureHandlerRootView: require('react-native').View, GestureDetector: ({ children }: { children: React.ReactNode }) => children }));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), select: jest.fn() } }));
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
    expect(screen.getByText('Choose people')).toBeTruthy(); expect(screen.getByText('Done')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Close'));
    fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test('ListSection expands, opens full screen and returns to the collapsed list', () => {
    render(<ListSection title="Guests" count={1} subtitle="Coming along" footer={<Text>Done</Text>}><Text>Ava Guest</Text></ListSection>, { wrapper: wrap });
    expect(screen.queryByText('Ava Guest')).toBeNull();
    fireEvent.press(screen.getByLabelText('Expand Guests'));
    expect(screen.getByLabelText('Collapse Guests')).toHaveProp('accessibilityState', expect.objectContaining({ expanded: true }));
    expect(screen.getByText('Ava Guest')).toBeTruthy(); expect(screen.getByText('Done')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Show Guests full screen'));
    fireEvent.press(screen.getByLabelText('Close full screen'));
    fireEvent.press(screen.getByLabelText('Collapse Guests'));
    expect(screen.queryByText('Ava Guest')).toBeNull(); expect(screen.queryByText('Done')).toBeNull();
  });

  test('ImageLightbox starts at the requested photo, bounds navigation and closes', () => {
    const onClose = jest.fn();
    const view = render(<ImageLightbox images={['https://example.test/1.jpg', 'https://example.test/2.jpg']} startIndex={0} onClose={onClose} />, { wrapper: wrap });
    expect(screen.getByText('1 of 2')).toBeTruthy(); expect(screen.queryByLabelText('Previous image')).toBeNull();
    fireEvent.press(screen.getByLabelText('Next image'));
    expect(screen.getByText('2 of 2')).toBeTruthy(); expect(screen.queryByLabelText('Next image')).toBeNull();
    fireEvent.press(screen.getByLabelText('Previous image')); expect(screen.getByText('1 of 2')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Close')); expect(onClose).toHaveBeenCalledTimes(1);
    view.rerender(<ImageLightbox images={['https://example.test/1.jpg']} startIndex={null} onClose={onClose} />);
    expect(screen.queryByLabelText('Close')).toBeNull();
  });

  test('Poster exposes the event summary and renders its fitted title after layout', () => {
    render(<Poster title="Dinner party" theme="ocean" open place="Town hall" line="Join us" stickers={[{ label: '8 going' }]} wobble={false} />, { wrapper: wrap });
    const poster = screen.getByRole('image', { name: 'Join us. Dinner party. TIME TBD, Town hall. 8 going' });
    fireEvent(poster, 'layout', { nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } } });
    expect(screen.getByText('TOWN HALL')).toBeTruthy(); expect(screen.getByText('8 going')).toBeTruthy();
    expect(screen.getAllByText(/DINNER|PARTY/).map((node) => node.props.children).join(' ')).toBe('DINNER PARTY');
  });

  test('Poster photo, thumbnail and glow variants render with unknown theme fallback', () => {
    render(<><Poster title="Picnic" theme="unknown" imageUrl="https://example.test/cover.jpg" /><PosterThumb title="Picnic" theme={null} small /><PosterGlow theme="ocean" fill /><PosterGlow theme="ocean" imageUrl="https://example.test/cover.jpg" /></>, { wrapper: wrap });
    expect(screen.getByRole('image', { name: 'Picnic' })).toBeTruthy();
  });

  test('EventHeader renders subtitle, trailing content and back callback', () => {
    const onBack = jest.fn();
    render(<EventHeader title="Dinner" theme="ocean" subtitle="Photos" onBack={onBack} right={<Text>Share</Text>} />, { wrapper: wrap });
    expect(screen.getByRole('header', { name: 'Dinner' })).toBeTruthy(); expect(screen.getByText('Photos')).toBeTruthy();
    expect(screen.getByText('Share')).toBeTruthy(); fireEvent.press(screen.getByLabelText('Back')); expect(onBack).toHaveBeenCalledTimes(1);
  });
});

test('fitTitle preserves every word within three lines and the configured size limits', () => {
  for (const title of ['', 'Dinner', 'A very long gathering with all our friends', 'SUPERCALIFRAGILISTICEXPIALIDOCIOUS']) {
    const fit = fitTitle(title, 240, 150, 64);
    expect(fit.lines.join(' ')).toBe(title.toUpperCase());
    expect(fit.lines.length).toBeLessThanOrEqual(3); expect(fit.size).toBeGreaterThanOrEqual(12); expect(fit.size).toBeLessThanOrEqual(64);
  }
  expect(fitTitle('Dinner', 0, 150, 64)).toEqual({ lines: ['DINNER'], size: 12 });
});

test('posterDate marks open and undated events as time to be decided', () => {
  expect(posterDate(null)).toBe('TIME TBD'); expect(posterDate('2026-12-11T12:00:00Z', true)).toBe('TIME TBD');
  expect(posterDate('2026-12-11T12:00:00Z')).toMatch(/FRI|SAT/);
});
