import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";

import { site } from "@/lib/site";
import "./globals.css";

const description =
  "Send one invite link, see who’s coming and split the bill. Friends can RSVP in a browser without installing the app.";

export const metadata: Metadata = {
  metadataBase: new URL(site.siteUrl),
  title: "wya. Plans that actually happen.",
  description,
  icons: { icon: "/favicon.png", apple: "/apple-touch-icon.png" },
  openGraph: {
    type: "website",
    title: "wya. Plans that actually happen.",
    description,
    images: ["/og.png"],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFAFA" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0B0D" },
  ],
};

// Runs before first paint so the page never flashes the wrong palette.
// A fixed string we wrote; no user input goes into it.
const themeScript = `(function(){try{var s=localStorage.getItem('wya-theme');var d=s?s==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=d?'dark':'light';}catch(e){document.documentElement.dataset.theme='light';}document.documentElement.classList.add('js');try{if(location.pathname==='/'&&!sessionStorage.getItem('wya-intro')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){sessionStorage.setItem('wya-intro','1');document.documentElement.dataset.intro='';}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        {/* Vercel Web Analytics: cookieless page-view counts, visible in the Vercel project.
            Only reports from Vercel deployments; does nothing locally or in dev. */}
        <Analytics />
      </body>
    </html>
  );
}
