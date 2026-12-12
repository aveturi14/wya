import { eventTheme, leadColour } from '@/constants/eventThemes';
import { Fonts, Space, TOUCH } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { Text, View } from 'react-native';
import PressableScale from './PressableScale';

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
 */
export default function ActionTiles({ tiles, theme: name }: { tiles: Tile[]; theme?: string | null }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const t = eventTheme(name);
  const lead = leadColour(t).lead;
  return (
    <View style={styles.row}>
      {tiles.map((tile) => {
        const fg = tile.main ? t.posterInk : theme.colors.text;
        return (
          <PressableScale
            key={tile.label}
            onPress={tile.onPress}
            style={[styles.tile, { backgroundColor: tile.main ? lead : theme.colors.surfaceAlt }]}
            hoverStyle={styles.hover}
            accessibilityLabel={tile.label}
          >
            {tile.art ?? (tile.icon && <Ionicons name={tile.icon} size={20} color={fg} />)}
            <Text style={[styles.label, { color: fg }]} numberOfLines={1}>{tile.label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', gap: Space.sm },
  tile: { flex: 1, minHeight: TOUCH + 20, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', gap: 5 },
  label: { fontFamily: Fonts.bodySemiBold, fontSize: 12.5 },
  hover: { opacity: 0.88 },
}));
