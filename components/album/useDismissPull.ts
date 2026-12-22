import { Motion } from '@/constants/motion';
import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

// A longer pull (or a quick flick) dismisses; anything shorter settles back
export const dismisses = (dy: number, vy: number) => dy > 120 || (dy > 40 && vy > 800);

/** M16: the photo follows the finger downwards while the backdrop fades. */
export function useDismissPull(open: boolean, onClose: () => void) {
  const { height } = useWindowDimensions();
  const y = useSharedValue(0);
  const dragging = useSharedValue(false);
  useEffect(() => { if (open) y.set(0); }, [open, y]);

  const pull = Gesture.Pan()
    .enabled(open)
    .runOnJS(true)
    // Downwards only; sideways stays with the paging list
    .activeOffsetY(12)
    .failOffsetX([-12, 12])
    .onStart(() => { dragging.set(true); })
    .onUpdate((e) => y.set(Math.max(0, e.translationY)))
    // onEnd may not fire on the web, so settle here
    .onFinalize((e) => {
      if (!dragging.get()) return;
      dragging.set(false);
      if (dismisses(e.translationY, e.velocityY)) onClose();
      else y.set(withSpring(0, Motion.settle));
    });

  const photo = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const backdrop = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, y.get() / (height / 2)) }));
  return { pull, photo, backdrop };
}
