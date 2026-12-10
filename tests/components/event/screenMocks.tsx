// Stand-ins shared by the screen tests (Home, Chats, Activity): page chrome that needs the
// safe area, the layout and the tab bar, none of which is what these tests are about.
//   jest.mock('@/components/ui/TabScreen', () => require('./screenMocks').tabScreen);
import type { ReactElement, ReactNode } from 'react';
import { type RefreshControlProps, ScrollView, View } from 'react-native';

const Page = ({ children, refreshControl }: { children: ReactNode; refreshControl?: ReactElement<RefreshControlProps> }) => (
  <ScrollView refreshControl={refreshControl}>{children}</ScrollView>
);
export const tabScreen = { __esModule: true, default: Page, useTopInset: () => 0 };
export const screen = { __esModule: true, default: ({ children }: { children: ReactNode }) => <View>{children}</View>, MAX_WIDE_CONTENT_WIDTH: 1200, MAX_CONTENT_WIDTH: 720 };
export const topBar = { WithTopBar: ({ children }: { children: ReactNode }) => <>{children}</> };

/**
 * A chainable stand-in for a Supabase query: every method returns the same object and
 * awaiting it gives `result`, so `.select().eq().neq()` all resolve the same way.
 */
export function query(result: unknown, calls: unknown[][] = []) {
  const q: any = new Proxy({}, {
    get: (_t, prop) => (prop === 'then' ? (res: (v: unknown) => unknown) => Promise.resolve(result).then(res) : (...args: unknown[]) => { calls.push([prop, ...args]); return q; }),
  });
  return q;
}
