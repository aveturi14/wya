import { Answer, answerWords } from '@/components/ui/AnswerButtons';
import Button from '@/components/ui/Button';
import { ListGroup } from '@/components/ui/ListRow';
import PressableScale from '@/components/ui/PressableScale';
import Sheet from '@/components/ui/Sheet';
import StatusLine from '@/components/ui/StatusLine';
import { Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { EventWithRole, movedFrom } from '@/hooks/useMyEvents';
import { useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { movedTo } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { format } from 'date-fns';
import { useState } from 'react';
import { Text, View } from 'react-native';

const ANSWERS: [Answer, 'yes' | 'maybe' | 'no'][] = [['going', 'yes'], ['maybe', 'maybe'], ['not_going', 'no']];

/** "Still coming?" for several events at once (#581, 1c): soonest first. Tapping a name opens that event. */
export default function MovedEvents({ visible, events, onClose, onOpen, onAnswered }: {
  visible: boolean;
  events: EventWithRole[];
  onClose: () => void;
  onOpen: (id: string) => void;
  onAnswered: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Still coming?" subtitle={`${events.length} events changed date. You keep your answer until you change it.`}>
      <ListGroup tone="alt">
        {events.map((e) => <MovedRow key={e.id} event={e} onOpen={() => onOpen(e.id)} onAnswered={onAnswered} />)}
      </ListGroup>
    </Sheet>
  );
}

function MovedRow({ event, onOpen, onAnswered }: { event: EventWithRole; onOpen: () => void; onAnswered: () => void }) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [answered, setAnswered] = useState<Answer | null>(null);
  const [saving, setSaving] = useState(false);
  const was = movedFrom(event);
  const words = answerWords(event.rsvpStatus === 'maybe' ? 'maybe' : 'yes');

  const answer = async (a: Answer, status: 'yes' | 'maybe' | 'no') => {
    setSaving(true);
    const { data, error } = await supabase.from('rsvps').update({ status }).eq('event_id', event.id).eq('user_id', user!.id).select('id');
    setSaving(false);
    if (error?.hint === 'event_full') return showAlert('This event is full', "It's reached its guest limit. You can still say Maybe.");
    if (error || !data?.length) return showAlert('Could not update RSVP', error?.message ?? 'Open the event and try again.');
    setAnswered(a);
    onAnswered();
  };

  return (
    <View style={{ padding: Space.md, gap: Space.sm }}>
      <PressableScale onPress={onOpen} haptic={false} scaleTo={0.99} accessibilityLabel={`Open ${event.title}`}>
        <Text style={theme.type.value}>{event.title}</Text>
        <Text style={theme.type.caption}>
          <Text style={{ color: theme.colors.text }}>{format(new Date(event.date), 'EEE d MMM · h:mm a')}</Text>
          {was && ` · Was ${movedTo(new Date(event.date), was)}`}
        </Text>
      </PressableScale>
      {answered ? <StatusLine answer={answered} onChange={() => setAnswered(null)} /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
          {ANSWERS.map(([a, status]) => (
            <Button key={a} title={words[a]} size="sm" variant="line" disabled={saving} onPress={() => answer(a, status)} accessibilityLabel={`${words[a]}: ${event.title}`} />
          ))}
        </View>
      )}
    </View>
  );
}
