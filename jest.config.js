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
  // Ratchet (#196): the floor only goes up. Baseline 2026-12-10: 2.0% statements, 1.6% branches, 1.5% functions, 2.3% lines.
  coverageThreshold: { global: { statements: 2, branches: 1.5, functions: 1.5, lines: 2.2 } },
  coverageReporters: ['text-summary', 'json-summary', 'lcov'],
};
