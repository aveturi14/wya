import { showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { Event } from '@/lib/types';
import { format } from 'date-fns';
import * as Linking from 'expo-linking';
import { Alert, Platform, Share } from 'react-native';

export async function openDirections(address: string) {
  const query = encodeURIComponent(address);
  const web = `https://www.google.com/maps/search/?api=1&query=${query}`;
  const open = (url: string) => Linking.openURL(url).catch(() => Linking.openURL(web));
  if (Platform.OS === 'web') { window.open(web, '_blank'); return; }
  // Android: the system lists whichever maps apps are installed
  if (Platform.OS === 'android') { open(`geo:0,0?q=${query}`); return; }
  // iOS: Apple Maps, plus Google Maps and Waze if they're installed
  const apps = [
    { text: 'Google Maps', url: `comgooglemaps://?q=${query}` },
    { text: 'Waze', url: `waze://?q=${query}` },
  ];
  const installed = (await Promise.all(apps.map(async (a) => ((await Linking.canOpenURL(a.url).catch(() => false)) ? a : null))))
    .filter((a): a is (typeof apps)[number] => a !== null);
  if (installed.length === 0) { open(`maps:?q=${query}`); return; }
  Alert.alert('Get directions', 'Choose your maps app', [
    { text: 'Apple Maps', onPress: () => open(`maps:?q=${query}`) },
    ...installed.map((a) => ({ text: a.text, onPress: () => open(a.url) })),
    { text: 'Cancel', style: 'cancel' as const },
  ]);
}

export async function shareInvite(event: Event, hostName: string | null | undefined, inviteCode: string) {
  try {
    // The hosted web app opens for anyone, with or without the app installed
    const inviteUrl = process.env.EXPO_PUBLIC_WEB_URL
      ? `${process.env.EXPO_PUBLIC_WEB_URL}/invite/${inviteCode}`
      : Linking.createURL(`invite/${inviteCode}`);
    const inviter = hostName ? `${hostName} invited you` : "You're invited";
    // An open event's date is only its earliest candidate until the host sets the time (#308)
    const when = event.kind === 'open' ? '' : ` on ${format(new Date(event.date), 'EEE, MMM d')}`;
    const shareMessage = `${inviter} to ${event.title}${when}: ${inviteUrl}`;
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: event.title, text: shareMessage, url: inviteUrl });
      } else {
        // fallback: show the link in a prompt so user can copy manually
        window.prompt('Copy invite link:', inviteUrl);
      }
    } else {
      await Share.share({ message: shareMessage });
    }
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError') {
      showAlert('Share failed', friendlyError(e, 'Could not open share sheet'));
    }
  }
}
