import { Motion } from '@/constants/motion';
import { ReactNode, useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeInUp, FadeOut } from 'react-native-reanimated';

/**
 * The ids that were already there when a list first loaded. Anything not in it
 * arrived live. Null until `ready`.
 * shortcut: an empty chat's first message doesn't animate (empty and loading look
 * the same here); pass a real "loaded" flag if that ever matters.
 */
export function useFirstIds(ids: string[], ready: boolean) {
  const [first, setFirst] = useState<Set<string> | null>(null);
  if (!first && ready) setFirst(new Set(ids));
  return first;
}

/** M10: a live arrival fades in and rises 8pt; a removed one fades out. Reanimated skips both under Reduce Motion. */
export default function LiveIn({ fresh, style, children }: { fresh: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Animated.View
      testID={fresh ? 'live-in' : undefined}
      entering={fresh ? FadeInUp.duration(Motion.fast).withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] }) : undefined}
      exiting={FadeOut.duration(Motion.fast)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}
