# The new event page: build spec

**Agreed with the owner on 23 December 2026. Built** ([#394](https://github.com/aveturi14/wya/issues/394)); not yet tried on a real iPhone. This is the spec it was built from.

**The drawing:** open [`pages/12-event-page.html`](pages/12-event-page.html) in a browser (it needs `npm install` for the icon font). Flip with/without photo, light/dark and host/guest. In the first phone of each row, tap Chat, Money or Photos and go back. Stills: [phone](previews/event-page-phone.jpg), [desktop](previews/event-page-desktop.jpg). Names, pictures and places in it are made up.

Where this file and the drawing disagree, this file wins. Where both are silent, see "Not drawn".

## The problem the owner reported

From testing on a phone and a laptop (23 December 2026):

- An uploaded photo made the event page look bad: the blurred, shaded, faded backdrop behind it, especially on desktop. The colour posters themselves were fine.
- The page with a photo and the page without one looked like two different pages.
- Details looked nothing like the Chat, Money and Photos tabs, and on desktop there was a lot of empty space.
- Desktop had two menu bars (the app's top bar and the event's tabs).
- On a phone the back button sat on top of the title once the colour header was gone.

## What was decided

| # | Decision |
|---|---|
| 1 | **One layout.** The only difference between an event with a photo and one without is the photo. No photo means nothing in its place: no colour card, no colour header |
| 2 | **No backdrop.** A photo sits in a rounded frame on the plain page, above the italic line and title. No blur, shade or fade. Text is never on the photo |
| 3 | **Desktop: the event stays on the left**; only the right side changes |
| 4 | **Desktop: one menu.** Inside an event the top bar becomes the event's |
| 5 | **Phone: no tabs.** One event page with a row each for Chat, Money and Photos |
| 6 | **Phone: tapping a row slides up a full page** (not a half sheet) |
| 7 | **Phone: the back arrow never moves.** A round button bottom left on every one of these screens |
| 8 | **Phone: a floating pill names the event** at the top of Chat, Money and Photos; tapping it goes back. It shows the photo as a small circle when there is one |
| 9 | **Money has one button, "Ask for money".** The separate "Scan a receipt" / "Upload receipt" button goes |

Decisions 1, 2, 5 and 8 replace earlier redesign decisions 6, 7 and 8 and rules 1 to 3, **for the event page only**. The pill's small photo goes against decision 7 (which rejected a thumbnail in that header); the owner was told and chose it anyway. The invite and "It's live" kept their colour posters here; on 2026-12-24 the owner asked for both to be plain too, so they now use the same header.

## Phone (under 1024px)

### The event page, top to bottom

1. **Photo**, only if `event.cover_image`: full width of the content, 4:3, `Radius.lg`. A photo taller than it is wide (a flyer) is shown whole instead, centred, at most 420 high and, on a phone, at most half the screen ([#408](https://github.com/aveturi14/wya/issues/408), owner, 24 December 2026).
2. **Italic line**: `event.poster_line`, or "you're hosting" for a host without one. Nothing otherwise.
3. **Title**: the poster face (`theme.type.poster`, uppercase, fitted with `fitTitle`), in `colors.text`. `theme.type.poster` sets no colour, so give it one.
4. **Date line**: `eventWhen(event)` (start and end); a guest also sees "· by Hana".
5. **What you do**: the host's Invite / Remind / Manage tiles, or the guest's I'm in / Maybe / Can't go, which become "You're in · Change" after answering. Use `ActionTiles`, `AnswerButtons` and `StatusLine` as they are; where the drawing's button colour differs from theirs, theirs wins.
6. **Who's coming** (host: the four counts and bar, as in `HostTools`) or **Who's going** (guest: faces and count). Tapping opens the guest list sheet, as today.
7. **One card with three rows**, each with an icon, a name, one line under it and a chevron: Chat, Money, Photos.
8. **Venue**: name, address, Directions, contact.
9. **"From you" / "From Hana"**: description, notes, dress chip.

The end of the page needs room for the floating arrow (about 84px in the drawing).

### The line under each row

| Row | Text | Where the data is |
|---|---|---|
| Chat | `Sender: last message` ("You" for your own); "No messages yet" | `get_my_chats` (has `event_id`, `last_message`, `last_sender_id`, `last_sender_name`), as `src/app/(tabs)/chats.tsx` does |
| Money | "Gus owes you $103.09" / "You owe Hana $103.09" / "Nothing owed" | `useObligations()`, already loaded by the page, filtered to this event |
| Photos | "9 photos" / "None yet" | `get_album` (`useAlbum`) |

The drawing only shows one person owing. **Proposed** for the other cases (say so in the PR): several people, "3 people owe you $42.00" (a total that matches the Money page); paid but not confirmed, "1 payment to confirm" for the payee and "Waiting for Hana to confirm" for the payer. Always words for direction, never a bare number (rule 8).

### The full pages (Chat, Money, Photos)

- Slide up from the bottom over the event page and cover it completely.
- Top: the floating pill (photo circle if there is a photo, event name, start date and time only, for example "Sun 18 Oct · 11:58 AM"). Tapping it closes the page. No "Chat / Money / Photos" heading, no tabs, no ••• here.
- Bottom left, the back arrow:
  - **Chat:** arrow, then the message box with its + inside, then send.
  - **Money:** arrow, then **Ask for money** filling the rest. Only for the host or someone going; otherwise just the arrow.
  - **Photos:** the floating arrow alone. Add and Save all stay in the page's header row, as today.
- The bodies are today's `ChatTab`, `MoneyTab` and `PhotosTab`.

### The floating buttons on the event page

- **Back arrow**, bottom left (52pt, `colors.surface`, soft shadow): goes where today's back goes. It slides away when the page scrolls down and returns on scroll up, using the same rule as the bottom bar (`barHiddenAfter` in `src/hooks/useTabBarSpace.ts`). Never hidden under VoiceOver.
- **••• (guests only)**, bottom right, mirroring the arrow: opens today's `EventMenu` (share, invite, stop direct invites). Show it only when `openMenu` exists. (Claude's choice; the owner was told and did not object.)
- Both sit at `useTabBarOffset()` above the bottom edge.

## Desktop (1024px and up)

- **Top bar:** wya logo and "‹ Home" on the left (it said "All events" until that became a page, #392); a pill with **Details · Chat · Money · Photos** in the middle, in place of Events · Chats · Money · Photos · Activity; the bell (with its badge) and your avatar on the right. No "New event" button inside an event. Guests' ••• sits next to the bell.
- **Width:** 1160px at most, centred.
- **Left column, about 380px, the same on every tab:** photo, italic line, title, date, host tiles or answer buttons, who's coming. It scrolls by itself. No back arrow in it.
- **Right column:** Details (venue, Find a time, deposit, notes, venue photos), Chat (messages with + and send under them), Money (the list with "Ask for money" under it), Photos.
- Pages outside one event (edit, Manage, receipt, pay) keep today's top bar.

## Who sees what (unchanged rules)

| Person | Differences |
|---|---|
| Asking to join | "Hana will let you know" card instead of buttons; no Money or Photos row or tab |
| Declined | No address (venue name only); no Photos row or tab |
| Invited and not answered, declined, or asking to join | Chat is locked, with today's message |
| Marked absent | No Money row or tab |
| Not on the event / signed out | As today ("Event not found" / sign-in) |

Don't loosen any access rule (`docs/ACCESS_MATRIX.md`). Nothing here needs a database change.

## Not drawn

Keep today's behaviour and put a screenshot in the PR for each, so the owner can see it. Ask before inventing anything new.

| Thing | Default |
|---|---|
| Deposit: the Pay row (guest) and the collection card (organiser) | Stays on the event page with the venue, as today (on desktop, in Details) |
| Shares of bills that are rows on the page today (`useMoneyRows`) | Summed into the Money row's line; payable from the Money page |
| Find a time (open events) | Above the venue; the date line says "Time TBD" |
| Join requests (host) | Under the host tiles (desktop: in the left column) |
| "Add a note for the host" | End of the page |
| Venue photos | After the notes, as today |
| Confetti and the arrival celebration | Unchanged |
| Loading, "Couldn't load this event", "Event not found" | Unchanged |
| Very long title | Fitted by `fitTitle`; check it at 390px and 1024px |
| "It's live", desktop Chats page | Not part of this job |

## Motion

All timings from `src/constants/motion.ts`; `transform` and `opacity` only. In [MOTION.md](MOTION.md) these are M22 and M23 (the bottom bar is M21).

- **Full page:** up over `Motion.slow`, ease-out; down over `Motion.base`, ease-in. Under Reduce Motion it just appears and disappears.
- **Floating arrow:** out over `Motion.fast`, back over `Motion.base`, like the bottom bar.
- **Desktop tabs:** the content crossfades, as today.

## The bottom bar (already built, don't redo)

The owner also asked for the phone bottom bar (Events · Chats · + · Money · You) to **disappear when you scroll down and come back when you scroll up**. That is [#393](https://github.com/aveturi14/wya/issues/393), built on branch `feat/393-hide-tab-bar` together with the fix for the invisible Home heading (#391). If it isn't on `main` yet, start from that branch.

- The rule (`barHiddenAfter`, `src/hooks/useTabBarSpace.ts`): down hides, up shows, near the top always shows; moves under 8px and the iOS bounce past the end are ignored.
- `src/components/ui/TabScreen.tsx` reports scrolling; `BottomBar` in `src/components/nav/AppTabBar.tsx` slides. Changing tab brings it back; VoiceOver never loses it; desktop is unaffected.
- Evidence it is the usual pattern: [Android Material](https://developer.android.com/reference/com/google/android/material/behavior/HideViewOnScrollBehavior), [Apple, iOS 26](https://developer.apple.com/documentation/swiftui/tabbarminimizebehavior/onscrolldown).

## Build notes

| File | Change |
|---|---|
| `src/app/event/[id].tsx` | The layout: phone page plus three full pages; desktop two columns. `EventTabs` and `TitleBar` are no longer used here (`TitleBar` stays for Manage and the guest sheet) |
| `src/components/event/EventPoster.tsx` | Becomes the plain header (photo, line, title, date). Keep the `eventWhen` export; Manage and `ChatPane` use it |
| `src/components/event/DetailsTab.tsx`, `useMoneyRows.tsx` | Venue and notes cards; bill-share rows leave the page |
| `src/components/receipts/BillsTab.tsx`, `src/components/event/MoneyTab.tsx` | Remove the scan/upload button with `onScan`, `starting` and `useStartReceipt` there. `AskSheet` still scans (After, "Tick what you had") |
| `src/app/event/_layout.tsx`, `src/components/nav/AppTabBar.tsx` | The desktop event top bar. `WithTopBar` wraps every event route, so the event page needs its own bar while edit and Manage keep the normal one |
| `src/components/ui/PosterField.tsx` | Left alone here; removed once "It's live" went plain (decision 26) |

- **Links:** `?tab=chat`, `?tab=money`, `?tab=bills` and `?tab=photos` (from Chats, Activity, Home, notifications) must still open the right page on phones and tab on desktop.
- **Suggested, smallest way to do the full pages:** keep one route and today's `tab` state, draw the page as an overlay, and turn off the iOS swipe-back while one is open (`navigation.setOptions` on the screen and its parent; a `Stack.Screen` on the inner stack alone did not stop it) so it can't drop you out of the event. Check what the browser's back button does.
- **Chat keyboard:** the message box and the arrow must sit above the keyboard on iPhone.
- **Accessibility:** rows and floating buttons are at least 44pt with labels ("Back", "More", "Back to <event>").
- **Tests to expect to change:** `tests/components/event/EventPage.test.tsx` (presses tabs and "More"), `tests/components/cards/Bills.test.tsx` (expects "Scan a receipt"), `tests/e2e/guest.spec.ts` and `navigation.spec.ts` (find the event's tablist).
- **Flows:** update `docs/flows/event.md` sections 1 and 2, and the Money tab entry in `docs/flows/bills.md`.
- **One button, one extra tap:** scanning a receipt from the Money page now takes "Ask for money" then "Scan". The owner chose this.

## Done means

State on 2026-12-24 ([#396](https://github.com/aveturi14/wya/pull/396)):

- [x] Matches the drawing on phone and desktop, light and dark, with and without a photo, as host and as guest. Screenshots in the PR.
- [x] Every row in "Who sees what" and "Not drawn" checked. "Asking to join" can't reach the page at all (#399, older than this).
- [x] Old tab links still work.
- [ ] Reduce Motion and VoiceOver: **not checked on a device.**
- [x] A test for each new rule (row summaries, floating arrow, one Money button), each broken once to see it fail.
- [x] `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:components`, the web end-to-end tests.
- [x] Flows, `CLAUDE.md`'s code map and this file's status line updated.
- [x] No merge, no push to `main`.
