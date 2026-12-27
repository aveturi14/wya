import Answers from '@/components/auth/Answers';
import IconButton from '@/components/ui/IconButton';
import PressableScale from '@/components/ui/PressableScale';
import { MAX_CONTENT_WIDTH, MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import TabScreen, { useTopInset } from '@/components/ui/TabScreen';
import { Fonts, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { TOP_BAR_SPACE } from '@/hooks/useTabBarSpace';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useRouter } from 'expo-router';
import { ComponentProps, ReactNode, useEffect, useRef } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// The drawing's sizes (docs/redesign/SIGN-IN-AND-INVITES.md)
const SIDE = 20;
const FOOT = 38; // under the first screen's button, or the safe area if that's larger
const ABOVE_KEYBOARD = 14;

/**
 * Shared frame for sign-in, the name step and password resets: one question per page (#433).
 * On a phone what you read is at the top and the button is at the bottom, right above the
 * keyboard; `welcome` is the foot of the first screen, under "wya." and its changing answer.
 * A laptop keeps those words on the left and puts the question in a card.
 */
export default function AuthShell({ heading, subheading, error, notice, back = true, onBack, children, links, action, welcome, step, fade }: {
  heading?: string;
  subheading?: string;
  error?: string;
  notice?: string;
  back?: boolean;
  onBack?: () => void; // left out: the page before, or Welcome
  children?: ReactNode; // the box
  links?: ReactNode; // AuthLinks under the box
  action?: ReactNode; // the main button
  welcome?: ReactNode;
  step?: string; // with `fade`: sign-in's steps crossfade (M20)
  fade?: ComponentProps<typeof Animated.View>['style'];
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { isWide } = useLayout();
  const insets = useSafeAreaInsets();
  const topInset = useTopInset();

  // Each step starts at the top, however far down a short screen or large text had it
  const scroll = useRef<ScrollView>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [step]);

  // iOS has no live regions, so it has to be told
  useEffect(() => {
    if (error && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  const backButton = back && (
    <IconButton icon="chevron-back" label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/(auth)/welcome')))} />
  );
  const title = !!heading && (
    <View style={{ gap: isWide ? 14 : Space.sm }}>
      {/* Uncapped, the largest text breaks "What's" in the middle of the word */}
      <Text style={[theme.type.display, isWide && styles.cardHeading]} maxFontSizeMultiplier={2} accessibilityRole="header">{heading}</Text>
      {!!subheading && <Text style={[theme.type.bodySecondary, isWide ? styles.cardSub : styles.sub]}>{subheading}</Text>}
    </View>
  );
  const messages = (
    <>
      {!!error && <Text style={[theme.type.value, styles.error]} accessibilityRole="alert" accessibilityLiveRegion="polite">{error}</Text>}
      {!!notice && <Text style={[theme.type.value, styles.notice]} accessibilityLiveRegion="polite">{notice}</Text>}
    </>
  );

  if (!isWide) {
    const foot = Math.max(insets.bottom, FOOT);
    return (
      // The offset leaves 14 above the keyboard, and the foot's own gap when it's down
      <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={ABOVE_KEYBOARD - foot}>
        {/* Scrolls on a small phone or with large text; the button stays last */}
        <ScrollView ref={scroll} contentContainerStyle={{ flexGrow: 1, paddingTop: topInset, paddingBottom: foot }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
          <View style={styles.column}>
            <Animated.View style={[styles.grow, fade]}>
              <View key={step} style={styles.grow}>
                {welcome ? (
                  <>
                    <View style={[styles.above, !!backButton && styles.aboveBack]} />
                    <Answers />
                    <View style={styles.below} />
                    {welcome}
                    {!!backButton && <View style={styles.backOver}>{backButton}</View>}
                  </>
                ) : (
                  <>
                    {/* Kept when there's no back button, so every question starts at the same height */}
                    <View style={styles.backRow}>{backButton}</View>
                    <View style={styles.question}>{title}</View>
                    <View style={styles.box}>{children}{messages}</View>
                    {!!links && <View style={styles.links}>{links}</View>}
                    <View style={styles.below} />
                    {action}
                  </>
                )}
              </View>
            </Animated.View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    // TabScreen (without the tab bar) gives the safe-area spacing and keyboard lift
    <TabScreen withTabBar={false} keyboardAvoiding maxWidth={MAX_WIDE_CONTENT_WIDTH}
      contentContainerStyle={styles.contentWide} keyboardShouldPersistTaps="handled">
      <View style={styles.wide}>
        <View style={{ flex: 1 }}><Answers wide /></View>
        <View style={styles.card}>
          <Animated.View style={fade}>
            <View key={step} style={{ gap: 14 }}>
              {!!backButton && <View style={{ alignSelf: 'flex-start' }}>{backButton}</View>}
              {title}
              {children}
              {messages}
              {action}
              {!!links && <View style={styles.cardLinks}>{links}</View>}
            </View>
          </Animated.View>
        </View>
      </View>
    </TabScreen>
  );
}

/** A grey line that is tapped: 20 high in the layout, 44 to the finger. */
export function AuthLink({ title, onPress }: { title: string; onPress: () => void }) {
  const styles = useStyles();
  const { isWide } = useLayout();
  return (
    <PressableScale onPress={onPress} haptic={false} style={styles.link}>
      <Text style={[styles.linkText, isWide && styles.cardLinkText]}>{title}</Text>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  page: { flex: 1, backgroundColor: t.colors.background },
  column: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: SIDE },
  grow: { flexGrow: 1 },
  // "wya." starts 190 down; a shorter phone takes it out of this gap, never out of the words
  above: { height: 24, maxHeight: 190, flexGrow: 1000 },
  aboveBack: { height: 60 }, // never under the Back arrow that lies over this gap
  below: { minHeight: Space.lg, flexGrow: 1 },
  backRow: { height: 44, marginTop: Space.sm, alignItems: 'flex-start' },
  backOver: { position: 'absolute', top: Space.sm, left: 0 },
  question: { marginTop: 26 },
  sub: { fontSize: 16, lineHeight: 23 },
  box: { marginTop: Space.xl, gap: Space.sm },
  links: { marginTop: 18, gap: 18, alignItems: 'flex-start' },
  error: { fontSize: 14, color: t.colors.dangerText },
  notice: { fontSize: 14, color: t.colors.textSecondary },
  // As much room below as the top padding takes, so the middle is the middle
  contentWide: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: Space.xxl, paddingBottom: TOP_BAR_SPACE },
  wide: { width: '100%', maxWidth: 920, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 40 },
  card: {
    width: 380, padding: 22, borderRadius: 22, backgroundColor: t.colors.surface,
    boxShadow: t.isDark ? 'none' : '0px 14px 40px -18px rgba(0, 0, 0, 0.3)',
  },
  cardHeading: { fontSize: 23, lineHeight: 27, letterSpacing: -0.8 },
  cardSub: { fontSize: 14, lineHeight: 19 },
  cardLinks: { gap: 18, alignItems: 'center', paddingTop: Space.xs },
  // Padding taken back by the margin, at any text size
  link: { paddingVertical: 12, marginVertical: -12 },
  linkText: { ...t.type.value, color: t.colors.textSecondary },
  cardLinkText: { fontFamily: Fonts.bodySemiBold, fontSize: 14 },
}));
