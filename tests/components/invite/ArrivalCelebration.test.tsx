// M3 on the event page: arriving after "I'm in" celebrates once (J2 #316).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import ArrivalCelebration from '@/components/event/ArrivalCelebration';
import PopSticker from '@/components/invite/PopSticker';
import { haptics } from '@/lib/haptics';
import { act, render, screen } from '@testing-library/react-native';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/lib/haptics', () => ({ haptics: { success: jest.fn(), warning: jest.fn(), tap: jest.fn(), select: jest.fn() } }));

beforeEach(() => (haptics.success as jest.Mock).mockClear());
afterEach(() => jest.useRealTimers());

describe('ArrivalCelebration', () => {
  test('one success haptic, and the "see you there!" sticker', () => {
    render(<ArrivalCelebration colors={['#FF7A3D', '#FF2E7A']} />);
    expect(haptics.success).toHaveBeenCalledTimes(1);
    expect(screen.getByText('see you there!')).toBeTruthy();
  });

  test('the sticker is news, so it leaves after a few seconds', () => {
    jest.useFakeTimers();
    render(<ArrivalCelebration colors={['#FF7A3D', '#FF2E7A']} />);
    act(() => { jest.advanceTimersByTime(4100); });
    expect(screen.queryByText('see you there!')).toBeNull();
  });

  test('a re-render does not celebrate again', () => {
    const view = render(<ArrivalCelebration colors={['#FF7A3D', '#FF2E7A']} />);
    view.rerender(<ArrivalCelebration colors={['#FF7A3D', '#FF2E7A']} />);
    expect(haptics.success).toHaveBeenCalledTimes(1);
  });
});

describe('PopSticker', () => {
  test('shows its label', () => {
    render(<PopSticker label="Hana invited you" />);
    expect(screen.getByText('Hana invited you')).toBeTruthy();
  });
});
