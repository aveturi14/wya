import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import IconButton from '@/components/ui/IconButton';
import Logo from '@/components/ui/Logo';
import PressableScale from '@/components/ui/PressableScale';
import { Motion } from '@/constants/motion';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLayout } from '@/hooks/useLayout';
import { setTabBarHidden, TAB_BAR_HEIGHT, TOP_BAR_TOP, useTabBarHidden, useTabBarOffset } from '@/hooks/useTabBarSpace';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useUnread } from '@/hooks/useUnread';
import { haptics } from '@/lib/haptics';
import { Ionicons } from '@expo/vector-icons';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

type IconName = keyof typeof Ionicons.glyphMap;
// The props Tabs passes to a custom tab bar (the type itself isn't exported publicly)
type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

// The bar is a fixed height, so its words stop growing here, as iOS's own tab bars do (#403)
const BAR_TEXT_SCALE = 1.3;

// Order matters: this is the order in the bottom bar. Photos isn't here: it keeps its route
// and is reached from Home (the Albums row) and You (Albums) on phones (decision 2).
export const TABS: { name: string; label: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'home', label: 'Events', icon: 'calendar-clear-outline', iconActive: 'calendar-clear' },
  { name: 'chats', label: 'Chats', icon: 'chatbubble-outline', iconActive: 'chatbubble' },
  { name: 'create', label: 'New event', icon: 'add', iconActive: 'add' },
  { name: 'money', label: 'Money', icon: 'wallet-outline', iconActive: 'wallet' },
  { name: 'account', label: 'You', icon: 'person-outline', iconActive: 'person' },
];

// The desktop top bar's centre pill: Photos and Activity join it (on phones Activity is the bell on Events)
type TopItem = { name: string; label: string; icon?: IconName; href?: string };
const TOP_ITEMS: TopItem[] = [
  { name: 'home', label: 'Events', icon: 'calendar-clear-outline', href: '/(tabs)/home' },
  { name: 'chats', label: 'Chats', icon: 'chatbubble-outline', href: '/(tabs)/chats' },
  { name: 'money', label: 'Money', icon: 'wallet-outline', href: '/(tabs)/money' },
  { name: 'photos', label: 'Photos', icon: 'images-outline', href: '/(tabs)/photos' },
  { name: 'activity', label: 'Activity', icon: 'notifications-outline', href: '/activity' },
];

/** The floating bottom bar on phones, the floating top bar on wide screens. */
export default function AppTabBar({ state, navigation }: BottomTabBarProps) {
  const { isWide } = useLayout();
  const router = useRouter();
  const badgeFor = useBadges();
  const activeName = state.routes[state.index]?.name;
  // Every tab opens with the bar showing
  useEffect(() => setTabBarHidden(false), [activeName]);

  const go = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) {
      // Activity isn't a tab; it's pushed on top
      const item = TOP_ITEMS.find((t) => t.name === name);
      if (item) router.push(item.href as any);
      return;
    }
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (name !== activeName && !event.defaultPrevented) {
      haptics.select();
      navigation.navigate(route.name);
    }
  };
  if (isWide) return <TopBar active={activeName} onPress={go} badgeFor={badgeFor} />;
  // On phones Photos is a page you go back from, with no bar (A1)
  return activeName === 'photos' ? null : <BottomBar active={activeName} onPress={go} badgeFor={badgeFor} />;
}

type BarProps = { active?: string; onPress: (name: string) => void; badgeFor: (name: string) => number | undefined };

function BottomBar({ active, onPress, badgeFor }: BarProps) {
  const { theme } = useTheme();
  const styles = useStyles();
  const bottom = useTabBarOffset();
  const c = theme.colors;
  // It slides off while you read down a page (#393), but never from under VoiceOver
  const hidden = useTabBarHidden();
  const screenReader = useScreenReader();
  const away = hidden && !screenReader;
  const shift = useSharedValue(0);
  useEffect(() => {
    // Far enough to take the shadow with it; leaving is quicker than arriving
    shift.set(withTiming(away ? TAB_BAR_HEIGHT + bottom + Space.xxl : 0, { duration: away ? Motion.fast : Motion.base }));
  }, [away, bottom, shift]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: shift.get() }] }));
  return (
    // Absolutely positioned, so the navigator reserves no space for it: pages scroll
    // behind the bar and show around its rounded ends. Tab pages pad their content
    // with useTabBarSpace() so the last item still clears it.
    <Animated.View testID="bottom-bar" style={[styles.bottomWrap, { bottom }, slide]}>
      <View style={[styles.bar, styles.bottomBar]} accessibilityRole="tablist">
        {TABS.map((tab) => {
          const focused = tab.name === active;
          if (tab.name === 'create') {
            return (
              <View key={tab.name} style={styles.bottomItem}>
                <PressableScale haptic={false} onPress={() => onPress(tab.name)} style={styles.createBtn} accessibilityLabel="Create event">
                  <Ionicons name="add" size={26} color={c.onPrimary} />
                </PressableScale>
              </View>
            );
          }
          const badge = badgeFor(tab.name);
          return (
            <PressableScale
              key={tab.name}
              haptic={false}
              onPress={() => onPress(tab.name)}
              style={styles.bottomItem}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={badge ? `${tab.label}, ${badge} unread` : tab.label}
            >
              <View>
                <Ionicons name={focused ? tab.iconActive : tab.icon} size={23} color={focused ? c.text : c.textMuted} />
                <Badge value={badge} />
              </View>
              <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[styles.bottomLabel, { color: focused ? c.text : c.textMuted }]}>{tab.label}</Text>
            </PressableScale>
          );
        })}
      </View>
    </Animated.View>
  );
}

