import { confirmAction } from '@/lib/alert';
import { router } from 'expo-router';

/** The database refused because the person asking to be paid has no PayID: offer to add one. */
export async function offerPayidSetup(message: string) {
  if (await confirmAction('Add your PayID first', message, 'Add PayID')) router.push('/account?payid=1');
}
