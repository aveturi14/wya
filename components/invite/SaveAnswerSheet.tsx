import EmailCodeSignIn from '@/components/EmailCodeSignIn';
import { Answer } from '@/components/ui/AnswerButtons';

/**
 * "Save your answer" (W1) and "Check your email" (W2): the invite's words on the shared sign-in
 * sheet. The caller owns the chosen answer, so it survives the code step and the session that follows.
 */
export default function SaveAnswerSheet({ visible, onClose, answer, eventTitle, hostFirst, requiresApproval }: {
  visible: boolean;
  onClose: () => void;
  answer: Answer;
  eventTitle: string;
  hostFirst: string;
  requiresApproval: boolean;
}) {
  const what = answer === 'going' ? `You're in for ${eventTitle}.` : answer === 'maybe' ? `You're a maybe for ${eventTitle}.` : `You can't make it to ${eventTitle}.`;
  const approval = requiresApproval && answer !== 'not_going' ? ` ${hostFirst} approves new guests, so this asks to join.` : '';
  return <EmailCodeSignIn visible={visible} onClose={onClose} lead="Save your" accent="answer" sub={`${what}${approval} We'll email you a code, no password.`} />;
}
