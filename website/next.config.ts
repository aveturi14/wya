import type { NextConfig } from 'next';
import { networkInterfaces } from 'node:os';
import path from 'node:path';

const nextConfig: NextConfig = {
  // Static export: the build is plain HTML/CSS/JS in `out/`, so there is no
  // server, API route or runtime secret to attack. Host it on any static host.
  output: 'export',
  images: { unoptimized: true },
  poweredByHeader: false,
  // the dev badge sits on top of "Pause demo" on a phone
  devIndicators: false,
  // lets a phone on the same Wi-Fi run `npm run dev` pages (dev server only)
  // Exact addresses only: a wildcard like 10.*.*.* also matches 10.a.evil.com.
  allowedDevOrigins: Object.values(networkInterfaces()).flatMap((list) =>
    (list ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address),
  ),
  reactStrictMode: true,
  // The app's own lockfile sits one level up; keep this project self-contained
  turbopack: { root: path.resolve(__dirname) },
};

export default nextConfig;
