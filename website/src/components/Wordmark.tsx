// A3 connected wordmark, from the brand kit. The square is the only pink.
export default function Wordmark({ width }: { width: number }) {
  return (
    <svg viewBox="0 0 440 166" width={width} role="img" aria-label="wya">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M 0 3 L 34 3 L 54 81 L 79 3 L 105 3 L 130 81 L 151 3 L 192 3 L 221 86 L 249 3 L 284 3 L 232 140 C 225 158 216 166 195 166 L 172 166 L 172 139 L 190 139 C 198 139 201 136 205 126 L 207 121 L 201 121 L 171 40 L 147 123 L 116 123 L 92 50 L 69 123 L 36 123 Z M 283 38 C 287 13 306 0 338 0 C 371 0 390 16 390 46 L 390 89 C 390 96 392 98 399 98 L 399 123 C 377 126 365 121 362 109 C 352 121 339 126 321 126 C 296 126 280 113 280 91 C 280 68 297 58 322 54 L 358 48 C 358 32 351 26 337 26 C 324 26 317 31 315 41 Z M 358 70 L 331 75 C 318 77 313 81 313 89 C 313 97 319 101 329 101 C 346 101 358 91 358 76 Z"
      />
      <rect x="408" y="91" width="32" height="32" fill="#ff2e7a" />
    </svg>
  );
}
