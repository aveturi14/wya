# Simplifying wya's paths, in line with the redesign

> **History (24 December 2026).** Every job is merged. Kept for the hallway tasks and the record of what was cut and why.

Drafted 2026-12-12. This is a decision document: it changes no code. It answers one question: **which paths in today's app should we stop building on, delete or decide about now, so no work goes into something the redesign (epic #313) replaces?**

**The redesign now comes before the App Store launch** (owner, 2026-12-12). So nothing here is "after launch": each removal is done by the redesign job that already owns those files, and the four decisions it needed were made on 2026-12-22 (#334).

## What it's built from

- **The real navigation graph**: every `router.push` / `replace` / `navigate` and redirect in `app/`, `components/`, `lib/` (26 route files, 73 calls).
- **Every database call by file**: 69 RPCs and direct writes, mapped to the screens that make them.
- **The redesign's own pages**, read as text: `03-structure.html` (screen map, measured core jobs, final test) and `10-build-plan.html` (J0–J13), plus `README.md`.
- **`docs/flows/`**: the combination matrix (`journeys.md` section 3), the gaps (section 4) and the possible-bug list in `README.md`.
- **Open issues** (the `discuss` label, #105, #190 and its latest comment, #313–#327).

**How far to trust it.** The redesign's structure page already counted the three core jobs on the running app, and those numbers are reused here. The new counts below (entry points, places money shows) are **counted from code**, not tapped through. Per the design-basics guidance, a walkthrough by an agent is an inspection, not evidence from users: the hallway test at the end is that evidence.

`find-skills` turned up `ux-audit` and `information-architecture` skills (several thousand installs each). I didn't install them: the redesign already did the information architecture (gate a), and what's left here is a code-against-mockup diff, which they don't cover.

## The headline

The redesign already fixes the five root causes, and its screen map says **"Nothing is deleted; hidden things stay in the code until a removal issue is signed off."** Nobody has written those removal issues yet, and four areas fall outside the mockups altogether. Three things follow from that.

1. **Test work is the biggest risk of waste, not feature work.** Epic #190's open suites (#195 e2e, #196 component, #201 visual baselines) target screens that J2, J4, J5, J6, J8, J10 and J11 rewrite. Of today's 50 component suites, `HostTools`, `RsvpBar`, `DuesPanel`, `Bills`, `DuesScreen`, `register`, `login`, `AttendanceCard` and `SplitWhoSheet` test screens that are going away or changing shape. See "Freeze list".
2. **Money still has nine ways to start and three ways to store it.** The redesign gives it one button ("Ask for money"), but its own pages disagree on what's inside: two kinds (J10) or three (the structure page's `/dues` row). Settled 2026-12-22: two kinds (cut 4).
3. **A whole leftover chain from pledges is still live**, even with pledges switched off: Who came, `/here` check-in, track records and Came to / Hosted. The redesign hides two of its screens and quietly drops the button that starts it. Delete the chain on purpose rather than leaving it half visible.

## Freeze list: don't build or test these until their redesign job lands

> **Lifted on 24 December 2026:** every redesign job is merged. Kept as a record.

| Don't spend time on | Replaced by | Do this instead |
|---|---|---|
| Password registration UI (`register.tsx`), password-first login | J11 (code sign-in; register merges in) | Test `send-code` and `accept_invite` at the database / Edge Function level (#198); they survive |
| Invite page "sign in, then RSVP" UI, the two "I'm in"s | J2 (answer first) | e2e should assert the **outcome** (guest ends Going and sees the address) through helpers that hide the clicks, so J2 only rewrites the helper |
| Create's access-settings step, `EventForm` refactor #49 | J6 (two steps; settings move to Manage) | Close or fold #49 into J6 |
| Splitting `app/event/[id].tsx` (#45) | J4 says "894 lines: split it" | Fold #45 into J4; don't do it twice |
| `HostTools`, `RsvpBar`, `EventHero` component tests | J4 and J5 (StatusLine, ActionTiles, AnswerCounts) | Keep the ones that exist; don't add more |
| `DuesPanel`, `BillsTab`, `/dues` component tests and their copy | J8 (Money tab) and J10 | Test `get_my_dues` / `get_my_obligations` in the database instead |
| Visual baselines (#201) | Every redesign job | Do axe and theme contrast now (they survive); take baselines **after** J0–J13 |
| Anything pledges, wallet, assistant (Phase 8.10–8.17) | Already "do not build" | Delete (cut 1) |

## The matrix

Verdict means what happens to the path. **Keep**: survives as is. **Reshape**: same job, new shape. **Replace**: the redesign makes a new path. **Delete**: gone. **Decide**: the mockups say nothing, so the owner decides.

| # | Path today (routes) | In the redesign | Verdict | When | What deleting or changing it touches |
|---|---|---|---|---|---|
| 1 | Welcome → Register (password) → Home (`/welcome`, `/register`) | Code sign-up (J11) | Replace | J11 | `register.tsx`, `tests/components/auth/register.test.tsx`, `docs/flows/auth.md` |
| 2 | Sign in with password (`/login`) | Code first, password as an option (J11) | Reshape | J11 | `login.tsx`, `login.test.tsx` |
| 3 | Forgot / reset password | Keep for password users | Keep | — | — |
| 4 | Invite link → sign in → event → tap I'm in (`/invite/[code]` → `/(auth)/login?returnTo` → `/event/[id]`) | Answer first, "Save your answer" (J2) | Replace | J2 | `invite/[code].tsx`, e2e invite helpers |
| 5 | Three ways for the host to invite (share icon, Invite tool, Invite people section) | One Invite (J5, J6) | Replace | J5/J6 | `HostTools.tsx`, `InvitePeople.tsx` |
| 6 | Invite people goes through `propose_action` → `approve_action` → `mark_action_executed` (two or three round trips built for the assistant) | Silent | Reshape | Fold into J6 | Three RPCs, `InvitePeople.test.tsx`, `test_8_08_agent_actions.py`. A direct `invite_people` / `share_link` call would do; needs a migration |
| 7 | Access settings in Create | Moved to Manage (J5, J6) | Replace | J5/J6 | `EventForm.tsx`, `InviteSettings.tsx` |
| 8 | Ask to join → host lets in (`approve_join` / `decline_join`) | Kept, own card (J5) | Keep | — | Bug INV-E28 (requester sees "Event not found") survives the redesign, so **fixing its data side now isn't wasted** |
| 9 | Guest RSVP card plus the collection's "I'm in, $20" | Status line plus money row (J4) | Replace | J4 | `RsvpBar.tsx`, `CollectCard.tsx` |
| 10 | Stop direct invites (`mute_host`); no way to undo it (EVT-E27) | Moves into ••• (J4) | Reshape | J4 | Add "Let Hana invite me again" to the same ••• menu (cut 7) |
| 11 | **Who came** → `AttendanceCard` → `record_attendance`; `/here` → `check_in`; "No track record yet"; Came to / Hosted (`get_host_record`, `get_reliability`) | Stats hidden (decision 5), track record hidden (J5), Who came missing from the host tiles | **Delete** (decided) | J4, J5, J11 | `AttendanceCard.tsx`, `Reliability.tsx`, `PledgeNote.tsx`, `/here` in `lib/commands.ts`; tests `AttendanceCard.test.tsx`, parts of `EventPage`, `GuestList`, `account`, `EventHero` tests, `test_8_04_check_in.py`, `test_8_05_track_records.py`, `stress_pledges.py`. Tables stay (no migration needed to hide them) |
| 12 | Pledge branches: `PledgesPanel`, pledge `PayCard`s on the event, "this counts as a flake" alert, Home's excuse rows, pledge line on the hero, pledged amounts in the guest list | Not in any mockup; pledges are off in the database | **Delete** | J4, J5, J7 (each in its own files) | `app/event/[id].tsx`, `home.tsx`, `RsvpBar.tsx`, `EventHero.tsx`, `GuestList.tsx`, `lib/pledges.ts` (pledge-only helpers), `EventPage.test.tsx`. **Keep `PayCard` and `GetPaidCard`**: they're the live pay page and PayID card, just stored in `components/pledges/`. Move them to `components/dues/` |
| 13 | Edit (`/event/edit/[id]`) | Becomes Manage (J5) | Replace | J5 | — |
| 14 | Event tabs Details · Chat · Bills · Photos | Bills renamed Money (J1, J4) | Reshape | J1/J4 | — |
| 15 | Create: one long form, about 23 options | Two steps, then It's live (J6) | Replace | J6 | `EventForm.tsx`, `create.tsx` |
| 16 | "Just collecting money?" on Create | Money → Ask for money | Replace | J10 | `create.tsx` |
| 17 | Open events: Find a time, vote, lock (`set_availability`, `lock_event`) | Calendar only; timing rules wait on #308 | Keep, frozen | After #308 | Don't extend until #308 is decided |
| 18 | Slash commands: `/poll`, `/split 120`, `/split`, `/bill …`, `/remind`, `/plan`, `/here`, `/help` | Only the poll and split cards' look (J12) | **Replace** (decided) | J10, J12 | See cut 5 |
| 19 | Three money models: even split (`create_split`, `SplitCard`, `SplitWhoSheet`), itemised bill (`create_receipt`, `/receipt/[id]`), collection (`create_collection`, `/collect/[id]`) | J10: "two kinds, before and after"; structure page: "collect before booking, split a cost, add a bill" | **Reshape** (decided) | J10 | See cut 4 |
| 20 | Nine ways to start money: Bills → Scan, Upload, Type it in, Use a photo you took; `/split 120`, `/split`, `/bill`; Collect money on the event; Just collecting money on Create | One "Ask for money" button | Replace | J10 | `BillsTab.tsx`, `CollectForm.tsx`, commands |
| 21 | Nine call sites open `/pay/[id]` (Home, collection ×2, receipt, the receipt, split and collection cards, dues, Bills) | Reached from Money and the event | Keep | — | Many doors into one page is fine; no change |
| 22 | Dues shown in four places: Home Needs you, `/dues`, top of Bills, You → Your dues; totals leave collections out | One Money tab (J8) | Replace | J8 | `dues.tsx`, `DuesPanel.tsx`, `account.tsx`. **The `get_my_dues` bug is a fix for now** (cut 2) |
| 23 | Collection page, link page (`/collect/[id]`, `/c/[code]`) | Look only | Keep | — | COL-E29/30/31 (wrong link states) survive, so **fixing them now isn't wasted** |
| 24 | A guest can start a collection on someone's event; the host then can't see it (COL-E28, ROLE-D16) | Collect money sits with the host (H-screens) | **Delete** (decided) | J10 | See cut 6 |
| 25 | Standalone collection (hidden `kind 'collection'` event) | Ask for money without an event | Keep | — | — |
| 26 | Home: Needs you, Collecting, pledge excuse rows | Needs you plus one money line (J7) | Replace | J7 | Pledge rows go with cut 1 |
| 27 | Photos tab on the phone bar | Leaves the bar; route kept (J1) | Reshape | J1 | — |
| 28 | You: Your dues row, Came to / Hosted | Money tab; stats hidden | Replace | J8/J11 | With cut 3, stats are deleted, not hidden |
| 29 | Activity, Chats | Look only | Keep | — | `lib/notifications.ts` still has a `wallet_paid` kind: delete with cut 1 |
| 30 | Unknown link while signed out → Welcome | Not found (J13) | Reshape | J13 | — |

**Reachability check.** Every one of the 26 route files is reached from at least one call, and none is orphaned. After the redesign, `/dues` becomes the Money tab and `/register` merges into sign-in. No other route disappears.

## Cuts, in redesign order

The redesign is built before launch, so every cut rides on the job that already owns its files. That keeps one writer per file and avoids a cleanup PR that conflicts with four parallel lanes.

Cut 1 (pledge and wallet leftovers) and cut 2 (`get_my_dues` leaving out collections) are no longer separate PRs: they're in the job table below.

### Decided by the owner, 2026-12-22: #334

The owner took the recommendation on all four, and dropped `/plan`.

3. **Retire the attendance chain** (row 11): Who came, `/here`, track records, Came to / Hosted. **Delete it** from the app; the tables stay. It existed to price flakes for pledges; with pledges off it records data nobody sees.
4. **One money model in the UI** (rows 19, 20). The "Ask for money" sheet has **two kinds** (before: a deposit; after: a bill). "Split evenly" is a choice inside "after", not a third kind. Keep the three backends: merging the data models is real work with no user-visible gain.
5. **Slash commands** (row 18). Keep `/poll` and `/help`. Make `/split` and `/bill` open the Ask for money sheet already filled in, so the parser (`lib/billText.ts`) feeds the sheet instead of running its own path. Drop `/here` with cut 3, and drop `/remind` (it duplicates the Remind tile). Drop `/plan` too: nothing in the redesign shows it.
6. **Who can collect on an event** (row 24). **Only the host** collects *before* (a deposit); anyone Going can add a bill *after*. That removes COL-E28 and ROLE-D16 without a new screen.

### What each job removes

| Job | Removes (with its tests) | Waits on |
|---|---|---|
| J0 #314 | Nothing; adds the shared pieces | — |
| J1 #315 | Photos from the phone bar; `/dues` becomes the Money tab | — |
| J2 #316 | Sign in before answering; the second "I'm in" on the invite | — |
| J4 #318 | Pledge branches in `app/event/[id].tsx`, `RsvpBar.tsx` and `EventHero.tsx` (cut 1); Who came and `AttendanceCard` (cut 3); the collection's own "I'm in, $20"; folds in #45. Adds "Let them invite me again" in ••• (EVT-E27) | — |
| J5 #319 | Three invite entry points become one; pledged amounts and "No track record yet" in `GuestList.tsx` | J4 |
| J6 #320 | Create's access step; "Just collecting money?"; the propose / approve / mark-executed round trips in Invite people (a migration: ask first); folds in #49 | — |
| J7 #321 | Home's Collecting section and pledge excuse rows | — |
| J8 #322 | `DuesPanel` at the top of Bills; Your dues under You. Fixes `get_my_dues` leaving out collections (cut 2, a migration: ask first) | — |
| J10 #324 | Bills tab's four start buttons; `/split` and `/bill` as separate paths; guest-started collections | J4, J8 |
| J11 #325 | `register.tsx` (merged into code sign-in); Came to / Hosted (deleted, not hidden) | — |
| J12 #326 | `wallet_paid` in `lib/notifications.ts`; `/remind`, `/here` and `/plan` | J4 |
| J13 #327 | Welcome shown for unknown links | — |

After J13, check that `components/pledges/` holds nothing (move `PayCard` and `GetPaidCard` to `components/dues/` in J9 #323) and that `grep -rn "pledge" app components` finds nothing but money helpers still in use.

### Fixes worth making now

These paths keep their behaviour through the redesign (look only), so a fix isn't thrown away: INV-E28 (someone who asked to join sees "Event not found"; fix the data side, J2 and J5 restyle it) and COL-E29/30/31 (wrong states on a collection link).

## The mockups don't cover these (your call)

| Gap | Nearest signed-off pattern |
|---|---|
| Slash commands: what each does after J10 | Ask for money sheet (M5/M6) |
| On the day: `/plan` card, "I'm here" | None needed: both go (cuts 3 and 5) |
| Even split inside Ask for money | M5/M6, plus a "Split evenly" choice |
| Undo "stop direct invites" | The ••• menu in G7 |
| Withdraw a join request (INV-E29) | The Asking to join card in H5 |
| A guest-organised collection seen by the host | Avoided by cut 6 |
| Find a time voting after #308 | The calendar (rule 12) |

## After the changes (diagrams)

### Starting money: today

```mermaid
flowchart TD
  ev(["Event page"]) --> bills["Bills tab"]
  ev --> col["Collect money row"]
  chat(["Event chat"]) --> s1["/split 120"]
  chat --> s2["/split"]
  chat --> b1["/bill pizza 24, ..."]
  create(["Create tab"]) --> jc["Just collecting money?"]
  bills -->|"Scan / Upload / Use a photo"| rec[["create_receipt"]]
  bills -->|"Type it in"| rec
  s2 -->|"opens"| bills
  b1 -->|"draft"| rec
  s1 -->|"pick who"| who["SplitWhoSheet"] --> spl[["create_split"]]
  col --> cf["CollectForm"] --> cc[["create_collection"]]
  jc --> cf2["CollectForm, no event"] --> cs[["create_standalone_collection"]]
```

### Starting money: proposed (cuts 4 to 6)

```mermaid
flowchart TD
  ev(["Event: Money tab"]) --> ask["Ask for money sheet"]
  money(["Money tab"]) --> ask
  chat(["Chat: /split or /bill"]) -->|"opens, pre-filled"| ask
  ask --> kind{"Before or after?"}
  kind -->|"before: deposit, host only"| cc[["create_collection"]]
  kind -->|"before, no event"| cs[["create_standalone_collection"]]
  kind -->|"after: a bill"| how{"How?"}
  how -->|"scan or photo"| rec[["create_receipt"]]
  how -->|"type it"| rec
  how -->|"split evenly"| spl[["create_split"]]
```

### Host actions on the event: proposed

```mermaid
flowchart LR
  host(["Host on Details"]) --> inv["Invite"] --> sheet["Invite sheet: link, WhatsApp, text, past people"]
  host --> rem["Remind"] --> rpc[["remind_unanswered"]]
  host --> man["Manage"] --> m1["Details"]
  man --> m2["Who can get in"]
  man --> m3["Delete, refused with money on it"]
  host -.->|"cut 3: removed"| came["Who came"]
```

## Proof the plan is right

| Check | Today | After | How it was measured |
|---|---|---|---|
| Ways to start money | 9 | 1 button in 2 places (plus 2 chat shortcuts that open it) | Code (row 20) |
| Places your dues show | 4 | 1 (Home links to it) | Code (row 22) |
| Ways for a host to invite | 3 | 1 | Code plus structure page |
| Guest: invite → I'm in | 4 taps · 3 fields · 2 decisions | 3 · 3 · 1 | Redesign's measurement on the running app |
| Host: create → invite | 6 taps · 5 screens · ~23 options | 5 · 4 · ~9 | Same |
| Owe → settle | 3 taps per debt, money in 4 places | 3 taps, 1 place | Same |
| Routes reachable | 26 of 26 | 24 of 24 | Navigation graph |
| RPCs left without a caller after cut 3 | — | `record_attendance`, `check_in`, `get_reliability`, `get_host_record` (drop or keep server-side) | RPC map |
| Tests removed or changed | — | Listed per row in the matrix | `grep` over `tests/` and `supabase/tests/` |

### Hallway test

The structure page's "Final test" (7 tasks) already covers the core jobs. Run it on the mockups (`docs/redesign/index.html`) **now** with five people instead of waiting for the build. Add these three tasks for the paths this plan changes:

| As | Task | Pass mark |
|---|---|---|
| Guest | You paid $90 for pizza for four. Get everyone to pay you back their share. | Finds Ask for money unaided; doesn't look in Chat first |
| Host | Your friends need to put down $20 each before you book. Set it up. | Picks "before" without asking what the difference is |
| Guest | You typed `/split 60 taxi` in the chat. What happens next? | Says they'll see a sheet to check before anything is sent |

Record what each person did, what they said and your reading of it, separately. A failed task sends that screen back before it's built.

---

## Where the draft issues went

- The four decisions were filed together as **#334** and made on 2026-12-22.
- The pledge and wallet cleanup and the `get_my_dues` fix are folded into the jobs above (J4, J5, J7, J8, J9, J12), each noted on its issue.
- Re-scoping the tests is on #190 (and #195, #196, #201): test now what survives; screen tests come with each job; visual baselines after J13.
