// #532: query-string's decoder is swapped by an override. Odd links must parse as they did before.
import { getStateFromPath as getDeepLinkState } from 'expo-router/build/fork/getStateFromPath';
import { getStateFromPath as getCoreState } from 'expo-router/build/react-navigation/core/getStateFromPath';

const config = { screens: { invite: 'invite/:code' } };

const paths = [
  '/invite/abc?x=%E0%A4%A',
  '/invite/abc?returnTo=%2Fevent%2F123%3Ftab%3Dchat',
  '/invite/abc?x=%',
  '/invite/abc?x=%zz%41',
  '/invite/abc?x=%C3%A5%FF',
  '/invite/abc?x=%FE%FF',
  '/invite/abc?x=%C2',
  '/invite/abc?x=a+b%2Bc&x=%252F',
  '/invite/abc?%E0%A4%A=1',
];

test.each([
  ['deep links', getDeepLinkState],
  // The one expo-router parser that still goes through query-string and decode-uri-component
  ['react-navigation', getCoreState],
])('%s parse encoded and malformed queries', (_, parse) => {
  const results = paths.map((path) => [path, parse(path, config)?.routes[0].params]);
  expect(results).toMatchSnapshot();
});
