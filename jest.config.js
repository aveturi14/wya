// Component tests (#196). Unit tests of pure logic stay on `node --test` (npm test).
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tests/components/**/*.test.tsx'],
  setupFiles: ['<rootDir>/tests/components/setup.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/$1' },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|standard-navigation)',
  ],
  collectCoverageFrom: ['components/**/*.{ts,tsx}', 'hooks/**/*.{ts,tsx}', 'lib/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}', '!**/*.d.ts'],
  // Ratchet (#196): the floor only goes up. Measured 2026-12-11 after the #190 suites: 62.4% statements, 60.3% branches, 60.4% functions, 63.1% lines.
  coverageThreshold: { global: { statements: 62, branches: 60, functions: 60, lines: 62.5 } },
  coverageReporters: ['text-summary', 'json-summary', 'lcov'],
};
