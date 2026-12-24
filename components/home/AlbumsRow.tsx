import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { useMyAlbums } from '@/hooks/useMyAlbums';
import { makeStyles } from '@/hooks/useTheme';
import { Image } from 'expo-image';
import { View } from 'react-native';

/**
 * Home's way into albums (Photos isn't in the phone bar): the count and a small stack.
 * Nothing when you have no albums, or they couldn't be read; You → Albums is the other way in.
 */
export default function AlbumsRow({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const { albums, urls } = useMyAlbums();
  if (albums.length === 0) return null;
  // One picture per album, newest event first: its latest photo, or its cover while it has none
  const shots = albums
    .map((a) => (a.thumb_paths[0] ? urls[a.thumb_paths[0]] : a.cover_image))
    .filter((uri): uri is string => !!uri)
    .slice(0, 3);

  return (
    <ListGroup>
      <ListRow
        title="Albums"
        subtitle={albums.length === 1 ? '1 album' : `${albums.length} albums`}
        onPress={onPress}
        chevron={shots.length === 0}
        trailing={shots.length > 0 && (
          <View style={styles.stack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {shots.map((uri, i) => <Image key={i} testID="album-thumb" source={{ uri }} style={[styles.thumb, i > 0 && styles.overlap]} contentFit="cover" />)}
          </View>
        )}
      />
    </ListGroup>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { flexDirection: 'row' },
  thumb: { width: 36, height: 36, borderRadius: 9, borderWidth: 2, borderColor: t.colors.surface, backgroundColor: t.colors.surfaceAlt },
  overlap: { marginLeft: -12 },
}));
