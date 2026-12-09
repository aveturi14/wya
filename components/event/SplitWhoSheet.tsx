import { Tick } from '@/components/InvitePeople';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import Sheet from '@/components/ui/Sheet';
import { useTheme } from '@/hooks/useTheme';
import { formatMoney } from '@/lib/pledges';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

export type SplitPerson = { id: string; name: string | null; avatarUrl?: string | null };

/**
 * "/split 120 Dinner": pick who shared it before it's sent, so someone who had none of it
 * isn't asked to pay. The payer is always in. onConfirm gets null when everyone is ticked
 * (the database then uses whoever is going), otherwise the picked people.
 */
export default function SplitWhoSheet({ visible, onClose, description, totalCents, people, payerId, busy, onConfirm }: {
  visible: boolean;
  onClose: () => void;
  description: string;
  totalCents: number;
  people: SplitPerson[]; // everyone going, the payer included
  payerId: string;
  busy: boolean;
  onConfirm: (participants: string[] | null) => void;
}) {
  const { theme } = useTheme();
  const [picked, setPicked] = useState<Set<string>>(new Set());

  // Start with everyone in each time it opens
  useEffect(() => { if (visible) setPicked(new Set(people.map((p) => p.id))); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) => {
    if (id === payerId) return;
    setPicked((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });
  };
  const n = picked.size;
  const each = n ? Math.round(totalCents / n) : 0;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Who's in?"
      subtitle={`${description} · ${formatMoney(totalCents)}`}
      footer={
        <>
          <Button
            title={n < 2 ? 'Pick at least one other person' : `Split between ${n} · about ${formatMoney(each)} each`}
            disabled={n < 2}
            loading={busy}
            onPress={() => onConfirm(n === people.length ? null : [...picked])}
          />
          <Text style={[theme.type.caption, { textAlign: 'center' }]}>Untick anyone who had none of it. They won't be asked to pay.</Text>
        </>
      }
    >
      <ListGroup tone="alt">
        {people.map((p) => {
          const on = picked.has(p.id);
          const me = p.id === payerId;
          return (
            <ListRow
              key={p.id}
              onPress={me ? undefined : () => toggle(p.id)}
              accessibilityLabel={`${p.name ?? 'Someone'}, ${me ? 'you paid, always in' : on ? 'in' : 'not in'}`}
              leading={<Avatar name={p.name} url={p.avatarUrl} seed={p.id} size={36} />}
              title={me ? `${p.name ?? 'You'} (you)` : p.name ?? 'Someone'}
              subtitle={me ? 'You paid, so you share it' : on ? `About ${formatMoney(each)}` : 'Not in this one'}
              trailing={<Tick on={on} />}
            />
          );
        })}
      </ListGroup>
    </Sheet>
  );
}
