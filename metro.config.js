// Expo's default, plus the ids that let Sentry match a stack trace to its source map (#56)
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname, { includeWebReplay: false });
