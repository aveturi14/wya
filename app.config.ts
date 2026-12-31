import { ConfigContext, ExpoConfig } from 'expo/config';

// app.json holds the real config. A bundle ID belongs to one Apple team, so each
// of us builds to our own phone under our own ID: IOS_BUNDLE_ID=com.you.wya.dev
//
// APP_VARIANT=staging (set by the "staging" profile in eas.json) makes "wya Staging": its own
// name, bundle ID, package and link scheme, so testers can keep it next to the real app (#54).
export default ({ config }: ConfigContext): ExpoConfig => {
  const staging = process.env.APP_VARIANT === 'staging';
  const bundleIdentifier = process.env.IOS_BUNDLE_ID || (staging ? `${config.ios?.bundleIdentifier}.staging` : undefined);
  // Without all three, Sentry's build steps are left out, so a build needs no Sentry account (#56)
  const sentryUpload = process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT;
  return {
    ...config,
    ...(sentryUpload && { plugins: [...(config.plugins ?? []), '@sentry/react-native/expo'] }),
    // The Expo organisation that owns the project (eas-cli warns without it)
    owner: 'abhiram2001s-team',
    ...(staging && { name: 'wya Staging', scheme: 'wya-staging' }),
    ios: { ...config.ios, ...(bundleIdentifier && { bundleIdentifier }) },
    android: { ...config.android, ...(staging && { package: `${config.android?.package}.staging` }) },
  } as ExpoConfig;
};
