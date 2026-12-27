import { Avatar } from '@/components/ui/Avatar';
import Logo from '@/components/ui/Logo';
import { fitTitle } from '@/components/ui/Poster';
import PressableScale, { HOVER_DIM } from '@/components/ui/PressableScale';
import { useTopInset } from '@/components/ui/TabScreen';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { makeStyles } from '@/hooks/useTheme';
import { Image } from 'expo-image';
import { ReactNode, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

/**
 * What every link page shares (#436, decision 30): who sent it at the top, the small event card,
 * and the laptop's two columns. The invite and the money link use them.
 */

// The drawing's card shadow, light only
export const cardShadow = (isDark: boolean) => (isDark ? 'none' : '0px 8px 28px -14px rgba(0, 0, 0, 0.18)');

/** The top line of a link: a face, the sender's full name and what they did. "wya." sits here on phones only. */
export function SenderLine({ name, line, seed, url }: { name: string | null; line: string; seed: string; url?: string | null }) {
  const styles = useStyles();
  const { isWide } = useLayout();
  return (
    <View style={styles.sender}>
      <Avatar name={name ?? 'Someone'} url={url} seed={seed} size={52} />
      <View style={{ flex: 1 }}>
        <Text style={styles.name}>{name ?? 'Someone'}</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
      {!isWide && <View style={styles.mark} accessible accessibilityLabel="wya"><Logo size={20} /></View>}
    </View>
  );
}

/** An event title in the poster face, shrunk to fit and never past three lines. */
export function EventTitle({ title, size, leading, tracking }: { title: string; size: number; leading: number; tracking: number }) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const fit = fitTitle(title, width, size * 0.88 * 3, size, 14, tracking);
  const fontSize = width > 0 ? fit.size : size;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Text
        style={[styles.title, { fontSize, lineHeight: Math.round(fontSize * leading), letterSpacing: fontSize * tracking }]}
        numberOfLines={3}
        allowFontScaling={false}
        accessibilityRole="header"
        accessibilityLabel={title}
      >
        {width > 0 && fit.fits ? fit.lines.join('\n') : title}
      </Text>
    </View>
  );
}

// EventPoster's cap for a tall photo (#425), and the height on a laptop
const PHOTO_MAX_HEIGHT = 420;
const PHOTO_WIDE_HEIGHT = 340;

/** A framed photo: 4:3 on a phone, 340 high on a laptop. A tall one (a flyer) is shown whole (#408). */
export function EventPhoto({ uri }: { uri: string }) {
  const styles = useStyles();
  const { isWide, height: screen } = useLayout();
  const [width, setWidth] = useState(0);
  const [loaded, setLoaded] = useState<{ uri: string; ratio: number } | null>(null); // width ÷ height
  const ratio = loaded?.uri === uri ? loaded.ratio : 1;
  // 40% of the screen on a phone keeps the words and buttons in view
  const maxHeight = isWide ? PHOTO_WIDE_HEIGHT : Math.min(PHOTO_MAX_HEIGHT, screen * 0.4);
  const tallWidth = ratio < 1 ? Math.min(width, maxHeight * ratio) : 0;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Image
        testID="event-photo"
        source={{ uri }}
        style={[styles.photo, isWide && { aspectRatio: undefined, height: PHOTO_WIDE_HEIGHT }, tallWidth > 0 && { width: tallWidth, height: undefined, aspectRatio: ratio, alignSelf: 'center' }]}
        contentFit="cover"
        onLoad={({ source }) => setLoaded({ uri, ratio: source.width / source.height })}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/** The small event card: the photo if there is one, the title and the date. */
export function EventMini({ title, imageUrl, when }: { title: string; imageUrl?: string | null; when: string }) {
  const styles = useStyles();
  return (
    <View style={styles.mini}>
      {!!imageUrl && <Image testID="event-thumb" source={{ uri: imageUrl }} style={styles.thumb} contentFit="cover" accessibilityIgnoresInvertColors />}
      <View style={{ flex: 1, gap: 5 }}>
        <EventTitle title={title} size={22} leading={0.94} tracking={-0.03} />
        <Text style={styles.miniWhen}>{when}</Text>
      </View>
    </View>
  );
}

/** A grey box of small print: the deposit, who approves, the money link's safety note. */
export function LinkNote({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.note}>
      <Text style={styles.noteText}>{children}</Text>
    </View>
  );
}

