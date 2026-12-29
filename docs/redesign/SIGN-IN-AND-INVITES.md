# Sign-in and invite links: build spec

**Agreed with the owner on 27 December 2026. Built: #432 (database), #433 (sign-in), #434 (invite), #435 (money link).** The work is epic [#436](https://github.com/aveturi14/wya/issues/436), split into [#432](https://github.com/aveturi14/wya/issues/432) (database), [#433](https://github.com/aveturi14/wya/issues/433) (sign-in), [#434](https://github.com/aveturi14/wya/issues/434) (invite) and [#435](https://github.com/aveturi14/wya/issues/435) (money link).

**The drawing:** open [`pages/16-sign-in-and-invites.html`](pages/16-sign-in-and-invites.html) in a browser. Every screen below has an ID (L1, V3…) that matches its caption there. Names, prices and pictures are made up.

**Build it to match exactly.** The owner approved these pictures, not a direction. Copy the sizes, words and order below; don't restyle, add or "improve". Where this file and the drawing disagree, this file wins. Where both are silent, see [Not drawn](#not-drawn-what-to-do) and don't guess.

| Stills | |
|---|---|
| Sign in | [phone](previews/16-sign-in-phone.jpg), [laptop](previews/16-sign-in-laptop.jpg) |
| Invite, no photo | [phone](previews/16-invite-plain-phone.jpg), [laptop](previews/16-invite-plain-laptop.jpg) |
| Invite, with a photo | [phone](previews/16-invite-photo-phone.jpg), [laptop](previews/16-invite-photo-laptop.jpg) |
| After you answer | [phone](previews/16-after-answer-phone.jpg) |
| Money link | [phone](previews/16-money-link-phone.jpg), [laptop](previews/16-money-link-laptop.jpg) |

## Why

- The owner didn't like the moving poster wall on phone sign-in (decision 28): "make it more clean and considered and not slop looking".
- A first plain version had a huge logo: "kinda off-putting". The **medium** logo was picked over a small one.
- The invite without a photo "looks bland", while the money link "looks good". So the invite takes the money link's shape.
- The invite never told people about a deposit, and the money link never showed the event's photo. The owner agreed to show both to signed-out people who have the link.

## What was decided

| # | Decision | Replaces |
|---|---|---|
| 29 | Phone sign-in is plain: a medium "wya." with a changing italic answer under it, one button, then one question per page. No posters, no panel | Decision 28, on phones |
| 30 | Every link opens the same way: who sent it at the top, then the plan, then the buttons at the bottom. Without a photo, the plan is one card with rows | Decision 26's header, on the invite only. It's live and the event page don't change |
| 31 | The invite shows a deposit (amount and due date), and the money link shows the event's photo, signed out too | "The invite never mentions money" |
| 32 | On a phone, what you read is at the top and what you tap is at the bottom. With the keyboard open, the button sits right above it | New rule for these pages |

**Rejected, don't bring back:** moving or still posters behind sign-in; the very large logo; the small corner logo on L1; a big calendar date in place of a missing photo; a button in the middle of a page.

## Reading the numbers

- 1 CSS px in the drawing is 1pt in the app. Phones are drawn 393 × 852, laptops 1280 wide.
- Positions are from the top left of the screen, status bar included (54 high in the drawing). In the app, the top padding comes from `useTopInset()`, so treat the vertical positions as gaps, not fixed offsets.
- Colours are theme roles from `src/constants/theme.ts`, never hex values in a screen.
- `theme.type.*` styles are the base; override size and line height where a number here differs. Keep `TEXT_FIX`.

| In the drawing | Role |
|---|---|
| page | `background` |
| card, input, laptop card | `surface` |
| soft button, bubble, note, empty code box, back button | `surfaceAlt` |
| pop-up | `sheet`; the dimmed page behind is `overlay` |
| text / grey text | `text` / `textSecondary` |
| thin lines, input edges | `outline` |
| filled button and its label | `primary` / `onPrimary` |
| the dot in "wya." and the typing cursor | `secondary` (pink) |

Fonts: `Fonts.display` (Geist bold) for "wya." and headings; `Fonts.serif` (Instrument Serif italic) for the changing answer and the last word of a pop-up heading; `Fonts.poster` (Archivo Expanded) for event titles; Geist for the rest.

Shared shapes:

