import CollectForm from '@/components/collect/CollectForm';
import EventForm, { EventFormValues, InviteLinkValues } from '@/components/EventForm';
import PhoneGate from '@/components/PhoneGate';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { supabase } from '@/lib/supabase';
import * as Crypto from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function CreateScreen() {
  const router = useRouter();
  usePageTitle('Plan something');
  const { profile } = useAuth();
  // Changing the key remounts the form, so it starts fresh after each event
  const [formKey, setFormKey] = useState(0);
  const [eventId, setEventId] = useState(() => Crypto.randomUUID());
  // Collect money without an event (stage 1.1b)
  const [collecting, setCollecting] = useState(false);

  const create = async (values: EventFormValues, _removed: string[], { inviteLink, slots }: { inviteLink: InviteLinkValues; slots: string[] | null }) => {
    // One transaction; the same id on a retry means there's never a second event (#44)
    const limited = inviteLink.expiresAt || inviteLink.maxUses != null || inviteLink.requiresApproval;
    const { error } = await supabase.rpc('create_event', {
      p_event: { ...values, id: eventId },
      p_link: limited ? { expires_at: inviteLink.expiresAt, max_uses: inviteLink.maxUses, requires_approval: inviteLink.requiresApproval } : null,
      p_slots: slots?.map((starts_at) => ({ starts_at })) ?? null,
    });
    if (error) throw error;
    setEventId(Crypto.randomUUID());
    setFormKey((k) => k + 1);
    router.push(`/event/${eventId}`);
  };

  // Hosting needs a phone number on the account (#96); profile is null while it loads
  if (profile && !profile.phone) return <PhoneGate />;

  return (
    <>
      <EventForm
        key={formKey}
        heading="Plan something"
        subheading="Your poster builds itself as you type. You can change anything later."
        submitLabel="Create event"
        onSubmit={create}
        aside={
          <ListGroup>
            <ListRow
              icon="cash-outline"
              title="Just collecting money?"
              subtitle="Skip the event: get a link, everyone pays you before you book"
              chevron
              onPress={() => setCollecting(true)}
            />
          </ListGroup>
        }
      />
      <CollectForm
        visible={collecting}
        onClose={() => setCollecting(false)}
        onCreated={(id) => { setCollecting(false); router.push(`/collect/${id}`); }}
      />
    </>
  );
}
