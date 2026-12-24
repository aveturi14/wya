import PosterWall from '@/components/auth/PosterWall';
import Card from '@/components/ui/Card';
import IconButton from '@/components/ui/IconButton';
import { MAX_CONTENT_WIDTH, MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import TabScreen, { useTopInset } from '@/components/ui/TabScreen';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { TOP_BAR_SPACE } from '@/hooks/useTabBarSpace';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { gradient } from '@/lib/gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ReactNode, useRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Shared frame for sign-in and password resets: a heading whose last word is set in the serif
 * ("Check your *email*"), a line under it and the form. On a phone the moving posters stay
 * behind every step and only the foot of the screen changes: the first screen (`hero`) fades
 * out of them, later steps sit on a panel. A laptop has no posters: one card, beside `hero`
 * when there is one.
 */
export default function AuthShell({ heading, accent, subheading, error, notice, hero, back = true, children, footer }: {
  heading?: string;
  accent?: string; // the serif word after the heading
  subheading?: string;
  error?: string;
  notice?: string;
  hero?: ReactNode; // the wordmark and headline of the first screen
  back?: boolean;
  children: ReactNode;
  footer?: ReactNode; // under the form
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { isWide } = useLayout();
  const insets = useSafeAreaInsets();
  const topInset = useTopInset();
  const scroll = useRef<ScrollView>(null);

  const form = (
    <View style={styles.block}>
      {!!heading && (
        <View style={{ gap: Space.sm }}>
          <Text style={theme.type.title} accessibilityRole="header">
            {heading}{accent ? <Text style={styles.serif}> {accent}</Text> : null}
          </Text>
          {!!subheading && <Text style={theme.type.bodySecondary}>{subheading}</Text>}
        </View>
      )}
      {!!error && (
        <View style={styles.banner} accessibilityLiveRegion="polite">
          <Ionicons name="alert-circle-outline" size={17} color={theme.colors.dangerText} />
          <Text style={[theme.type.value, { color: theme.colors.dangerText, flex: 1 }]}>{error}</Text>
        </View>
      )}
      {!!notice && (
        <View style={styles.banner} accessibilityLiveRegion="polite">
          <Ionicons name="mail-outline" size={17} color={theme.colors.successText} />
          <Text style={[theme.type.value, { flex: 1 }]}>{notice}</Text>
        </View>
      )}
      <View style={styles.form}>{children}</View>
      {footer}
    </View>
  );

  const backButton = back && (
    <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/welcome'))} />
  );

  if (!isWide) {
    const foot = { paddingBottom: Math.max(insets.bottom, Space.lg) };
    const solid = theme.colors.background;
    return (
      <View style={styles.page}>
        <PosterWall />
        {/* Later steps dim the posters a little, so the panel reads first */}
        {!hero && <View style={styles.veil} pointerEvents="none" />}
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {/* The foot stays in view as the keyboard rises; dragging down puts it away */}
          <ScrollView ref={scroll} onLayout={() => scroll.current?.scrollToEnd({ animated: false })} contentContainerStyle={[styles.dock, { paddingTop: topInset }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
            {hero ? (
              <>
                <View style={[styles.fade, gradient(`linear-gradient(180deg, ${solid}00 0%, ${solid}D1 66%, ${solid} 100%)`)]} pointerEvents="none" />
                <View style={[styles.solid, foot]}>
                  <View style={[styles.narrow, { gap: Space.xl }]}>{hero}{form}</View>
                </View>
              </>
            ) : (
              <View style={[styles.panel, foot]}>
                <View style={styles.narrow}>{form}</View>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
        {!!backButton && <View style={[styles.back, { top: topInset + Space.sm }]}>{backButton}</View>}
      </View>
    );
  }

  return (
    // TabScreen (without the tab bar) gives the safe-area spacing and keyboard lift
    <TabScreen withTabBar={false} keyboardAvoiding maxWidth={MAX_WIDE_CONTENT_WIDTH}
      contentContainerStyle={styles.contentWide} keyboardShouldPersistTaps="handled">
      {!!backButton && <View style={{ alignSelf: 'flex-start' }}>{backButton}</View>}
      <View style={styles.wide}>
        {!!hero && <View style={styles.beside}>{hero}</View>}
        <View style={styles.column}><Card style={{ padding: Space.xl }}>{form}</Card></View>
      </View>
    </TabScreen>
  );
}

const useStyles = makeStyles((t) => ({
  page: { flex: 1, backgroundColor: t.colors.background },
  fill: { flex: 1 },
  dock: { flexGrow: 1, justifyContent: 'flex-end' },
  narrow: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  veil: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.colors.background, opacity: 0.18 },
  fade: { height: 170 },
  // Up 1pt, over the fade's edge: at a fractional height the posters showed through the join
  solid: { backgroundColor: t.colors.background, paddingHorizontal: Space.lg, marginTop: -1 },
  panel: {
    backgroundColor: t.colors.sheet, borderTopLeftRadius: 30, borderTopRightRadius: 30,
    paddingHorizontal: Space.lg, paddingTop: Space.xl, boxShadow: '0px -10px 34px -12px rgba(0, 0, 0, 0.45)',
  },
  back: { position: 'absolute', left: Space.lg },
  // As much room below as the top padding takes, so the middle is the middle
  contentWide: { flexGrow: 1, paddingHorizontal: Space.xxl, paddingTop: Space.md, paddingBottom: TOP_BAR_SPACE, gap: Space.lg },
  wide: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.xxl * 2 },
  beside: { flex: 1, maxWidth: 460 },
  column: { width: 400 },
  block: { gap: Space.lg },
  serif: { fontFamily: Fonts.serif, fontSize: 31 },
  banner: { flexDirection: 'row', gap: Space.sm, alignItems: 'flex-start', borderRadius: Radius.md, padding: Space.md, backgroundColor: t.colors.surfaceAlt },
  form: { gap: Space.md },
}));