| Piece | Size |
|---|---|
| Side margin | 20 |
| Main button | 54 high, full width, pill, 16 semibold |
| Answer buttons and soft buttons | 52 high, pill, 16 semibold |
| Card shadow (light only) | `0 8px 28px -14px rgba(0,0,0,.18)`; none in dark |
| Laptop card shadow (light only) | `0 14px 40px -18px rgba(0,0,0,.3)`; none in dark |

## Part 1: signing in

### L1. First screen (phone)

Top to bottom:

1. **"wya."** 60 bold, line height 60, letter spacing -0.055em, left aligned at 20. It starts 190 below the status bar (244 on an 852-high screen). On shorter phones shrink that gap, never the text, so nothing overlaps. The dot is pink.
2. **The answer**, 8 below: Instrument Serif italic 60, line height 60, letter spacing -0.025em, colour `text`. The box is always 200 high, so the page never moves.
3. **At the foot:** "Invites, chat and shared costs for plans with friends." (16, line height 23, grey), 22 below it the button **"Continue with email"**, and 38 under that (or the safe area, if larger).

There's no back arrow, no "Sign in" and no second button. "Continue with email" goes to L2.

The answer reads as a reply to "wya" (where you at). It changes between these four, in order, with these line breaks:

| 1 | 2 | 3 | 4 |
|---|---|---|---|
| rooftop, / from 8. bring / a jacket | Nonna's / at 7, table / for nine | the beach. / Gus has / the esky | ten minutes / away, save / me a seat |

**Motion:** each stays 3.5 seconds, start to start. Fade in 420ms, hold, fade out 420ms ending as the next begins. Opacity only: no sliding, typing or blur. The first is already visible when the page opens. Add named tokens in `src/constants/motion.ts` and a row in [MOTION.md](MOTION.md). With Reduce Motion on, show the first and never change it.

**Screen readers:** the answers are decoration, so hide them. "wya" is the page's heading.

### L2. Email (phone)

1. Back button: 44 round, `surfaceAlt`, 8 below the status bar. Goes to L1.
2. **"What's your email?"** 34 bold, line height 37, letter spacing -0.045em, 26 below the back button. No italic word.
3. "We'll send you a code. Same step if you're new." 16/23, grey, 8 below.
4. Input: 24 below, 56 high, corner 14, 1.5 edge in `text`, 17 text, pink cursor. No label above it; the heading is its accessibility label.
5. **"Use a password instead"**, 18 below, left aligned, 15 medium, grey. A text link with a 44pt tap area. Goes to L5.
6. **"Send code"**, filled, 14 above the keyboard.

The keyboard is up when the page opens. The last email used on the device is still filled in (`LAST_EMAIL_KEY`).

### L3. Code (phone)

1. Back button: goes to L2 with the email still there (`backToDetails`). It takes the place of "Change email" on this page.
2. **"Enter your code"**, then "Sent to alex@example.com".
3. Eight boxes, 24 below: equal width, gap 7, 54 high, corner 12, `surfaceAlt`, digits 22 semibold. The current box is `surface` with a 1.5 edge in `text` and a pink cursor.
4. "Send a new code in 42s", 18 below, 15 medium, grey. At zero it becomes the link "Send a new code".

**There is no button.** The eighth digit signs you in (`CodeBoxes` `onFull` already does this). Autofill and paste must still work through the one real input.

### L4. Name (phone)

