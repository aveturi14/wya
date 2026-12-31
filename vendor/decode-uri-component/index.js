// decode-uri-component >=0.3 is ESM only and query-string 7 calls what require() returns (#532). Delete once expo-router drops query-string 7 (SDK 58 still has it).
module.exports = require('decode-uri-component-esm').default;