// react-native-web always answers "yes", so only ask on phones
export function useScreenReader() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    AccessibilityInfo.isScreenReaderEnabled().then((enabled) => { if (enabled) setOn(true); });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => sub.remove();
  }, []);
  return on;
}

/**
 * The desktop top bar outside the tab navigator (event pages, Activity), so the
 * app keeps its navigation on wide screens wherever you are. Wrap the page in it: the
 * bar floats over the top and the page gets the room under it.
 */
export function WithTopBar({ children }: { children: ReactNode }) {
  const { isWide } = useLayout();
  const router = useRouter();
  const pathname = usePathname();
  const badgeFor = useBadges();
  // The event page has its own top bar (EventTopBar); edit and Manage keep this one
  if (!isWide || /^\/event\/(?!edit\/|manage\/)[^/]+$/.test(pathname)) return <>{children}</>;
  const active = pathname.startsWith('/activity') ? 'activity' : pathname.startsWith('/event') ? 'home' : undefined;
  return (
    <View style={{ flex: 1 }}>
      {children}
      <TopBar
        active={active}
        badgeFor={badgeFor}
        onPress={(name) => {
          const item = TOP_ITEMS.find((t) => t.name === name);
          if (name === 'create' || name === 'account') router.navigate(`/(tabs)/${name}` as any);
          else if (item) router.navigate(item.href as any);
        }}
      />
    </View>
  );
}

function useBadges() {
  const { chats, activity } = useUnread();
  return (name: string) => (name === 'chats' ? chats : name === 'activity' ? activity : undefined);
}

/**
 * The desktop top bar inside an event (#394): "Home" by the logo, the event's own tabs
 * in the middle, then the guest's •••, the bell and you. One menu, not two.
 */
export function EventTopBar<T extends string>({ tabs, value, onChange, onMore }: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  onMore?: () => void;
}) {
  const router = useRouter();
  const badgeFor = useBadges();
  return (
    <TopBar
      items={tabs.map((t) => ({ name: t.value, label: t.label }))}
      active={value}
      badgeFor={(name) => (name === 'chat' ? undefined : badgeFor(name))}
      onPress={(name) => {
        if (name === 'home') router.navigate('/(tabs)/home');
        else if (name === 'activity') router.push('/activity');
        else if (name === 'account') router.navigate('/(tabs)/account');
        else if (name !== value) { haptics.select(); onChange(name as T); }
      }}
      inEvent={{ onMore }}
    />
  );
}

