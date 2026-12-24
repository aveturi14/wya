import { eventLead, StoredTheme } from '@/constants/eventThemes';
import { Space, TOUCH } from '@/constants/theme';
import { useLargeText } from '@/hooks/useLargeText';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { Text, View } from 'react-native';
import PressableScale, { HOVER_DIM } from './PressableScale';

export type Tile = {
  label: string; // full words, never cut short ("Copy link", not "Cop…")
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  art?: ReactNode; // instead of an icon: the WhatsApp / Text circles on It's live and Invite
  main?: boolean; // the one filled tile, in the event's lead colour (Invite on the host's page)
};

/**
 * A row of big labelled tiles: the host's Invite · Remind · Manage (H5) and the
 * share row WhatsApp · Text · Copy link (H3, H4). Big targets, full labels.
 * No haptic: MOTION.md keeps them to answers, swatches and tabs.
 */
export default function ActionTiles({ tiles, theme: name }: { tiles: Tile[]; theme?: StoredTheme }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { lead, ink } = eventLead(name);
  const large = useLargeText(); // one under another, so every label stays whole (#403)
  return (
    <View style={[styles.row, large && styles.stack]}>
      {tiles.map((tile) => {
        const fg = tile.main ? ink : theme.colors.text;
        return (
          <PressableScale
            key={tile.label}
            onPress={tile.onPress}
            haptic={false}
            style={[styles.tile, large && styles.tileLarge, { backgroundColor: tile.main ? lead : theme.colors.surfaceAlt }]}
            hoverStyle={HOVER_DIM}
            accessibilityLabel={tile.label}
          >
            {tile.art ?? (tile.icon && <Ionicons name={tile.icon} size={20} color={fg} />)}
            <Text style={[styles.label, { color: fg }]} numberOfLines={large ? undefined : 1}>{tile.label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: Space.sm },
  tile: { flex: 1, minHeight: TOUCH + 20, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', gap: 5 },
  label: { ...t.type.button, fontSize: 12.5 },
  stack: { flexDirection: 'column' },
  tileLarge: { flex: 0 },
}));
