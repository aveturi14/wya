# Bringing the wya identity into the software

27 December 2026 · [Planning task #449](https://github.com/aveturi14/wya/issues/449) · Implementation pending

Start with the website review below. The organiser needs a reliable headcount. A guest wants to recognise the invitation, understand the plan and reply from a browser. Make both feel welcome. Let the photography carry the excitement and keep the work of organising simple.

[Launch order #105](https://github.com/aveturi14/wya/issues/105) still governs priority. Read the [handover](agents/README.md), [screen decisions](redesign/README.md) and [access rules](ACCESS_MATRIX.md) before implementation. This plan adds no launch gate and changes no permissions, payment rules or approved interactions.

## Which words go where

| Purpose | Exact copy | Placement |
| --- | --- | --- |
| Introduce wya | **Plans that** *actually happen.* | Website opening, launch campaign, social profile and first App Store image |
| Explain the product | **Getting together,** *made simple.* | Separate website closing section, product guide, store description and welcome email if one exists |
| Show a gathering | **wya.** *save me a seat.* | Campaign reply from a guest. A host might say “table’s booked.” |
| Complete a task | “I’m in”, “Maybe”, “Can’t go” | Keep taglines out of controls, verification, payment, cancellation and error messages. |

Use one line of messaging per composition. Keep the comma, sentence case and full stop in plain text, metadata and accessible names. In display type, use Geist Bold for the opening and Instrument Serif Italic for the second phrase. Render the pink square once, without making a screen reader announce a second stop. Write **wya** in prose.

Use short, Australian English sentences. Lead with the person or action. “Hannah invited you” is enough. Let a decline feel ordinary. An error should say what failed and what the person can do next. Examples guide tone. Existing approved copy remains in place until reviewed.

## Visual and motion rules

- A3 Connected is the chosen direction. The lowercase w and y share a stroke. Keep the square pink full stop on the baseline. The exact SVG, icon and minimum sizes still need review. Keep the current mark until approval.
- Ink #0B0B0D, paper #FAFAFA and pink #FF2E7A. Pink is brand punctuation. Keep existing functional badges, event colours and status meanings separate. Never convey status by colour alone. No travelling square, corner stamp, full pink takeover or decorative poster backgrounds.
- Use Geist for interface text, Instrument Serif Italic for a short human reply and Geist Mono for dates, amounts and references. Retain the approved Archivo event title treatment. Reuse theme roles and shared controls. Avoid hard-coded screen colours.
- Use a friend’s point of view. Direct flash at night, natural daylight, fine grain, warm highlights and clear faces. Include ordinary gatherings. Use permission-cleared originals at launch. The concept boards are references. Never apply brand filters to guest uploads or commit private photos, receipt images or contact details.
- Keep the mark still. Campaign footage may fade in its square once over 220 ms and dissolve to a photo over 320 ms. Provide a still for reduced motion. Preserve [product motion](redesign/MOTION.md), including sign-in’s separate timing. No bouncing money, animated totals or forced scroll pauses.

## Delivery plan

Take one issue and branch per implementation PR. Check existing work first. The website review can start while artwork is pending. Apply approved artwork before capturing final store images.

### 1. Review the website already in progress

- [ ] Compare [PR #448](https://github.com/aveturi14/wya/pull/448) with [#447](https://github.com/aveturi14/wya/issues/447) and [#142](https://github.com/aveturi14/wya/issues/142). Check the current branch before editing. Coordinate with its author or follow up after merge. Avoid a second rebuild. The new punctuation decision supersedes the earlier travelling dot proposal. A moving phone is a separate review decision.
- [ ] Check website/src/app/page.tsx, layout.tsx, globals.css and the components they currently render. Use the brand line first, the product line at the close and one accurate call to action. Confirm the waitlist or store destination with the owner before publishing.
- [ ] Demonstrate the host sharing a link and a friend replying without installing. Show dates, shared costs and photos with fictional examples. Check FAQs, demos, metadata, support and privacy pages for obsolete no-show charges, automatic refunds, wallet claims and unsupported availability. Keep legitimate booking contributions distinct from fines. Follow #103 for support and privacy readiness.
- [ ] Verify the static export, keyboard and touch navigation, light and dark, reduced motion and a readable page without animation. Confirm the primary action works and no chapter traps scrolling.

### 2. Give all renderers one approved mark

- [ ] Review the proposed ink, reverse, black, white and icon SVGs from the owner’s brand kit. Proof the wordmark at 56, 80 and 160 px, favicons at 16 and 32 px and the 1024 px icon under iOS masking. Two square widths of clear space is a proposal. Record approval or request a new proof before replacing anything.
- [ ] Today src/components/ui/Logo.tsx renders text, website/src/components/Wordmark.tsx uses outlines and scripts/make-brand-images.py draws type. Use one approved vector source to generate local outputs for each build. Keep website/ independent of app runtime imports. Keep the existing Logo sizing contract, theme contrast and one accessible name.
- [ ] Update the generator before regenerating icons, splash, favicons, touch icons and previews. Check app.json, assets/, public/ and website/public/. Compare the site’s og.png with #448 before writing it. Site and app previews can have different content. Regeneration twice should produce no further diff.
- [ ] Map src/constants/theme.ts to the site’s CSS roles and check font loading, fallback and licences. Keep functional colour roles intact. Compare the two builds side by side. Document the approved source, regeneration command and checks in docs/README.md, CLAUDE.md and website/CLAUDE.md.

### 3. Check iOS and browser guests together

| Area | Implementation check | Evidence |
| --- | --- | --- |
| Sign-in | Keep src/components/auth/Answers.tsx, the medium mark, changing reply and single email action. Keep the code flow and laptop layout. | Narrow phone, desktop, large text and reduced motion. No duplicate spoken reply. |
| Home and creation | Inspect src/app/(tabs)/home.tsx, empty states, create and share confirmation. Review existing headline placement before changing it. | Plain Home card, clear next action, no competing slogans on “It’s live”. |
| Invite and collection | Check src/app/invite/[code].tsx and src/app/c/[code].tsx against [the approved link designs](redesign/SIGN-IN-AND-INVITES.md). Keep sender, dates, amounts and deadlines visible. | Signed out and verified, with and without photo or deposit, undecided date, full, closed and cancelled. Tall photos stay whole. |
| Event | Follow [the event spec](redesign/EVENT-PAGE.md) and [Home spec](redesign/HOME-PAGE.md). Audit voting, guest list, chat, polls, album and management for consistent labels and recovery. | Host, going, maybe and declined views. No blurred backdrop. Check empty, loading and error states. |
| Money | Explain who owes whom and how much. Transfers happen outside wya via PayID. Distinguish “I’ve paid” from receipt confirmed by the recipient. Keep receipt review explicit. | Pending, confirmed, correction and failed actions. Check long names, decimal amounts and large text. |

- [ ] Preserve #436 and the owner checks in #362. Leave undecided RSVP colours, date tiles, wording and other open decisions with the owner. Show a mockup before changing an unspecified screen. No new copy should alter the state a button commits.
- [ ] Signed-out visitors get only permitted previews. Declined guests can see who is going but cannot see addresses or photos or share invites. Never expose another person’s phone number. Check deep links and back navigation as well as visible controls.

### 4. Check messages and distribution

- [ ] Inspect scripts/inject-web-meta.mjs, app and site preview images, page titles and share text. Use generic public metadata. Inspect exported HTML and an actual shared link for private addresses, identifiers, payment details and unintended images. Keep the authorised in-page preview separate.
- [ ] Trace supabase/functions/send-code/index.ts to the active Auth template. Record which text is managed outside the repo. Keep codes, expiry and recovery instructions easy to find. Check plain text and dark mode. Never put a real code in evidence. This plan creates no email workflow.
- [ ] Capture approved screens using fictional data for the App Store. Show browser participation alongside the iOS app. Verify every claim against the release build and keep marketing photos out of product screenshots that imply live features.

## Acceptance and rollback

- [ ] Follow [testing guidance](TESTING.md). Run npm run typecheck, npm run lint and npm test at the root. For website changes run npm run typecheck and npm run build inside website/ plus the static export checks on the current branch. Read and report the output.
- [ ] Add component coverage for accessible names, exact copy and amount states. Exercise host and browser guest paths with Playwright. Follow the local stack lock. If a path changes, update its [flow and coverage](flows/README.md) in the same PR. Keep changed-code coverage report-only.
- [ ] Attach before and after screenshots on phone and desktop in both themes. Record motion and its reduced alternative. Check 44 pt targets, keyboard focus, VoiceOver, large text and contrast. Recheck owner iPhone tasks, two-device verification (#362) and the two testers (#456).
- [ ] Keep app, site and managed templates independently reversible. Revert the affected change through a PR, restore the prior approved source and its generated outputs together, then recheck cached previews. Preserve old template copy for authorised restoration. Never restore misleading charge claims. Ask before deploying. No database changes are planned.