/** Logo on the left, a pill in the middle (the app's pages, or one event's tabs), and you on the right. */
function TopBar({ active, onPress, badgeFor, items = TOP_ITEMS, inEvent }: BarProps & { items?: TopItem[]; inEvent?: { onMore?: () => void } }) {
  const { theme } = useTheme();
  const { profile, user } = useAuth();
  const styles = useStyles();
  const c = theme.colors;
  return (
    <View style={styles.topWrap} pointerEvents="box-none">
      <View style={styles.topLeft}>
        <PressableScale haptic={false} onPress={() => onPress('home')} style={styles.topLogo} accessibilityLabel="wya, home">
          <Logo size={26} />
        </PressableScale>
        {inEvent && <Button title="Home" icon="chevron-back" variant="soft" size="sm" onPress={() => onPress('home')} />}
      </View>
      <View style={styles.topCentre} pointerEvents="box-none">
        {items.length > 0 && <View style={[styles.bar, styles.topPill]} accessibilityRole="tablist">
          {items.map((item) => {
            const focused = item.name === active;
            const badge = badgeFor(item.name);
            return (
              <PressableScale
                key={item.name}
                haptic={false}
                scaleTo={0.97}
                onPress={() => onPress(item.name)}
                style={[styles.topItem, focused && styles.topItemOn]}
                hoverStyle={!focused && styles.topItemHover}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={badge ? `${item.label}, ${badge} unread` : item.label}
              >
                {item.icon && <Ionicons name={item.icon} size={16} color={focused ? c.background : c.textSecondary} />}
                <Text style={[styles.topLabel, { color: focused ? c.background : c.textSecondary }]}>{item.label}</Text>
                <Badge value={badge} inline />
              </PressableScale>
            );
          })}
        </View>}
      </View>
      <View style={styles.topRight}>
        {inEvent ? (
          <>
            {inEvent.onMore && <IconButton icon="ellipsis-horizontal" label="More" onPress={inEvent.onMore} />}
            <IconButton icon="notifications-outline" label="Activity" badge={badgeFor('activity')} onPress={() => onPress('activity')} />
          </>
        ) : (
          <PressableScale haptic={false} onPress={() => onPress('create')} style={styles.newEvent} hoverStyle={{ opacity: 0.88 }} accessibilityLabel="Create event">
            <Ionicons name="add" size={18} color={c.onPrimary} />
            <Text style={[theme.type.button, { color: c.onPrimary, fontSize: 14 }]}>New event</Text>
          </PressableScale>
        )}
        <PressableScale
          haptic={false}
          onPress={() => onPress('account')}
          style={[styles.me, active === 'account' && styles.meOn]}
          accessibilityRole="tab"
          accessibilityState={{ selected: active === 'account' }}
          accessibilityLabel="You"
        >
          <Avatar name={profile?.full_name ?? null} url={profile?.avatar_url} seed={user?.id ?? 'me'} size={36} />
        </PressableScale>
      </View>
    </View>
  );
}

function Badge({ value, inline }: { value?: number; inline?: boolean }) {
  const { theme } = useTheme();
  if (!value) return null;
  return (
    <View style={[
      { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: theme.colors.secondary, justifyContent: 'center', alignItems: 'center' },
      !inline && { position: 'absolute', top: -4, right: -10 },
    ]}>
      <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={{ fontFamily: Fonts.bodyBold, fontSize: 11, color: theme.colors.onSecondary }}>{value > 9 ? '9+' : value}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Frosted on the web and iOS-like everywhere: translucent, a hairline edge, a soft shadow in light
  bar: {
    backgroundColor: t.colors.bar,
    borderWidth: 1, borderColor: t.colors.barEdge,
    boxShadow: t.isDark ? '0px 10px 30px -12px rgba(0, 0, 0, 0.6)' : '0px 8px 24px -10px rgba(0, 0, 0, 0.16)',
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'saturate(160%) blur(16px)', WebkitBackdropFilter: 'saturate(160%) blur(16px)' } as object) : {}),
  },
  // box-none: taps in the gaps around the bar reach the page behind it
  bottomWrap: { position: 'absolute', left: Space.md + 2, right: Space.md + 2, pointerEvents: 'box-none' },
  bottomBar: { flexDirection: 'row', alignItems: 'center', height: TAB_BAR_HEIGHT, paddingHorizontal: 4, borderRadius: Radius.pill },
  bottomItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 52 },
  bottomLabel: { fontFamily: Fonts.bodySemiBold, fontSize: 12 },
  createBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: t.colors.primary, justifyContent: 'center', alignItems: 'center' },

  topWrap: {
    position: 'absolute', top: TOP_BAR_TOP, left: Space.xl, right: Space.xl, zIndex: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'box-none',
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  topLogo: { paddingVertical: 6, paddingHorizontal: 4, borderRadius: Radius.md },
  // Centred on the window, whatever the widths of the logo and the right-hand group
  topCentre: { ...({ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const), alignItems: 'center', justifyContent: 'center' },
  topPill: { flexDirection: 'row', gap: 2, padding: 5, borderRadius: Radius.pill },
  topItem: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 9, paddingHorizontal: 15, borderRadius: Radius.pill },
  topItemOn: { backgroundColor: t.colors.text },
  topItemHover: { backgroundColor: t.colors.surfaceAlt },
  topLabel: { fontFamily: Fonts.bodySemiBold, fontSize: 14 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: Space.md - 2 },
  newEvent: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 16, borderRadius: Radius.pill, backgroundColor: t.colors.primary },
  me: { borderRadius: 22, padding: 2 },
  meOn: { borderWidth: 2, borderColor: t.colors.text, padding: 0 },
}));
