import { smsUrl, webUrl, whatsappUrl } from '@/lib/links';
import { Platform } from 'react-native';

// expo-linking needs the app manifest, which Jest doesn't have: stand in for createURL
jest.mock('expo-linking', () => ({ createURL: (p: string) => `wya://${p}` }));

const original = process.env.EXPO_PUBLIC_WEB_URL;
afterEach(() => { process.env.EXPO_PUBLIC_WEB_URL = original; });

test('INV-H9 invite links use the hosted web address when it is set, without doubling the slash', () => {
  process.env.EXPO_PUBLIC_WEB_URL = 'https://wya.test';
  expect(webUrl('invite/abc')).toBe('https://wya.test/invite/abc');
  expect(webUrl('/invite/abc')).toBe('https://wya.test/invite/abc');
});

test('INV-H9 without a web address the link falls back to the app scheme', () => {
  delete process.env.EXPO_PUBLIC_WEB_URL;
  expect(webUrl('/invite/abc')).toBe('wya://invite/abc');
});

test('INV-H9 the WhatsApp link encodes the message so spaces, & and # survive', () => {
  expect(whatsappUrl('Join us & bring #snacks')).toBe('https://wa.me/?text=Join%20us%20%26%20bring%20%23snacks');
});

test.each([['ios', 'sms:&body=hi%20there'], ['android', 'sms:?body=hi%20there']])('INV-H9 the Text link on %s uses that platform separator', (os, expected) => {
  const before = Platform.OS;
  Platform.OS = os as typeof Platform.OS;
  try { expect(smsUrl('hi there')).toBe(expected); } finally { Platform.OS = before; }
});
