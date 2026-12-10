// Reanimated and Worklets ship Jest mocks; PressableScale (every button) animates with them.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
