/**
 * Site settings. While wya is in private development, every call to action
 * points at the waitlist instead of the app.
 */
export const site = {
  // Where this marketing site lives; used for link-preview image URLs. Set at deploy.
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'https://wya-gules.vercel.app',
  waitlistUrl: 'https://forms.gle/bUMfsBAf9rENZVwA8',
  email: 'wya.devteam@gmail.com',
} as const;
