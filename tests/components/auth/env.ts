// What the auth screens need from the native world. Import first in each test file.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// Reanimated's mock (setup.ts) has no useReducedMotion; the poster glow asks for it
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => true }));