/** A grey line that is tapped, under a link page's buttons. */
export function QuietLink({ title, onPress }: { title: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} haptic={false} style={styles.quiet}>
      <Text style={styles.quietText}>{title}</Text>
    </PressableScale>
  );
}

/** A link page on a laptop: "wya." and Sign in above, what you read on the left, a card to act in on the right. */
export function LinkColumns({ onSignIn, children, aside }: { onSignIn?: () => void; children: ReactNode; aside: ReactNode }) {
  const styles = useStyles();
  const { width } = useLayout();
  const inset = useTopInset();
  return (
    <ScrollView contentContainerStyle={{ paddingTop: inset + 26, paddingBottom: Space.xxl, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
      <View style={{ width: Math.min(920, width - 64) }}>
        <View style={styles.topBar}>
          <View accessible accessibilityRole="header" accessibilityLabel="wya"><Logo size={26} /></View>
          {onSignIn && (
            <PressableScale onPress={onSignIn} haptic={false} hitSlop={4} style={styles.signIn} hoverStyle={HOVER_DIM} accessibilityLabel="Sign in">
              <Text style={styles.signInText}>Sign in</Text>
            </PressableScale>
          )}
        </View>
        <View style={styles.columns}>
          <View style={{ flex: 1, gap: 14 }}>{children}</View>
          <View style={[styles.aside, STICKY]}>{aside}</View>
        </View>
      </View>
    </ScrollView>
  );
}

// Sticky is a web style (iPad keeps the card in place); the card never moves on hover (M17)
const STICKY = { position: 'sticky', top: 24 } as any;

const useStyles = makeStyles((t) => ({
  sender: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  name: { fontFamily: Fonts.display, fontSize: 19, lineHeight: 24, letterSpacing: -0.6, color: t.colors.text },
  line: { ...t.type.bodySecondary, lineHeight: 19 },
  mark: { alignSelf: 'flex-start' },
  // theme.type.poster has no colour of its own (#391)
  title: { ...t.type.poster, color: t.colors.text },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: Radius.lg },
  mini: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: Space.lg, borderRadius: 20, backgroundColor: t.colors.surface, boxShadow: cardShadow(t.isDark) },
  thumb: { width: 64, height: 64, borderRadius: 14 },
  miniWhen: { ...t.type.bodySecondary, fontSize: 14, lineHeight: 19 },
  note: { borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: t.colors.surfaceAlt },
  noteText: { ...t.type.bodySecondary, fontSize: 14, lineHeight: 19 },
  // 44 to the finger, 20 in the layout
  quiet: { alignSelf: 'center', paddingVertical: 12, marginVertical: -12, paddingHorizontal: Space.sm },
  quietText: { fontFamily: Fonts.bodySemiBold, fontSize: 14, lineHeight: 20, color: t.colors.textSecondary, textAlign: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  signIn: { borderRadius: Radius.pill, borderWidth: 1.5, borderColor: t.colors.outline, paddingVertical: 10, paddingHorizontal: 18 },
  signInText: { fontFamily: Fonts.bodySemiBold, fontSize: 15, color: t.colors.text },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 40, marginTop: 22 },
  aside: { width: 340, gap: 14, padding: 22, borderRadius: Radius.xl, backgroundColor: t.colors.surface, boxShadow: t.isDark ? 'none' : '0px 14px 40px -18px rgba(0, 0, 0, 0.3)' },
}));