New people only, asked once, after the code (`src/components/auth/AskName.tsx`). Same layout as L2, but **no back button** (they're already signed in); keep the empty 52 where it would be. "What's your name?", "Friends see it on guest lists and in chat.", the input, **"Save name"**.

### L5. Password (phone)

Same layout. "Enter your password", "For alex@example.com", the input, then two links 18 apart: **"Forgot password?"** and **"Email me a code instead"**. Button **"Sign in"**. Back goes to L2.

The email comes from L2, so the page has one box. If L2's email is empty or has no @, "Use a password instead" shows "Enter your email" on L2 and stays there.

### L6. Sign in (laptop, 1024px and up)

- One row, 920 wide, centred both ways: words on the left, a 380 card on the right, 40 between. No top bar.
- Left: "wya." at 92 (line height 92), 6 below it the answer at 92, line height 90, in a box 290 high. Same four answers, same motion.
- Card: `surface`, corner 22, padding 22, 14 between items. "What's your email?" (23 bold, line height 27), "We'll send you a code. Same step if you're new." (14/19, grey, left aligned), the input, **"Send code"**, and "Use a password instead" centred (14 semibold, grey).
- There's no "Continue with email" on a laptop: the email box is already there.
- Code, name and password change what's in the card; the words on the left stay.

## Part 2: the invite

### The top line (every link, phone and laptop)

Round face 52, then 12 to the right the sender's **full name** (19 bold, letter spacing -0.03em) with one grey line under it (15):

| Page | Line |
|---|---|
| Invite, and after "Can't go" | invited you |
| Waiting for the host | has your request |
| Money link | is collecting money |

On a phone "wya." (20 bold) sits at the top right of this line. On a laptop it's in the top bar instead. Make this one shared component; the invite and the money link both use it. The face is the initial on a colour (`Avatar`); the invite preview doesn't return the host's photo and this job doesn't add it.

The rest of the page follows with 12 between items (14 on a laptop).

### V1. No photo (phone)

1. **One card:** corner 26, padding 24 top, 22 sides, 8 bottom.
   - Title: poster face, uppercase, 47, line height 0.9, letter spacing -0.04em. Long titles shrink with `fitTitle`, three lines at most.
   - 22 below, rows split by a 1pt `outline` line above each. Each row is 14 padding top and bottom, 17 text on a 23 line: grey label left, semibold value right, right aligned, wrapping if long.

   | Label | Value | Hide the row when |
   |---|---|---|
   | When | Wed 30 Dec, 7pm | never |
   | Where | Hannah's place (`venue_name`, never the address) | there's no venue |
   | Who's coming | 4 going, 1 maybe | both are zero |
   | Deposit | $20 by Mon 28 Dec | there's no live deposit |

2. **The host's note** as a message bubble: `surfaceAlt`, corners 20 with 5 at the bottom left, padding 12 by 16, 16/22 text, as wide as its words up to 88%. No "From Hannah" label. Hidden when empty.
3. **At the bottom of the page**, 34 above the edge:
   - I'm in / Maybe / Can't go in one row, widths 1.3 : 1 : 1, gap 7. "I'm in" is the event's lead colour (`eventLead`); the others are `surfaceAlt`.
   - "The address shows once you're in." 14/19, grey, centred. No lock icon.
   - "I already have an account", 14 semibold, grey, centred. Only when signed out.

A page taller than the screen scrolls, and the buttons come after the content, as now.

### V2. No date yet

An event with `kind = 'open'`. The When value is **"Not set yet. You'll vote once you're in"** on two lines. Never show the stored date: it's a placeholder.

### V3. A deposit, no photo

The Deposit row, as above. Nothing else changes.

### V4. With a photo (phone)

No card. The photo, then the words on the plain page:

1. Photo: full width, 4:3, corner 18.
2. Title: poster face, 33, line height 0.94, letter spacing -0.03em, fitted.
3. Two lines, 15 semibold on 21: "Wed 30 Dec, 7pm", then "Hannah's place" followed by "4 going, 1 maybe" in regular grey.
4. The host's bubble.
5. The same bottom block, but "I'm in" is `primary` (black; white in dark).

### V5. The host approves guests

A note under the plan: `surfaceAlt`, corner 14, padding 12 by 14, 14/19 grey: "**Hannah approves each guest.** Say you're in and they'll get a note to let you in." The bold part is in `text`. The line under the buttons stays "The address shows once you're in."

### V6. A deposit, with a photo

A row under the plan: `surface`, corner 14, padding 11 by 14, card shadow. Left: "Deposit for the table" (15 semibold) over "Pay Hannah by Mon 28 Dec, once you're in" (13 grey). Right: "$20" (20 bold, letter spacing -0.03em). It's information, not a button. For the words "for the table", see [Owner questions](#owner-questions).

### V7. A tall photo

Shown whole and centred, corner 18, no crop. Keep `EventPoster`'s rule (decision 27: at most 420, and half the screen on a phone); the drawing shows 340 on an 852 screen, so **cap it at 40% of the screen height here** to keep the words and buttons in view.

### V8 and V9. Laptop

- Content 920 wide, centred. Top bar 26 from the top: "wya." (26 bold) left; "Sign in" right, a pill with a 1.5 `outline` edge, 15 semibold, padding 10 by 18, only when signed out.
- 22 below, two columns: the plan (540) and a 340 card, 40 between, tops level.
- Left without a photo (V8): top line, V1's card, bubble. With one (V9): top line, photo 340 high and full width (a tall one is whole), title at 42, the two lines, bubble.
- Right card: `surface`, corner 22, padding 22, 14 between items: **"Are you coming?"** (23 bold), then the deposit or approval note if there is one, then the three buttons **stacked, one per row** (today two share a row), then the address line.
- Deposit note in the card (V9): "**$20 deposit for the table.** Pay Hannah by Mon 28 Dec, once you're in." **It comes before the buttons**, so nobody answers without seeing it. Without a photo the deposit is a row in the plan card, not a note as well.
- "Hannah invited you" is no longer in the card; it's in the top line.

## Part 3: after you answer

What happens is unchanged (`src/app/invite/[code].tsx`, `docs/flows/invite.md`). Only the look and words change.

### W1. "Save your *answer*" (I'm in or Maybe, signed out)

The usual pop-up (`Sheet`), over the dimmed invite.

- Heading 23 bold with the last word in serif italic 28.
- One line, 15/21 grey: "You're in for Dinner party. We'll email you a code, no password."
  - Maybe: "You're a maybe for Dinner party. We'll email you a code, no password."
  - Host approves: add "Hannah approves new guests, so this asks to join." after the first sentence.
- "Your name" and "Email": label 13 semibold grey, box 50 high, corner 13, 1 `outline` edge; the active one 1.5 in `text`. 12 between fields.
- **"Email me a code"**, 14 below. The old line "Already used wya? Same email, same account." goes.

### W2. "Check your *email*"

"Sent to alex@example.com", the eight boxes from L3 (16 below), then one row: "Send a new code in 42s" left in grey, **"Change email"** right in `text`. **No Confirm button.** A wrong code still shakes the row, buzzes and clears it (M18).

### W3. Waiting for the host

Top line with "has your request". Then a small card (padding 16, corner 20): a 64 square of the photo (corner 14), 14 to its right the title (poster face 22) and the date (14 grey). 38 below the card (12 gap plus 26 padding), centred: **"Hannah will let you know"** (23 bold), "You asked to join. You'll see the answer in Activity." (16/23 grey). At the bottom: **"Go home"**, soft. This replaces the old colour poster and its glow.

### W4. After "Can't go"

Same page: "invited you", the small card, **"Hannah knows you can't make it"**, "Thanks for the heads-up." At the bottom: **"I'm in after all"**, soft, and under it the link **"Make your own event"** (14 semibold grey). The "Plans that actually happen" promo card goes. The owner specifically asked for this button to be at the bottom like the others.

The name and note pop-up before it (`DeclineSheet`) doesn't change.

## Part 4: the money link

### M1. With a photo (phone)

1. Top line, "is collecting money", with the organiser's photo if they have one (as today).
2. The event's photo, as V4.
3. Collection title: 27 bold, line height 30, letter spacing -0.045em. **Not** the poster face: money is never decorated (rule 8).
4. Three boxes, 14 below, gap 8, corner 12, padding 9 by 11, `surfaceAlt`: Each / Pay by / In so far (label 13 grey, value 15 medium).
5. "Needs 4 people paid by then, or it closes and anyone who paid sorts it out with Hannah. You pay Hannah by PayID once they let you in." 14/19 grey, left aligned.
6. The safety note, same look as V5's: "When you pay, check your bank shows **Hannah Host**. If it doesn't, don't send it." **Never cut or shorten this one.** Under it, as a caption, the money terms (`moneyTerms`, #477), not shown to the organiser.
7. At the bottom: **"I'm in, $25"** (`primary`, no icon) and "I already have an account".

Without a photo, keep today's page (the owner likes it) with the shared top line and the buttons at the bottom. Keep the "Booking:" line when there is one, "Report this" for signed-in people, and every signed-in state (organiser, member, waiting, declined, closed, full).

### M2. Laptop

Same frame as V8/V9. Left: top line, photo 340 high, title (34 bold, line height 37), "Needs 4 people paid by Wed 30 Dec, or it closes and anyone who paid sorts it out with Hannah." Right card: the three boxes, "I'm in, $25", "You pay Hannah by PayID once they let you in.", the safety note.

"I'm in" while signed out opens `EmailCodeSignIn`. Give it W1's fields and W2's code step so the two match; keep its heading "You're nearly *in*" and its rule that closing it keeps your step.

## Dates and amounts

- On these pages: "Wed 30 Dec, 7pm", or "7:30pm" when it isn't on the hour. Not "Wed 30 Dec · 7:00 PM". `formatDeadline` in `src/lib/collections.ts` already does the time part; share it rather than writing another.
- Deposit due date: day only, "Mon 28 Dec". If it's due today: "today".
- "Pay by" on the money link keeps the time when it's due today (`formatDeadline`), otherwise the day only, as drawn.
- Amounts: `formatMoney` ("$20", "$20.50"). In Geist, as drawn and as the money link does today: a small exception to rule 8, which asks for Geist Mono.
- Counts: "4 going, 1 maybe". Leave out a part that is zero.

## Database

One new, re-runnable migration ([#432](https://github.com/aveturi14/wya/issues/432)). It widens what a signed-out person can see, which the owner agreed to on 27 December 2026. **Ask before applying it to any hosted database.**

**`get_invite_preview_v3(p_code text)`**: everything v2 returns, plus:

| Column | Value |
|---|---|
| `collect_cents int` | the live deposit's `per_person_cents`, else null |
| `collect_deadline timestamptz` | its `deadline`, else null |

- A new function, because Postgres can't change what an existing one returns. Keep v1 and v2 for builds already out.
- Don't reuse `deposit_mode`, `deposit_cents` or `cutoff_hours`: they're the switched-off pledges and must stay unused.
- Return a deposit only when all are true: the link is `open`; the collection is for this event, not `standalone`, `status = 'open'` and `deadline > now()`; its organiser is the event's host (the page says "Pay Hannah"); and it isn't full (`max_people`).
- Never return its title, note, id, link code, who joined, how many paid, or a PayID.
- Follow v2: `security definer`, `set search_path = ''`, revoke from public, grant to `anon` and `authenticated`, and add the name to the allow list in `private.access_gaps()`.
- The app calls v3 and falls back to v2, then v1, on `PGRST202`, as `src/app/invite/[code].tsx` does for v2 now. Staging gets app code before migrations, so without this every staging invite breaks.

**`get_collection_preview(p_code)`**: returns `jsonb`, so replace it in place and add `event_image` (the event's `cover_image`). Null for a standalone collection, and not returned at all when the link is off. Not the event's title, date, place or id.

**Checks in `rls_check.py`:** signed out, v3 shows the amount and date of a live deposit; it shows nothing for a passed deadline, a cancelled or full collection, one run by someone else, or an expired or used-up link; v3's keys are exactly v2's plus two; the collection preview has the photo when open and doesn't when off or standalone. Regenerate `src/lib/database.types.ts`. Update `docs/ACCESS_MATRIX.md`.

Saying "I'm in" to the event doesn't join the deposit. Nobody owes anything until they tap "I'm in" on the deposit itself. Nothing on these pages may suggest otherwise.

## Files

| Job | Change | Remove |
|---|---|---|
| Database | new migration, `rls_check.py`, `src/lib/database.types.ts`, `docs/ACCESS_MATRIX.md` | |
| Sign-in | `src/components/AuthShell.tsx`, `src/app/(auth)/login.tsx`, `src/app/(auth)/forgot.tsx`, `src/app/reset-password.tsx`, `src/components/auth/AskName.tsx`, `src/components/auth/CodeBoxes.tsx`, `src/constants/motion.ts`, `MOTION.md`; a new component for the changing answer | `src/components/auth/PosterWall.tsx`, `Motion.wallLoop`, `Motion.wallLoopSlow` |
| Invite | `src/components/invite/InviteView.tsx`, `SaveAnswerSheet.tsx`, `Declined.tsx`, `src/app/invite/[code].tsx`, `src/components/ui/AnswerButtons.tsx` (stacked, three rows); new shared top line and small event card | the "invited you" sticker on this page |
| Money link | `src/app/c/[code].tsx`, `src/components/EmailCodeSignIn.tsx`, the preview type in `src/lib/collections.ts` | |

Careful with shared pieces:

- `EventPoster` is also the header of the event page and It's live, which **don't change**. Don't restyle it for the invite; put the invite's layout in `InviteView`.
- `PopSticker` is still used by the arrival celebration, and `Poster` by many screens. Keep both.
- `CodeBoxes` is used by sign-in, the invite and the money link. The sign-in job changes it; the other two only use it.
- `AuthShell` is used by sign-in, name, forgot and reset. Change them together.
- `useEmailCode` holds the logic. None of this needs a change to how codes are sent or checked.

**Order:** database and sign-in can run at the same time. The invite comes after both (it needs the deposit and the new code boxes). The money link comes last (it reuses the invite's top line and laptop frame). Open each PR against `main` after the one before it has merged; don't stack them.

## Not drawn: what to do

Follow this table and list each one you hit under "Owner decision" in the PR, with a picture.

| Case | Do this |
|---|---|
| Forgot and reset password | L2's layout, with today's words and rules. Heading without an italic word |
| An error on a sign-in page | Under the input, 14, `dangerText`, announced to screen readers. Today's messages |
| Checking the code | Boxes stop taking input; a small spinner replaces the "Send a new code" line |
| The code didn't go through (no connection) | Keep the digits, show the error, and offer "Try again" as a text link. Without it there's no way to resend, as the button is gone |
| Code, name or password on a laptop | Same words inside the 380 card. The name step keeps today's dialog |
| Small phones, or the largest text | The page scrolls; the button stays last. Cap "wya." and the answer at 1.2 times |
| Host approves, no photo | V5's note, under the card |
| No date yet, with a photo | First line: "Date not set yet. You'll vote once you're in" |
| Host approves, on a laptop | V5's note in the right card, above the buttons |
| Approval and a deposit together | Deposit first, then the approval note |
| W3 and W4 without a photo | The small card with just the title and date |
| W3 and W4 on a laptop | The plan stays on the left; the words and buttons take over the right card |
| W3 and W4 with no date | "Date not set yet" |
| Signed in, on an invite waiting for an answer | The same page without "I already have an account" |
| Expired, used-up or full link | Drop the grey poster. The small card, today's words, and "Go home" at the bottom |
| Broken link, or no connection | Today's words, with the button at the bottom |
| Money link, no photo, on a laptop | M2 without the photo |

## Owner questions

Each has a safe default, so none blocks the build. Raise them in the PR.

1. **"For the table".** The pictures say "Deposit for the table", but those words would come from the deposit's title, which the host types, and the owner agreed only to the amount and date. **Default:** "Deposit" (V6) and "$20 deposit." (V9), and the title isn't returned.
2. **The host's italic line** (`poster_line`) isn't in the drawings, but hosts can still write one and today's invite shows it. **Default:** keep it when there is one, above the title, in today's style.
3. **"I already have an account" on a link** opens sign-in. **Default:** L1 like everyone else, with a back arrow to the link (`returnTo` and AUTH-H12 must keep working). Going straight to L2 would save a tap.

## Must keep working

- Answer first, account second. The link isn't used up until someone has answered and signed in.
- Closing W1 or W2 clears the held answer. After a dropped connection the answer is kept for the retry.
- `returnTo` after signing in; the email remembered on the device; new and returning people use the same button.
- Raw errors never show (`friendlyError`).
- Someone already on the event gets in even through a stopped link.
- "Can't go" needs no account.
- The address is never on these pages, and names other than the sender's never are.

## Tests

Update, don't delete, the tests that check behaviour. These look for words or steps that change:

| Test | Because |
|---|---|
| `tests/components/auth/login.test.tsx`, `AuthShell.test.tsx`, `AskName.test.tsx`, `EmailCodeSignIn.test.tsx` | new first screen and steps, "Send code", no "Continue" |
| `tests/components/auth/invite.test.tsx`, `invite/InviteView.test.tsx`, `invite/InviteAnswerFlow.test.tsx`, `invite/SaveAnswerSheet.test.tsx`, `event/InviteScreen.test.tsx` | the top line, date format, no Confirm, preview v3 |
| `tests/e2e/helpers.ts` (`signIn`), `signed-out.spec.ts`, `account.spec.ts`, `ask-name.spec.ts`, `invite.spec.ts`, `everyday.spec.ts`, `collect.spec.ts` | "Plans that actually happen" is no longer the heading; phone sign-in has one more step |

Add: the answers hold still with Reduce Motion and are hidden from screen readers; the eighth digit signs in without a button; "Try again" after no connection; each card row hides when empty; a deposit shows with and without a photo and comes before the buttons on a laptop; an open event never shows its stored date; v3 missing falls back to v2 then v1; the safety note is on the money link in every state.

`docs/flows/auth.md`, `invite.md` and `collections.md`: update the paths and coverage rows in the PR that changes them. Keep the IDs.

## Done when

- [ ] Every ID (L1 to L6, V1 to V9, W1 to W4, M1, M2) compared side by side with the drawing, light and dark. Say in the PR which you compared.
- [ ] Screenshots in the PR: phone at 393 × 852 and laptop at 1280 wide, next to the drawing.
- [ ] Checked with a long title, a long name, no venue, no guests, a very long note, all seven event colours, and a tall photo.
- [ ] The smallest phone (320 wide) and the largest text size: nothing cut off.
- [ ] The definition of done in [README.md](README.md), including typecheck, lint and all tests.
- [ ] The poster wall and everything only it used are gone.
