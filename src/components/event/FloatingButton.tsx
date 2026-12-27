import PressableScale from '@/components/ui/PressableScale';
import { Motion } from '@/constants/motion';
import { Space } from '@/constants/theme';
import { useTabBarOffset } from '@/hooks/useTabBarSpace';
import { useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { ReactNode, useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export const FLOATING_SIZE = 52;

/** The round button that floats bottom left (back) or right (•••) on a phone's event screens. */
export default function FloatingButton({ icon, label, onPress }: { icon: 'chevron-back' | 'ellipsis-horizontal'; label: string; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic={false}
      accessibilityLabel={label}
      style={{
        width: FLOATING_SIZE, height: FLOATING_SIZE, borderRadius: FLOATING_SIZE / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: theme.colors.surface,
        // A hairline, or in dark mode it vanishes into the card under it
        borderWidth: 1, borderColor: theme.colors.barEdge, ...theme.shadow(2),
      }}
    >
      <Ionicons name={icon} size={22} color={theme.colors.text} />
    </PressableScale>
  );
}

/** Where a floating button sits, and how it slides away while you read down the page (M23). */
export function FloatingSlot({ side, away, children }: { side: 'left' | 'right'; away: boolean; children: ReactNode }) {
  const bottom = useTabBarOffset();
  const shift = useSharedValue(0);
  useEffect(() => {
    shift.set(withTiming(away ? FLOATING_SIZE + bottom + Space.xxl : 0, { duration: away ? Motion.fast : Motion.base }));
  }, [away, bottom, shift]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: shift.get() }] }));
  return <Animated.View testID={`floating-${side}${away ? '-away' : ''}`} style={[{ position: 'absolute', bottom, [side]: Space.lg }, slide]}>{children}</Animated.View>;
}
