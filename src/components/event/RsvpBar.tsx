import AnswerButtons, { Answer } from '@/components/ui/AnswerButtons';
import StatusLine from '@/components/ui/StatusLine';
import { Motion } from '@/constants/motion';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { isAnswerFixed } from '@/lib/events';
import { Event, Rsvp, RsvpStatus } from '@/lib/types';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

const TO_STATUS = { going: 'yes', maybe: 'maybe', not_going: 'no' } as const;
const TO_ANSWER = { yes: 'going', maybe: 'maybe', no: 'not_going' } as const;

/**
 * A guest's answer (B3): the three buttons until you answer, then one status line with
 * Change, which brings the buttons back (M5). I'm in stays from the start, and every answer once
 * the event is over (EVT-E24). Drawing only: saving is the page's job.
 */
export default function RsvpBar({ event, rsvp, spotsLeft, stacked, onAnswer }: {
  event: Event;
  rsvp: Rsvp;
  spotsLeft: number | null;
  stacked?: boolean; // the desktop rail
  onAnswer: (status: RsvpStatus) => Promise<boolean> | void;
}) {
  const { theme } = useTheme();
  const [changing, setChanging] = useState(false);
  // Only a change you make animates; arriving on the page doesn't
  const [touched, setTouched] = useState(false);
  const answered = rsvp.status === 'yes' || rsvp.status === 'maybe' || rsvp.status === 'no';
  const fixed = isAnswerFixed(event, rsvp.status);
  const asking = !answered || (changing && !fixed);

  const answer = async (a: Answer) => {
    setTouched(true);
    if ((await onAnswer(TO_STATUS[a])) !== false) setChanging(false);
  };

  return (
    <Animated.View key={asking ? 'ask' : 'line'} entering={touched ? FadeIn.duration(Motion.fast) : undefined}>
      <View style={{ gap: Space.sm }}>
        {asking ? (
          <AnswerButtons theme={event.theme} photo={!!event.cover_image} stacked={stacked} onAnswer={answer} />
        ) : (
          <StatusLine answer={TO_ANSWER[rsvp.status as keyof typeof TO_ANSWER]} onChange={fixed ? undefined : () => { setTouched(true); setChanging(true); }} />
        )}
        {spotsLeft != null && rsvp.status !== 'yes' && !fixed && (
          <Text style={[theme.type.caption, spotsLeft === 0 && { color: theme.colors.dangerText }]}>
            {spotsLeft === 0 ? "It's full. You can still say Maybe." : spotsLeft === 1 ? '1 spot left' : `${spotsLeft} spots left`}
          </Text>
        )}
      </View>
    </Animated.View>
  );
}
