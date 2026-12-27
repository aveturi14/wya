// Native modules every component test needs stood in for. A test that needs a different
// answer mocks the module again in its own file (that wins over this one).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
// Reanimated's own mock has no useReducedMotion; PressableScale and the other animated pieces ask for it.
// Motion on (false) by default; a test about reduced motion mocks it to true locally.
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// Sheet's drag-to-close has no native gesture module here: let its children render as they are
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureHandlerRootView: require('react-native').View,
  GestureDetector: ({ children }: { children: unknown }) => children,
}));

// React Native's test default is double-size text; run at normal size unless a test sets `fontScale` (#403)
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 750, height: 1334, scale: 2, fontScale: 1 })),
}));
