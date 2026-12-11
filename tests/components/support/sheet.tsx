// A plain stand-in for the bottom sheet (its own gestures and animation belong to the ui tests).
// Used as: jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

export default function Sheet({ visible, title, subtitle, children, footer }: { visible: boolean; title?: ReactNode; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  if (!visible) return null;
  return (
    <View>
      {typeof title === 'string' ? <Text>{title}</Text> : title}
      {subtitle ? <Text>{subtitle}</Text> : null}
      {children}
      {footer}
    </View>
  );
}
