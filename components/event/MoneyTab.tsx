import BillsTab from '@/components/receipts/BillsTab';
import { showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { Obligation } from '@/lib/pledges';
import { freshChannel } from '@/lib/realtime';
import { uploadReceiptPhoto } from '@/lib/receipts';
import { supabase } from '@/lib/supabase';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

/** The Money tab (the value and links stay "bills"): the event's bills, live, and starting one. */
export default function MoneyTab({ eventId, userId, canStart, obligations, onPaid, focusTick }: {
  eventId: string;
  userId?: string;
  canStart: boolean;
  obligations: Obligation[];
  onPaid: () => void;
  focusTick: number;
}) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  // Bumped when someone ticks, confirms, adds or locks a bill on another phone (8.18)
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const filter = `event_id=eq.${eventId}`;
    const channel = freshChannel(`bills:${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipts', filter }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_claims', filter }, bump)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'receipt_claims' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_confirmations', filter }, bump)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [eventId]);

  // Split the bill item by item (8.18): the person who paid snaps the receipt, then checks the lines
  const startReceipt = async (how: 'camera' | 'library' | 'manual') => {
    if (!userId || starting) return;
    let path: string | null = null;
    if (how !== 'manual') {
      const pick = how === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      const result = await pick({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
      if (result.canceled || !result.assets[0]) return;
      setStarting(true);
      try {
        path = await uploadReceiptPhoto(eventId, userId, result.assets[0]);
      } catch (e) {
        setStarting(false);
        showAlert("Couldn't upload the photo", friendlyError(e, 'Try again'));
        return;
      }
    }
    setStarting(true);
    const { data, error } = await supabase.rpc('create_receipt', { p_event_id: eventId, p_image_path: path ?? undefined });
    setStarting(false);
    if (error) {
      if (path) supabase.storage.from('receipts').remove([path]);
      showAlert("Couldn't start the bill", error.message);
      return;
    }
    router.push(`/receipt/${data}`);
  };

  return (
    <BillsTab
      eventId={eventId}
      myId={userId}
      canStart={canStart}
      onStart={startReceipt}
      starting={starting}
      obligations={obligations}
      onPaid={onPaid}
      version={tick + focusTick}
    />
  );
}
