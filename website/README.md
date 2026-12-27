# wya website

Standalone Next.js static export. Run npm ci, npm run dev (port 3100), npm run typecheck and npm run build here. Run node --test tests/*.test.mjs after the build. Vercel serves out/ with website/ as the project root. Set NEXT_PUBLIC_SITE_URL for a different preview domain.

The home page tells the story of organising a gathering. The waitlist form is in src/lib/site.ts. Demos use local state and fictional data. No emails, RSVPs or transfers are sent. Motion.tsx coordinates scrolling and tracks waitlist clicks and chapters reached via Vercel Analytics. Demos.tsx owns the phone and example receipt. Assets in public/screens come from the repo's 434 invite, 435 money and plain live previews. Font licences are in public/fonts.

Before release, review the scenes with the owner, replace mixed examples with one consistent set of app captures, add approved photography and finish #103. Privacy and support currently surface FAQ answers only. No monitored contact or full policy is approved yet. See #447 and #142.

Check the exported site at 390, 1280 and 1440 in both themes. Scroll both ways, test keyboard focus, reduced motion, the RSVP count and recipient confirmation. Check the closing word and sticky link on Safari and a physical iPhone.

With the repository dev dependencies installed and the website running on localhost:3100, run `npx playwright test tests/story.spec.mjs` from website/ for the browser regression checks. Native scroll snapping lets each chapter settle. The animations then play independently of scroll speed. Reduced motion skips snapping and animation.
