import Button from '@/components/ui/Button';
import Logo from '@/components/ui/Logo';
import Poster from '@/components/ui/Poster';
import Screen, { MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import { useTopInset } from '@/components/ui/TabScreen';
import { Fonts, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

// Three example posters fanned out, so the first screen already shows what an invite looks like
const FAN = [
  { title: 'Rooftop Night', theme: 'sunset', rotate: '-9deg', top: 34, pos: { left: '2%' } },
  { title: 'Pub trivia', theme: 'lime', rotate: '8deg', top: 12, pos: { right: '2%' } },
] as const;

export default function WelcomeScreen() {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { isWide } = useLayout();
  usePageTitle('Plans that actually happen');
  // Clear the status bar on every phone; browsers (no inset) keep a little air
  const topInset = useTopInset();
  // Posters are sized in points, so they grow together on a laptop
  const k = isWide ? 1.4 : 1;

  const fan = (
    <Animated.View entering={FadeInDown.springify().damping(16)} style={[styles.fan, isWide && styles.fanWide]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {FAN.map((p) => (
        <View key={p.title} style={[styles.small, p.pos, { top: p.top * k, transform: [{ rotate: p.rotate }] }]}>
          <Poster title={p.title} theme={p.theme} height={200 * k} maxTitleSize={30 * k} wobble={false} />
        </View>
      ))}
      <View style={[styles.small, styles.front, { top: 66 * k }]}>
        <Poster title="30" theme="violet" line="Jess turns" height={214 * k} maxTitleSize={70 * k} stickers={[{ label: '8 going', tone: 'light' }]} />
      </View>
    </Animated.View>
  );

  const words = (
    <>
      <Animated.View entering={FadeInUp.delay(150).springify().damping(16)} style={styles.hero}>
        <Logo size={34} />
        <Text style={[theme.type.display, isWide && styles.headlineWide]} accessibilityRole="header">
          Plans that <Text style={[styles.serif, isWide && styles.serifWide]}>actually</Text> happen.
        </Text>
        <Text style={theme.type.bodySecondary}>Invite your people. They RSVP. They show up.</Text>
      </Animated.View>

      <Animated.View entering={FadeInUp.delay(300).springify().damping(16)} style={[styles.actions, isWide && styles.actionsWide]}>
        <Button title="Get started" size="lg" onPress={() => router.push('/(auth)/register')} />
        <Button title="I already have an account" variant="soft" size="lg" onPress={() => router.push('/(auth)/login')} />
      </Animated.View>
    </>
  );

  return (
    <Screen
      maxWidth={isWide ? MAX_WIDE_CONTENT_WIDTH : undefined}
      style={[styles.container, { paddingTop: topInset + Space.lg }, isWide && styles.containerWide]}
      glow={{ theme: 'violet' }}
    >
      {/* Laptop: words and buttons on the left, the posters on the right, like the invite (D1) */}
      {isWide ? (
        <View style={styles.columns}>
          <View style={styles.left}>{words}</View>
          <View style={styles.right}>{fan}</View>
        </View>
      ) : (
        <>
          {fan}
          {words}
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  container: { paddingHorizontal: Space.lg, paddingBottom: Space.xl, justifyContent: 'flex-end', gap: Space.lg },
  containerWide: { justifyContent: 'center', paddingHorizontal: Space.xxl },
  columns: { flexDirection: 'row', alignItems: 'center', gap: Space.xxl, width: '100%', maxWidth: 1040, alignSelf: 'center' },
  left: { flex: 1, gap: Space.xl },
  right: { flex: 1 },
  fan: { height: 300, maxWidth: 420, width: '100%', alignSelf: 'center' },
  fanWide: { height: 420, maxWidth: 520 },
  small: { position: 'absolute', width: '52%' },
  front: { left: '22%', transform: [{ rotate: '-1deg' }] },
  hero: { gap: Space.md },
  serif: { fontFamily: Fonts.serif, fontSize: 40 },
  headlineWide: { fontSize: 56, lineHeight: 61 },
  serifWide: { fontSize: 66 },
  actions: { gap: Space.sm },
  actionsWide: { maxWidth: 360 },
}));
