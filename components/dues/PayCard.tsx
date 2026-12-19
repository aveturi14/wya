import PayIdCard from '@/components/collect/PayIdCard';
import Card from '@/components/ui/Card';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { formatMoney, Obligation } from '@/lib/pledges';
import { Text } from 'react-native';

/**
 * "You owe Hannah $5": pay them by PayID and say you've paid. Guest only. Moved here from
 * `components/pledges/` (J9): pledges can't be created any more, so the excuse form is gone.
 */
export default function PayCard({ obligation, onChange }: { obligation: Obligation; onChange: () => void }) {
  const { theme } = useTheme();
  const who = obligation.other_name?.split(' ')[0] ?? 'the host';

  // An excuse sent before pledges were switched off still waits on the host
  if (obligation.status === 'excuse_pending') {
    return (
      <Card style={{ gap: Space.sm }}>
        <Text style={theme.type.heading}>Excuse sent</Text>
        <Text style={theme.type.bodySecondary}>{who} will decide whether to let you off the {formatMoney(obligation.amount_cents)} for {obligation.event_title}.</Text>
      </Card>
    );
  }
  if (obligation.status !== 'owed' && obligation.status !== 'disputed') return null;
  return <PayIdCard obligation={obligation} onChange={onChange} />;
}
