# The wya redesign: decisions and rules

**The redesign is built, including the rework of sign-in, the invite and the money link** (agreed 27 December 2026, [#436](https://github.com/aveturi14/wya/issues/436), [SIGN-IN-AND-INVITES.md](SIGN-IN-AND-INVITES.md)). This is the record of what was decided, why, and the standard any new or changed screen is held to. Where the work stands and what's next: [`docs/agents/README.md`](../agents/README.md) and [epic #105](https://github.com/aveturi14/wya/issues/105).

The newest pages have their own specs: [EVENT-PAGE.md](EVENT-PAGE.md) (decisions 19 to 22 and 26), [HOME-PAGE.md](HOME-PAGE.md) (decisions 23 to 25), [SIGN-IN-AND-INVITES.md](SIGN-IN-AND-INVITES.md) (decisions 29 to 32), [the report and block drawing](pages/18-report-and-block.html) (decision 34, drawn but not built) and [the refund drawing](pages/19-refuse-a-refund.html) (decision 35, built). [index.html](index.html) shows the original signed-off mockups; **where a mockup and a later decision disagree, the decision wins**.

Still to do before launch: two testers try the built app ([#456](https://github.com/aveturi14/wya/issues/456); their tasks are in [TRY_IT.md](../TRY_IT.md)).

## Read before changing a screen

1. This file.
2. [`AGENTS.md`](../../AGENTS.md) and [`CLAUDE.md`](../../CLAUDE.md): the project's own rules. They win over anything here.
3. The spec or mockup for the screen, checked against the screen as it is now.
4. [MOTION.md](MOTION.md) if it moves.

## The redesign in one paragraph

wya keeps its brand, "Poster, in the spotlight": a quiet, near-black or near-white app where colour comes from each event. The redesign fixed five root causes found in the diagnosis (guests had to sign up before answering; money lived in four places with totals that disagreed; two "I'm in" buttons; a crowded RSVP area; leftovers from switched-off features) and built real desktop layouts instead of a phone column on a wide page. It first let event pages run the poster's colours edge to edge; after using the built app the owner made every page plain (decisions 19, 23 and 26).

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
| 27 | A photo taller than it is wide is shown whole (at most 420 high and, on a phone, half the screen); other photos fill a 4:3 frame ([EVENT-PAGE.md](EVENT-PAGE.md)) | Owner, 24 December 2026, from pictures: cropping cut the words off flyers (#408) |
| 28 | *On phones, replaced by decision 29.* Sign in (#426): welcome, sign-in and sign-up are one screen. On a phone, columns of example posters move behind every sign-in step and only the foot changes (the first screen fades out of them, later steps sit on a panel). On a laptop: no posters, words left and one card right. Invite and money pages stay plain, with pop-ups from the bottom and the invite's answers at the foot ([15-sign-in.html](pages/15-sign-in.html)) | Owner, 25 December 2026, from pictures: plain screens had too much empty space, posters on a laptop were too busy |
| 29 | Phone sign-in is plain: a medium "wya." with a changing italic answer, one button, then one question per page. No posters or panel. The eighth digit of the code signs you in, with no button. On a laptop the words sit left and the email card right ([SIGN-IN-AND-INVITES.md](SIGN-IN-AND-INVITES.md)) | Owner, 27 December 2026, from pictures: the poster wall looked sloppy. A very large logo was "off-putting"; medium was picked over small |
| 30 | Every link opens the same way: who sent it, then the plan, then the buttons at the bottom. Without a photo the plan is one card with When / Where / Who's coming rows. Replaces decision 26's header **on the invite only** | Owner, 27 December 2026: the invite without a photo looked bland and the money link looked good, so the invite takes its shape |
| 31 | People with the link, signed in or not, see a deposit's amount and due date on the invite, and the event's photo on the money link | Owner, 27 December 2026 ("Yes, show both"). Needs a migration with `rls_check.py` coverage (#432) |
| 32 | On sign-in and link pages on a phone, what you read is at the top and what you tap is at the bottom, right above the keyboard when it's open | Owner, 27 December 2026: noticed one page with its button in the middle, unlike the rest |
| 33 | Small calls kept as built: deposit items stay in Home's "Needs you"; "I'm in" is the event's colour without a photo and black or white with one; Chats, Manage and Money keep coloured event tiles while Home keeps plain dates; the calls listed in #382, #396, #442, #443 and #444 stand | Owner, 31 December 2026 (#148) |
| 34 | Report and block (#544). A visible ••• on messages, photos and people; reports go to the wya team, reviewed within 24 hours, and what you report is hidden from you with a line in place. Hiding a person is only for you, in every event, undone under You. A host can remove someone from chat or photos (what they posted stays) and can undo it; the person is told the host did it. Polls, event names and cover photos aren't reported separately. A chat message with a word from a short list isn't sent. Drawing: [pages/18](pages/18-report-and-block.html) | AbhiramYanamandra, 1 January 2027, from pictures. Settled once `aveturi14` approves |
| 35 | Refusing a refund (#548). The host taps Answer, then Refunded or No refund, or Not received if they never confirmed the payment. After "No refund" the person stays in and still counts, and the host can refund later. After "Not received" they owe again, and can leave until it's booked. One request per payment. No refusing once a collection is cancelled or missed its deadline. The list says "People" when someone on it is out. Changed while building: the sheet's button says "I've sent it back" and a row's says "Mark refunded" (not "Refunded", which read as already done), and the pay page's "No refund" has an info icon, not the refund arrow. Drawing: [pages/19](pages/19-refuse-a-refund.html) | AbhiramYanamandra, 1 January 2027, from pictures. Settled once `aveturi14` approves |
| 36 | When the date changes (#581). The event page asks "Still coming?" in a card where "You're in" sits, not in a pop-up. Home has one row, and with several events it opens one list to answer them all. People keep their answer until they change it. The host is told who will be asked before saving, then sees how many haven't answered. Activity and the email give the new date and the old one. Drawing: [pages/20](pages/20-date-change.html) | AbhiramYanamandra, 2 January 2027, from pictures. Settled once `aveturi14` approves; not built |

When these were drawn, #308 and #98 got **look-only** changes. Both have since been decided and built. Apart from decision 35, nothing here changes refund or payment rules. The four simplifications found after sign-off (#334) are decisions 15 to 18.

## The rules every screen follows

These came out of the sign-off rounds. A screen that breaks one isn't done. Numbers are kept because code and issues cite them.

1. *Retired* (full-bleed event headers; decisions 19 and 26).
2. *Retired* (the event's title bar tabs; decision 20).
3. *Retired* (the colour fade; decisions 19 and 26).
4. **One filled button per screen.** In the event's lead colour on event pages, ink (black, or white at night) everywhere else. Money buttons are always ink. Events with a photo use ink.
5. **Stickers mean news.** "see you there!", "it's live!". Never decoration, at most one per screen.
6. **Forms go in plain sheets.** Name, email, code, notes, amounts.
7. *Retired on Home* (one poster per page; decision 23). Lists show a 48pt thumbnail or the date (decision 24).
8. **Money is never decorated.** No event colour, stickers or glow. Amounts in Geist Mono, always with words for direction ("you owe", "owes you"), never a red or green number alone. Every amount names its event and what it was for.
9. **Only the person paid confirms.** The payer can only say "I've paid".
10. **A photo is never behind text.**
11. **Every amount, count and total must add up on screen.** One exception (owner, 2026-12-22): Money's two totals count each direction in full while each person's row is netted, so "You owe" always covers every Pay button under it.
12. **One calendar for choosing a day.** Use the [approved picker](glass-motion.html) for event dates in Create and Edit, candidate dates in Find a time, and collection deadlines. Voting on proposed times uses the existing choices.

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
- **The poster stays out of working screens.** Inside an event the user is doing something (chatting, paying), so only a small pill names the event. Premium means restraint.
- **Sheets for anything you type.** A sheet over a dimmed page is calm and familiar.
- **Ink for money.** Event colours change per event; money should look identical everywhere so people trust it.
- **Copy is plain and specific.** Buttons say exactly what happens: "Invite Gus and Mia", "Ask 6 people for $20.00", "I've paid Hana", "Yes, it's in". Sentence case, no jargon. An italic Instrument Serif word adds warmth in headings ("Save your *answer*", "Send it to *your people*").

## Standard for a finished job (definition of done)

For any new or changed screen, on top of the issue's own acceptance criteria:

- [ ] Matches the signed-off screens on phone and desktop, light and dark. Compare side by side with the design page, not from memory.
- [ ] Follows every rule above. Where the mockup and a rule disagree, the rule wins; mention it in the PR.
- [ ] Uses the design system (`src/constants/theme.ts`, `src/components/ui/*`, `makeStyles`, `theme.type.*`): no raw hex in screens. New shared pieces go in `src/components/ui/` (job #314 makes most of them).
- [ ] Works with all seven event themes and with a photo poster. Check at least sunset, ocean, lime and a photo.
- [ ] Edge cases: long event names (two lines then ellipsis), no guests, 50 guests, no money, zero amounts, a signed-out visitor, a declined guest (no address, no photos).
- [ ] Contrast: text at least 4.5:1, large text 3:1. Unread badges keep ink text on pink (`onSecondary`); the mockups drew white, which is too faint.
- [ ] Tap targets at least 44pt. VoiceOver labels on icon buttons.
- [ ] Motion follows [MOTION.md](MOTION.md), and Reduce Motion is respected.
- [ ] Screenshots in the PR: phone and desktop, light and dark, next to the mockup.
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:components` pass; e2e for the journey where the issue asks.
- [ ] `docs/flows/` diagrams and coverage rows updated if a path changed.
- [ ] Anything the change replaces is deleted, with its tests, not hidden.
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

## Files here

| File | What |
|---|---|
| [index.html](index.html) | The hub: every page, the rules, the checklists |
| [EVENT-PAGE.md](EVENT-PAGE.md) / [pages/12](pages/12-event-page.html) | The new event page: build spec and drawing (agreed 23 December, built in #394) |
| [HOME-PAGE.md](HOME-PAGE.md) / [pages/13](pages/13-home.html) | Home and All events: build spec and drawing (agreed 24 December, built) |
| [SIGN-IN-AND-INVITES.md](SIGN-IN-AND-INVITES.md) / [pages/16](pages/16-sign-in-and-invites.html) | Sign-in, the invite and the money link: build spec and drawing (agreed 27 December, built) |
| [pages/18](pages/18-report-and-block.html) | Report and block: drawing (agreed 1 January 2027, waiting for `aveturi14`; not built) |
| [pages/19](pages/19-refuse-a-refund.html) | Refuse a refund: drawing (agreed 1 January 2027; built in #98) |
| [pages/20](pages/20-date-change.html) | When the date changes: drawing (the card was chosen 2 January 2027, waiting for `aveturi14`; not built) |
| [MOTION.md](MOTION.md) / [motion.html](motion.html) | How things move (signed off), with a gallery of moments |
| [glass-motion.html](glass-motion.html) | Interactive demos: tab slider, calendar, photo pull-down, It's live, receipt claims, email to code. Uses `calendar.js`, `calendar.css`, `event-tab-glass.css` (also loaded by pages 05–09) |
| `previews/` | Screenshots of the newest pages as built |
| `pages/01`–`04` | Diagnosis, benchmark, structure, visual directions |
| `pages/05`–`09` | Signed-off screens: guest, host, Home and Money, chats/photos/activity, photo posters |
| `pages/10-build-plan.html` | The original 14 jobs, build order and measurements (history) |
| `tools/` | Mockup and contrast checks |
