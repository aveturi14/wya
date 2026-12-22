import CollectForm from '@/components/collect/CollectForm';
import { openDirections } from '@/components/event/eventLinks';
import OpenEventSlots from '@/components/OpenEventSlots';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Chip from '@/components/ui/Chip';
import ImageLightbox from '@/components/ui/ImageLightbox';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import PressableScale from '@/components/ui/PressableScale';
import Sheet from '@/components/ui/Sheet';
import TextField from '@/components/ui/TextField';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { CollectionStatus, isLive } from '@/lib/collections';
import { Event, Rsvp } from '@/lib/types';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ReactElement, ReactNode, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

/** The Details tab under the tabs: place, money, who's going, the host's note and the venue. */
export default function DetailsTab({ event, rsvp, isHost, isGoing, userId, hostName, collection, money, whosGoing, nameOf, onChanged, onCollectionCreated, onSaveNote }: {
  event: Event;
  rsvp: Rsvp | null;
  isHost: boolean;
  isGoing: boolean;
  userId?: string;
  hostName: string;
  collection: { status: CollectionStatus } | null;
  // Phones only: on a laptop these two sit in the rail
  money?: { rows: ReactElement[]; card: ReactNode };
  whosGoing?: ReactNode;
  nameOf: (userId: string | null) => string | null;
  onChanged: () => void;
  onCollectionCreated: () => void;
  onSaveNote: (note: string) => Promise<boolean>;
}) {
  const { theme } = useTheme();
  const router = useRouter();
  const [venueViewer, setVenueViewer] = useState<number | null>(null); // index into event.venue_images
  const [collecting, setCollecting] = useState(false);
  const [note, setNote] = useState<string | null>(null); // the note sheet's draft; null when closed
  const answered = !isHost && (rsvp?.status === 'yes' || rsvp?.status === 'maybe' || rsvp?.status === 'no');
  const address = event.address; // null means the database withheld it

  return (
    <View style={{ gap: Space.lg }}>
      {event.kind === 'open' && (isHost || rsvp) && (
        <OpenEventSlots eventId={event.id} isHost={isHost} myId={userId} nameOf={nameOf} onLocked={onChanged} />
      )}

      <ListGroup>
        {address ? (
          <ListRow
            title={event.venue_name || address}
            titleLines={2}
            subtitle={event.venue_name ? address : undefined}
            subtitleLines={2}
            trailing={<Button title="Directions" size="sm" variant="soft" onPress={() => openDirections(address)} />}
          />
        ) : (
          <ListRow icon="lock-closed-outline" title="Address after you RSVP" subtitle={event.venue_name ?? undefined} />
        )}
        {money?.rows}
        {(event.contact_numbers?.length ?? 0) > 0 && <ListRow icon="call-outline" title={event.contact_numbers.join(' · ')} subtitle="Contact" />}
      </ListGroup>
      {money?.card}
      {whosGoing}

      {(!!event.description || !!event.notes || !!event.dress_code) && (
        <Card style={{ gap: Space.sm }}>
          <Text style={theme.type.label}>From {isHost ? 'you' : hostName}</Text>
          {!!event.description && <Text style={theme.type.body}>{event.description}</Text>}
          {!!event.notes && <Text style={theme.type.body}>{event.notes}</Text>}
          {!!event.dress_code && <Chip label={`Dress: ${event.dress_code}`} />}
        </Card>
      )}

      {(event.venue_images?.length ?? 0) > 0 && (
        <View style={{ gap: Space.sm }}>
          <Text style={theme.type.label}>The venue</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Space.sm }}>
            {event.venue_images.map((uri, i) => (
              <PressableScale key={uri} onPress={() => setVenueViewer(i)} accessibilityLabel="View photo">
                <Image source={{ uri }} style={{ width: 150, height: 104, borderRadius: Radius.md }} contentFit="cover" transition={200} recyclingKey={uri} />
              </PressableScale>
            ))}
          </ScrollView>
        </View>
      )}
      <ImageLightbox images={event.venue_images ?? []} startIndex={venueViewer} onClose={() => setVenueViewer(null)} />

      {answered && (
        <Button
          title={rsvp?.additional_details ? `Edit your note for ${hostName}` : 'Add a note for the host'}
          icon="create-outline"
          variant="ghost"
          size="sm"
          style={{ alignSelf: 'flex-start' }}
          onPress={() => setNote(rsvp?.additional_details ?? '')}
        />
      )}
      {isGoing && !(collection && isLive(collection.status)) && (
        <ListGroup>
          <ListRow
            icon="cash-outline"
            title="Collect money"
            subtitle="Everyone pays you their share before you book"
            chevron
            onPress={() => setCollecting(true)}
          />
        </ListGroup>
      )}

      {answered && (
        <Sheet
          visible={note !== null}
          onClose={() => setNote(null)}
          title={`A note for ${hostName}`}
          footer={<Button title="Save note" onPress={async () => { if (await onSaveNote(note ?? '')) setNote(null); }} />}
        >
          <TextField label="Your note" optional value={note ?? ''} onChangeText={setNote} placeholder="Dietary needs, +1s, running late…" multiline />
        </Sheet>
      )}
      {isGoing && (
        <CollectForm
          eventId={event.id}
          eventTitle={event.title}
          eventDate={event.kind === 'open' ? undefined : event.date}
          visible={collecting}
          onClose={() => setCollecting(false)}
          onCreated={(cid) => { setCollecting(false); onCollectionCreated(); router.push(`/collect/${cid}`); }}
        />
      )}
    </View>
  );
}
