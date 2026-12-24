# The wya redesign: handoff

Rounds 2 and 3 are merged; J8 (#322) is in review (#365). The records are [ROUND-2-HANDOFF.md](ROUND-2-HANDOFF.md) and [ROUND-3-HANDOFF.md](ROUND-3-HANDOFF.md). The next run's brief and lane table are in [`docs/agents/README.md`](../agents/README.md). Open checks: #350 and #362 (owner); follow-ups: #351 and #361.

**The new event page, [EVENT-PAGE.md](EVENT-PAGE.md) ([#394](https://github.com/aveturi14/wya/issues/394)), is built.** It changes the event page as described in decisions 19 to 22 below.

**Home and All events, [HOME-PAGE.md](HOME-PAGE.md) ([#402](https://github.com/aveturi14/wya/issues/402), [#392](https://github.com/aveturi14/wya/issues/392)), is built.** Decisions 23 to 25 below. The findings behind it: [REVIEW-2026-12-24.md](REVIEW-2026-12-24.md).

Read this whole file before you work on anything in [epic #313](https://github.com/aveturi14/wya/issues/313), whether that's a build job, a new screen or a change to a signed-off design. It's written for any agent (Claude, Codex or anyone else) and for people. It explains what was decided, why, how the work was done, and the standard the owner expects.

**Open [`index.html`](index.html) in a browser** for the visual version: every design page, the motion demos and this guide's checklists in one place.

## Where things stand (2026-12-12)

| Phase | What | Status |
|---|---|---|
| 1 Capture | Every screen of today's app, phone and desktop | Done |
| 2 Diagnose | Root causes behind what feels wrong ([01-diagnosis](pages/01-diagnosis.html)) | Done |
| 3 Benchmark | What proven apps do about each root cause ([02-benchmark](pages/02-benchmark.html)) | Done |
| 4 Structure | Navigation, screens, flows, decisions ([03-structure](pages/03-structure.html)) | Approved by the owner (gate a) |
| 5 Visual | Direction ([04-visual-directions](pages/04-visual-directions.html)), then every screen in batches ([05](pages/05-guest.html)–[09](pages/09-photo-posters.html)) | Every screen signed off (gate b) |
| 6 Build specs | 14 jobs ([10-build-plan](pages/10-build-plan.html)), filed as #314–#327 | Done |
| Motion | Motion spec ([MOTION.md](MOTION.md)), gallery ([motion.html](motion.html)), interactive demos ([glass-motion.html](glass-motion.html)) | Full spec, glass, calendar and the demo previews signed off by the owner on 12 December 2026 |
| 7 Final test | The owner's two testers on the built app, against the tasks on the structure page | After the build, **before the App Store launch** |

### Pick up here

Last updated 12 December 2026, at the end of the design work.

- **The redesign comes before launch** (owner, 12 December 2026). It's the top priority: the app goes to the App Store only after the redesigned screens pass Phase 7. The full order is in epic #105, "Start here".
- **Design is finished.** Every screen, the photo posters, the motion spec, the glass finish, the calendar and the preview screenshots in `previews/` are signed off (#331 and #333 merged).
- **The four simplification decisions in #334 are made** (2026-12-22): decisions 15 to 18 in the table below.
- **Simplify while you build.** [`docs/simplify/PLAN.md`](../simplify/PLAN.md) maps every path today against these screens: which old paths each job deletes, the pledge, wallet and attendance leftovers to remove in the files a job already touches, and what not to port.
- **Built (2026-12-23):** every job is merged, J10 #324 last (#382). Next is Phase 7 (the owner's two testers, plus the hallway tasks in the simplification plan), before launch. What's left is listed in [`docs/agents/README.md`](../agents/README.md).
- **Owner decisions, 2026-12-22:** Money totals count each direction in full, and only the person rows are netted. The host is told about a no-account Can't go. Welcome's desktop layout is accepted. A name is asked for once, required, right after the email code. The event poster's fade into the page isn't liked, but it's parked: options in #371, nothing changes until the owner picks.
- **If the owner asks for a design change:** follow "When the design doesn't cover something", record the decision in the table below and in the epic, and refresh the affected page, its preview and the issues.

**When:** the redesign is built **before the iOS launch**, as the top priority. Every job is P0 and in the Free beta milestone. Launch work that doesn't touch these screens (deploys, privacy, email, the database tests) carries on alongside, one lane at a time on the local Supabase stack.

## Read in this order

1. This file, top to bottom.
2. [`AGENTS.md`](../../AGENTS.md) and [`CLAUDE.md`](../../CLAUDE.md): the project's own rules (branches, no merging, migrations, design system, gotchas). They win over anything here.
3. The issue for your job (#314–#327) and the epic #313.
4. The design pages your job links to, in a browser. Look at every screen named in the issue, in light and dark, phone and laptop.
5. [MOTION.md](MOTION.md) if your job moves anything (almost every job does).
6. The current code for the screens you're changing. The issues name the files.
7. Your job's rows in [`docs/simplify/PLAN.md`](../simplify/PLAN.md): which old paths and leftovers it removes, and the #334 decisions it builds (15 to 18 below).

## The redesign in one paragraph

wya keeps its brand, "Poster, in the spotlight": a quiet, near-black or near-white app where colour comes from each event's poster. The redesign fixes five root causes found in the diagnosis (guests had to sign up before answering; money lived in four places with totals that disagreed; two "I'm in" buttons; a crowded RSVP area; leftovers from switched-off features) and builds real desktop layouts instead of a phone column on a wide page. The visual direction was a **mix**: pages that *are* the event (invite, the event's Details tab, It's live) let the poster's colours run edge to edge and fade into the page; every other screen is calm and neutral, with the poster as a card or a thumbnail. Those three pages are now plain too (decisions 19 and 26).

## Decisions (and why). Don't reopen these without the owner

| # | Decision | Why |
|---|---|---|
| 1 | "Can't go" needs no account and no email code; a name is optional | The owner: people who aren't going won't make an account just to say no, especially first-timers. This loosens "signed-out visitors see only previews" on purpose, so #317 needs rls_check coverage and the owner's OK for its migration |
| 2 | Phone tabs: Events · Chats · + · Money · You. Photos leaves the phone bar | Money was the most scattered thing in the app. Albums stay one tap away: the Albums row on Home, Albums in You, each event's Photos tab, Photos in the desktop top bar |
| 3 | An email code is the main sign-in; passwords are optional | Guests already verify by code. Signing back in: email pre-filled from this device, "Email me a code" |
| 4 | The event's "Bills" tab is called "Money" | One word for money everywhere |
| 5 | Came to / Hosted stats are hidden on You | Leftovers of the switched-off pledges |
| 6 | Visual direction: the mix (full bleed on event pages, calm elsewhere) | Owner picked it over two pure options. Full bleed gives the invite its moment; calm keeps money and lists trustworthy |
| 7 | Inside an event, Chat / Money / Photos have a **plain title bar** (name and date only) | Owner rejected first a slim bar in the event's colours ("would look terrible with a bad looking event poster"), then a poster thumbnail in the header ("takes away from the premium feel"). Never put the poster or event colour in that header |
| 8 | Photo posters: the photo is a framed card on a blurred copy of itself; text never sits on the photo; photo events use ink buttons | A photo can't run edge to edge safely: a busy, bright or dark photo fights the title. Tested on six bad photos; worst measured contrast 5.0:1 |
| 9 | Glass only on the event tab slider and the calendar's selected day, with a solid fallback (MOTION.md, "Glass") | Signed off with the motion spec. A little glass where your thumb is; everything else stays calm and solid |
| 10 | One custom calendar for choosing a day (rule 12), keeping VoiceOver, keyboard and 44pt targets; time stays on the system picker | Signed off with the motion spec. One look for every date in the app, without losing what the system picker gave for free |
| 11 | The glass pill (selected tab and day) gets a 1.5pt ink ring at 55% (MOTION.md, "Glass") | Owner, 12 December 2026, after a design-basics review: the glass alone was 1.0:1 on the light calendar, so the selected day was hard to see. The ring reaches 3:1 and keeps the glass |
| 12 | wya draws its own glass from four layers (fill, shine, ring, depth): no system `GlassView`, no blur (MOTION.md, "Glass") | Owner, 12 December 2026: one look on iPhone and the web that we control, with no second fallback to keep in step. Blur showed nothing on the flat track anyway ([Figma's glassmorphism guide](https://www.figma.com/resource-library/glassmorphism/): glass needs something behind it) |
| 13 | Hosts can add an optional public invite note in Create or Edit | Anyone with an open invite link can read the note before deciding. The app keeps the event description separate. |
| 14 | Can't go on a link that needs approval tells the host (J3's no-account decline), instead of J2's private "No worries" | Owner, 20 December 2026 (#351): the host should know who can't make it, whatever kind of link they shared |
| 15 | The attendance chain goes from the app: Who came, `/here`, track records, Came to / Hosted. The tables stay | Owner, 22 December 2026 (#334): it priced no-shows for pledges, which are off, so it records data nobody sees. This replaces "hidden" in decision 5 |
| 16 | "Ask for money" has two kinds: before (a deposit) and after (a bill). "Split evenly" is a choice inside "after". The three backends (collection, receipt, split) stay as they are | Owner, 22 December 2026 (#334): one simple choice for people; merging the data models is work nobody would see |
| 17 | Slash commands: keep `/poll` and `/help`; `/split` and `/bill` open the Ask for money sheet already filled in; drop `/remind`, `/here` and `/plan` | Owner, 22 December 2026 (#334): the Remind tile already does `/remind`, `/here` goes with decision 15, and nothing in the redesign shows `/plan` |
| 18 | On an event, only the host collects before it (a deposit); anyone Going can add a bill after | Owner, 22 December 2026 (#334): a guest could start a collection the host couldn't see (COL-E28, ROLE-D16) |

| 19 | The event page has one layout. With a photo, the photo sits framed on the plain page; without one, nothing takes its place. No colour header, blur, shade or fade on the event page ([EVENT-PAGE.md](EVENT-PAGE.md)) | Owner, 23 December 2026, after testing: the backdrop behind uploaded photos looked bad, and the two kinds of event looked like two different pages. Replaces decisions 6 and 8 and rules 1 to 3 **on the event page only**; the invite and It's live keep their colour posters |
| 20 | Phone event page: no tabs. Chat, Money and Photos are rows that slide up into full pages; the back arrow is bottom left on all of them, and a floating pill (photo circle, name, date) names the event | Owner, 23 December 2026. Replaces decision 7: the owner chose the pill with its photo knowing a header thumbnail had been rejected before |
| 21 | Desktop event page: the event stays in a left column, only the right side changes, and the top bar becomes the event (Details · Chat · Money · Photos) | Owner, 23 December 2026: two menu bars was one too many, and the tabs felt unconnected |
| 22 | The event's Money page has one button, "Ask for money". No separate scan or upload button | Owner, 23 December 2026: the two looked like they did the same thing |
| 23 | Home has no colour card: Next up is a plain card, with the photo framed beside the words if there is one. No haze ([HOME-PAGE.md](HOME-PAGE.md)) | Owner, 24 December 2026: with the event page plain, a colour card opened onto a different-looking page. Replaces decision 8 and rule 7 **on Home only** |
| 24 | In event lists, a photo event shows its photo; one without shows the date | Owner, 24 December 2026: rows stay lined up without colour, and past events are found by date |
| 25 | Home keeps what needs you and what's next; every event is on an All events page (past grouped by month), and an Albums row replaces the Recent photos strip. Needs you has one row per kind | Owner, 24 December 2026: Home grew without limit. Albums stay one tap away (decision 2) |
| 26 | The invite and It's live use the event page's plain header: no colour header, backdrop or fade. On a laptop the answer card (invite) or share card (It's live) sits beside the event. Replaces decisions 6 and 8 on those pages | Owner, 24 December 2026, from pictures: the gradient and blurred backdrop behind events looked bad, and the three pages now match |

Open decisions #308 and #98 got **look-only** changes. Nothing here changes refund or payment rules. The four simplifications found after sign-off (#334) are decisions 15 to 18.

## The rules every screen follows

Rules 1 to 3 no longer apply to any page: the event page, the invite and It's live are all plain (decisions 19, 20 and 26).

These came out of the sign-off rounds. A screen that breaks one isn't done.

1. **Full bleed only where the page is the event.** Invite, Details, It's live. Create, Manage, lists, Money, settings are calm, with the poster as a card or thumbnail.
2. **Inside an event, just the name.** The Chat, Money and Photos tabs get a small title bar: back, name and date centred, one action. No poster, no colour.
3. **The colour ends in a fade.** Cards and buttons always sit on the page colour, never on the poster.
4. **One filled button per screen.** In the event's lead colour on event pages, ink (black, or white at night) everywhere else. Money buttons are always ink. Photo-poster events use ink.
5. **Stickers mean news.** "Hana invited you", "see you there!", "it's live!". Never decoration, at most one per screen.
6. **Forms go in plain sheets.** Name, email, code, notes, amounts: white sheets, never typed on top of the poster.
7. **One poster per page.** Home shows only the next event as a poster; others are rows with a 48pt thumbnail.
8. **Money is never decorated.** No event colour, stickers or glow. Amounts in Geist Mono, always with words for direction ("you owe", "owes you"), never a red or green number alone. Every amount names its event and what it was for.
9. **Only the person paid confirms.** The payer can only say "I've paid".
10. **A photo is never behind text.** See decision 8.
11. **Every amount, count and total must add up on screen.** The mockups were checked for this (4 of 6 paid = $80 of $120; the receipt lines add up to its total). Do the same with real data. One exception (owner, 2026-12-22): Money's two totals count each direction in full while each person's row is netted, so "You owe" always covers every Pay button under it.

12. **One calendar for choosing a day.** Use the [approved picker](glass-motion.html) for event dates in Create and Edit, candidate dates in Find a time, and collection deadlines when asking for money or extending the deadline. Voting on proposed times uses the existing choices.

## How the work was done: the process to copy

The owner liked this process. Follow it for any new screen or a change to a signed-off one.

1. **Look before judging.** Capture the real app (phone and laptop, light and dark, signed in and out) before proposing anything. Diagnosis was written from screenshots of the running app, not from code or memory.
2. **Find root causes, not a list of complaints.** Twenty small findings collapsed into five root causes. Every later change points back to one (the RC numbers on the structure page).
3. **Borrow, don't copy, and say where from.** Every change cites a pattern from a proven app (B1–B10 on the benchmark page) and says what we took and what we left out. The owner's words: "Obv not copying their design." If you add a pattern, cite it the same way.
4. **Structure before pixels.** Navigation, screens and flows were agreed (gate a) before any colour. Tap and field counts were measured for each core job, before and after.
5. **Give two real options, then recommend.** For the visual direction, two complete options on the same four screens, a recommendation, then the owner chose. Don't present five options or none.
6. **Design in batches the owner can sign off.** Four to eight screens per batch, grouped by journey (guest, host, everyday, the rest). Every screen has an ID (G1, H5, M3…), a one-line caption saying what it's for and why, and a "to sign off" box listing the IDs.
7. **Phone and desktop together.** Every key screen was designed for both at once. Desktop is not a stretched phone: content left, a sticky action card right (B10).
8. **Stress-test the worst case.** All seven event themes were checked for readable text (which found that two failed and led to the lead-colour rule); six bad photos were run through the photo poster. Ask "what does this look like with a bad poster, a long name, no data, too much data?"
9. **Measure, don't eyeball.** Contrast ratios were computed (4.5:1 for small text). Every mockup was rendered at 390px and 1280px with a script that fails on horizontal overflow and page errors, and the screenshots were looked at before showing the owner.
10. **Listen to the owner's taste and write it down.** When the owner rejected something (the coloured title bar, the poster thumbnail), the rule was rewritten so it can't come back. Record new taste notes in the decisions table above.
11. **Specs say what changes from today's code.** Each job names its files, what's new, database work, tests and size, and the build order keeps parallel agents off each other's files.

## The design thinking behind the main elements

Use this when you have to make a call the mockups don't cover.

- **Answer first, account second (invite).** The answer is the hook, the account is the receipt. I'm in / Maybe / Can't go come first; name and email appear only to save an answer ("Save your answer"). (Luma, Partiful: B1.)
- **Saying no is the lightest path in the app.** One sheet, two optional fields, Send. A guest who says no and has no account sees nothing more than the preview. (B2.)
- **After answering, one line says where you stand.** "You're in · Change" replaces the whole RSVP card. (B3.)
- **Money is a row on the event, never a second RSVP.** "Deposit for the table · $20 each · by Mon" with Pay. (B4.)
- **One money home with two numbers, organised by person.** "You owe" and "Owed to you" count everything, collections included; then one row per person with the items behind it. People think "Gus still owes me", not "split #3". (Monzo, Wise, Cash App: B5, B6.)
- **The step after Create is Invite.** Creating ends on It's live with WhatsApp / Text / Copy link. (Luma: B7.)
- **One Invite button; settings live in Manage.** Create asks only name, when, where. Access settings have defaults (open link, no limit, never expires) and live in Manage, each row showing its value ("Guest limit · None"). (Luma: B8.)
- **The lead colour.** Each theme has two colours. Text sits only on the one with better contrast against the poster's ink; the other colour glows in the top corner where there's no text. This is why Violet and Ocean (2.5:1 and 1.6:1 on their second colour) still pass.
- **The poster stays out of working screens.** Inside an event the user is doing something (chatting, paying), so the poster steps back to a plain title bar. Premium means restraint.
- **Sheets for anything you type.** Typing on top of a poster was hard to read and looked busy; a white sheet over a dimmed page is calm and familiar.
- **Ink for money.** Event colours change per event; money should look identical everywhere so people trust it.
- **Copy is plain and specific.** Buttons say exactly what happens: "Invite Gus and Mia", "Ask 6 people for $20.00", "I've paid Hana", "Yes, it's in". Sentence case, no jargon. An italic Instrument Serif word adds warmth in headings ("Save your *answer*", "Send it to *your people*").

## Standard for a finished job (definition of done)

On top of the issue's own acceptance criteria:

- [ ] Matches the signed-off screens on phone and desktop, light and dark. Compare side by side with the design page, not from memory.
- [ ] Follows every rule above. Where the mockup and a rule disagree, the rule wins; mention it in the PR.
- [ ] Uses the design system (`constants/theme.ts`, `components/ui/*`, `makeStyles`, `theme.type.*`): no raw hex in screens. New shared pieces go in `components/ui/` (job #314 makes most of them).
- [ ] Works with all seven event themes and with a photo poster. Check at least sunset, ocean, lime and a photo.
- [ ] Edge cases: long event names (two lines then ellipsis), no guests, 50 guests, no money, zero amounts, a signed-out visitor, a declined guest (no address, no photos).
- [ ] Contrast: text at least 4.5:1, large text 3:1. Unread badges keep ink text on pink (`onSecondary`); the mockups drew white, which is too faint.
- [ ] Tap targets at least 44pt. VoiceOver labels on icon buttons.
- [ ] Motion follows [MOTION.md](MOTION.md), and Reduce Motion is respected.
- [ ] Screenshots in the PR: phone and desktop, light and dark, next to the mockup.
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:components` pass; e2e for the journey where the issue asks.
- [ ] `docs/flows/` diagrams and coverage rows updated if a path changed.
- [ ] The old paths and leftovers the simplification plan gives this job are deleted, with their tests, not hidden.
- [ ] Never merge, never push to `main`, ask before any migration reaches a database (AGENTS.md).

## When the design doesn't cover something

1. Look for the nearest signed-off screen and reuse its pattern.
2. Apply the rules and the design thinking above.
3. If it's still a real design choice (a new screen, a new pattern, anything the owner would notice), **don't guess**: make a mockup and ask the owner to sign it off, the same way as the batches. Small things (spacing, an empty state that follows an existing one) can go in the PR with a screenshot and a note.

## Making a mockup the same way

The design pages are single HTML files, no build step. Copy the closest page in `pages/` (05–09 share one stylesheet in their `<style>` blocks and helper functions in their `<script>`), change the screens, then:

```bash
node docs/redesign/tools/check-page.mjs docs/redesign/pages/your-page.html
node docs/redesign/tools/theme-contrast.mjs
```

If a viewer shows a page without its scripts (the calendar comes up blank), serve the folder instead: `python3 -m http.server 8090 --directory docs/redesign` and open `http://localhost:8090`.

`check-page.mjs` renders the page at 390px and 1280px, fails on horizontal overflow or page errors, and writes full-page screenshots to your system's temp folder (`wya-redesign-check/`; the script prints each path). Look at the screenshots yourself before showing anyone. `theme-contrast.mjs` prints each event theme's lead colour and its contrast with the poster ink.

Mockup conventions: sample content is made up (Hana, Gus, Mia, `alex@example.com`, Lucio's); no real people, no receipts, no third-party screenshots (the repo is public). Screens are drawn with HTML and CSS, icons as inline SVG, never emoji. Every screen gets an ID and a caption, and every page ends with the rules it adds.

## Benchmarking

References came from the owner's `ui-catalogue` library (a separate local repo with about 67,000 captioned app screens; its `AGENTS.md` explains how to search it). The repo copy of the benchmark page describes each screenshot instead of showing it, because the images belong to the companies that make the apps. If you don't have the catalogue, use the descriptions and the apps themselves; keep citing what you borrow.

## Working on the jobs with several agents

The build plan's order keeps parallel lanes off each other's files: J0 alone first; then J1, J6, J9, J2; then J4, J7, J8, J11, J3; then J5, J10, J12, J13. One writer per file, one lane at a time on the local Supabase stack, subagents on Sonnet for Claude (AGENTS.md, "Working with agents"). The coordinator checks every agent's screenshots against the design pages before trusting a report.

J0 is built (#337, merged 2026-12-13): the colour rules, glass, calendar and shared pieces live in `components/ui/`, `constants/eventThemes.ts` and `constants/motion.ts` (`CLAUDE.md` lists them). Later jobs compose them instead of drawing their own.

## Files here

| File | What |
|---|---|
| [index.html](index.html) | The hub: every page, the rules, the checklists |
| [EVENT-PAGE.md](EVENT-PAGE.md) / [pages/12](pages/12-event-page.html) | The new event page: build spec and drawing (agreed 23 December, built in #394) |
| [HOME-PAGE.md](HOME-PAGE.md) / [pages/13](pages/13-home.html) | Home and All events: build spec and drawing (agreed 24 December, built) |
| [REVIEW-2026-12-24.md](REVIEW-2026-12-24.md) | The design review: findings, their issues, tester tasks |
| [MOTION.md](MOTION.md) / [motion.html](motion.html) | How things move (signed off), with a gallery of moments |
| [glass-motion.html](glass-motion.html) | Interactive demos: tab slider, calendar, photo pull-down, It's live, receipt claims, email to code. Uses `calendar.js`, `calendar.css`, `event-tab-glass.css` (also loaded by pages 05–09) |
| `previews/` | Signed-off screenshots of the demos, phone and desktop, light and dark |
| `pages/01`–`04` | Diagnosis, benchmark, structure, visual directions |
| `pages/05`–`09` | Signed-off screens: guest, host, Home and Money, chats/photos/activity, photo posters |
| `pages/10-build-plan.html` | The 14 jobs, build order, measurements |
| `tools/` | Mockup and contrast checks |
