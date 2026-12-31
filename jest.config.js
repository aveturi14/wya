// Component tests (#196). Unit tests of pure logic stay on `node --test` (npm test).
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tests/components/**/*.test.tsx'],
  setupFiles: ['<rootDir>/tests/components/setup.ts'],
  moduleNameMapper: { '^@/(modules|tests)/(.*)$': '<rootDir>/$1/$2', '^@/(.*)$': '<rootDir>/src/$1' },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|standard-navigation|decode-uri-component)',
  ],
  collectCoverageFrom: ['src/{app,components,hooks,lib}/**/*.{ts,tsx}', '!**/*.d.ts'],
  // Ratchet (#196): the floor only goes up. Measured 2026-12-11 after the bug fixes (#285–#302): 65.3% statements, 62.8% branches, 62.9% functions, 65.8% lines.
  coverageThreshold: { global: { statements: 65, branches: 62.5, functions: 62.5, lines: 65.5 } },
  coverageReporters: ['text-summary', 'json-summary', 'lcov'],
};
