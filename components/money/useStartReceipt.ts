import { showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { uploadReceiptPhoto } from '@/lib/receipts';
import { supabase } from '@/lib/supabase';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export type ReceiptHow = 'camera' | 'library' | 'manual';

/** Starts an itemised bill (8.18): the person who paid snaps the receipt (or types it), then checks the lines. */
export function useStartReceipt(userId: string | undefined) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);

  const start = async (eventId: string, how: ReceiptHow, description?: string, onStarted?: () => void) => {
    if (!userId || starting) return;
    let path: string | null = null;
    if (how !== 'manual') {
      const pick = how === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      let result: ImagePicker.ImagePickerResult;
      try {
        // launchCameraAsync refuses without permission and never asks for it itself
        if (how === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
          showAlert('Camera is off for wya', 'You can allow it in Settings.');
          return;
        }
        result = await pick({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
      } catch (e) {
        showAlert(how === 'camera' ? "Couldn't open the camera" : "Couldn't open your photos", friendlyError(e, 'Try again'));
        return;
      }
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
    const { data, error } = await supabase.rpc('create_receipt', { p_event_id: eventId, p_image_path: path ?? undefined, p_description: description || undefined });
    setStarting(false);
    if (error) {
      if (path) supabase.storage.from('receipts').remove([path]);
      showAlert("Couldn't start the bill", error.message);
      return;
    }
    onStarted?.();
    router.push(`/receipt/${data}`);
  };

  return { start, starting };
}
