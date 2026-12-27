import type { NextConfig } from 'next';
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
  allowedDevOrigins: ['10.*.*.*', '172.*.*.*', '192.168.*.*'],
  reactStrictMode: true,
  // The app's own lockfile sits one level up; keep this project self-contained
  turbopack: { root: path.resolve(__dirname) },
};

export default nextConfig;
