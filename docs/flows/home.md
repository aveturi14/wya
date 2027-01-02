# Home, Activity and getting around

The Events tab (Home), what "Needs you" asks for and where each item leads, the Activity page and the bell, the phone tab bar and the desktop top bar, and what happens with odd links, deep links into pushed pages and the Back button.

Sources: `src/app/index.tsx`, `src/app/+not-found.tsx`, `src/app/_layout.tsx` (auth redirects), `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/home.tsx` (`fetchBills`, `useCountdown`, `needsYou`), `src/app/events.tsx` (All events), `src/hooks/useMyEvents.ts` (`useMyEvents`, `splitByNow`, `standing`, `when`), `src/components/home/EventRow.tsx`, `src/components/NeedsYou.tsx` (`group`, `NEEDS_YOU_ORDER`), `src/components/home/` (`NextUp`, `AlbumsRow`, `rise`), `src/hooks/useMyAlbums.ts`, `src/app/activity.tsx` (`load`, `markAllRead`, `open`, `goBack`), `src/lib/notifications.ts` (`notificationHref`, `describe`), `src/hooks/useUnread.tsx`, `src/hooks/useObligations.ts`, `src/lib/collections.ts` (`useMyCollections`, `isLive`), `src/components/nav/AppTabBar.tsx` (`AppTabBar`, `BottomBar`, `TopBar`, `WithTopBar`), `src/components/ui/TabScreen.tsx`, `src/app/event/_layout.tsx`, and the `goBack` in each pushed page. Database: `events` select policy and `is_event_guest` (`20261017000100_invite_hardening.sql`), `get_event_addresses` (`20261207000300_declined_and_phone.sql`), `get_my_open_receipts` (`20261017001000_receipts.sql`), `is_going` (`20261019000000_bills_everyone_album_anytime.sql`), `get_my_collections` (`20261022000000_collection_links.sql`), `get_my_obligations` (`20261021000000_collections.sql`), `get_my_chats` (`20261021000000_collections.sql`), `mark_notifications_read` and the notifications policies (`20261010000500_chats_and_activity.sql`).

Legend: [README](README.md#how-to-read-these). What writes each Activity item is in [system.md](system.md). Home no longer draws pledge items (a pledge debt, a guest's excuse): J7 (#321) deleted them, and the Collecting section moved to Money (J8).

## 1. Arriving: the root, the tabs and odd links

```mermaid
flowchart TD
  %% src: src/app/index.tsx always redirects to Welcome; src/app/_layout.tsx then moves signed-in people on
  R(["Opens / or the app"]) --> idx["Redirect to Welcome"]
  idx --> sess{"Signed in?"}
  sess -->|"no"| welcome(("Welcome: see auth.md"))
  sess -->|"yes: in the auth group, no returnTo"| home["HOME-H1: Events tab: Home"]

  %% src: src/app/_layout.tsx, tabs are not in the returnTo list
  T(["Opens /home, /chats, /create, /photos or /account"]) --> s2{"Signed in?"}
  s2 -->|"no"| HOMEE1["HOME-E1: Sent to Welcome; the tab isn't remembered"]:::err
  s2 -->|"yes"| tabs["That tab, with the bar"]

  %% src: src/app/+not-found.tsx; src/app/_layout.tsx leaves it in place when signed out
  U(["Opens a link that matches no page, e.g. the old wallet, signed in or out"]) --> HOMEE2["HOME-E2: Page not found"]:::err
  HOMEE2 -->|"Go home: replace with /"| idx

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 2. Loading Home

```mermaid
flowchart TD
  %% src: src/hooks/useMyEvents.ts reload and home.tsx fetchBills, run on every focus (useFocusEffect) and on pull to refresh
  H(["Events tab gets focus"]) --> spin["First time only: spinner"]
  spin --> q[["In parallel: events I host, not hidden collection events; my rsvps rows with their event; get_my_open_receipts. Also get_my_obligations, get_my_collections and get_my_albums"]]:::sys
  %% src: events select policy = host or is_event_guest, which leaves out requested
  q -->|"an rsvps row whose event RLS hides: asking to join"| HOMEE10["HOME-E10: Asked to join: one row, Waiting to be let in, with no event details; opens that event's waiting page"]:::err
  q -->|"a query fails, e.g. offline"| HOMEE4["HOME-E4: Home says it couldn't load, with Try again (fixed in #288)"]:::err
  q -->|"rows"| addr[["get_event_addresses: only addresses I may see"]]:::sys
  addr --> any{"Anything coming up?"}
  any -->|"no"| HOMEE5["HOME-E5 (K2): Hey name, nothing planned; Plans that actually happen; Plan something; then a Past events row, if any"]:::err
  HOMEE5 -->|"Plan something"| create(("New event tab: see create.md"))
  HOMEE5 -->|"Past events"| all(("All events, on Past"))
  any -->|"yes"| page["HOME-H1 (K1): Hey name, your week; Needs you; next up card; Coming up; All events row; Albums row"]
  page -->|"first load only"| m9[["M9: rows fade in and rise 6pt, 50 ms apart, capped at six; never on refresh or tab return"]]:::sys
  page -->|"pull down, phones"| q

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 3. Next up, Coming up and All events

```mermaid
flowchart TD
  %% src: src/hooks/useMyEvents.ts splitByNow (date now or later, soonest first); home.tsx nextUp; src/components/home/NextUp.tsx
  P(["Home has upcoming events"]) --> next{"Soonest upcoming event that is fixed, where I host or I'm Going?"}
  next -->|"yes"| label["Next up label with the day and a countdown: in 2 days, tomorrow, tonight after 5pm, on now; ticks each minute"]
  label --> kind{"Cover photo?"}
  kind -->|"no"| plain["HOME-H2: Plain card: the host's serif line, title, date and where I stand; no event colour or glow"]
  kind -->|"yes"| photo["HOME-H8: The same card with the square photo framed beside the words"]
  plain & photo -->|"tap"| ev(("Event page: see event.md"))
  next -->|"no: only open, Maybe, invited or declined events"| HOMEE6["HOME-E6: No card"]:::err

  %% src: home.tsx comingUp, more, elsewhere
  P --> soon["Coming up: the next two after the next up card, five on desktop"]
  soon -->|"tap, or Answer on an invite"| ev
  P -->|"more coming or past events: N more coming · N past"| door["HOME-H12: All events row"]
  door --> all["All events: Upcoming, Hosting, Invites with a count, Past"]
  L(["Past events on an empty Home, or a link to /events"]) --> si{"Signed in?"}
  si -->|"no"| login(("Login with returnTo: see auth.md"))
  si -->|"yes"| all
  %% src: events.tsx coming, byMonth, wentOrNot, EMPTY
  all -->|"Upcoming, Hosting, Invites"| rows["One card of rows: photo or date, when, where I stand"]
  all -->|"Past"| past["By month, newest first: Hosting, You went, You said maybe, You couldn't go, No answer"]
  rows & past -->|"tab with nothing"| HOMEE11["HOME-E11: One line for that tab"]:::err
  rows & past -->|"tap a row"| ev
  all -->|"Back, phones"| home(("Home"))
  %% src: when() shows Time TBD for kind open; nextUp skips open events
  rows -->|"open event"| HOMEE7["HOME-E7: Time TBD, ? TBD for the date; never the next up card"]:::err
  %% src: splitByNow: an open event is never past
  HOMEE7 -->|"earliest candidate time passes before the host locks one"| HOMEE8["HOME-E8: Stays under Upcoming, Time TBD (fixed in #308)"]:::err
  rows -->|"I declined"| HOMEE9["HOME-E9: Stays under Upcoming as Can't go; not under Invites"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 4. Needs you

```mermaid
flowchart TD
  %% src: home.tsx needsYou; src/components/NeedsYou.tsx group, order moved, owe, confirm, bill, collect, invite
  N(["Home builds Needs you"]) --> owe{"A split or collection debt where I'm the guest, owed or not received? Pledge debts are left out"}
  owe -->|"yes"| pay["Pay: You owe name amount, or Pay name amount for a collection; Not received says name hasn't received it"]
  pay -->|"Pay"| payp(("Pay page: see dues.md"))

  N --> conf0{"A split where I'm owed, marked paid by PayID and not confirmed?"}
  conf0 -->|"yes"| chk["Name says they paid amount, Check"]
  chk -->|"Check"| money(("Money tab: only I confirm it (rule 9)"))

  N --> bill{"get_my_open_receipts: a bill in claiming, not mine, I'm on the event's bills (not if I said Can't go) and haven't confirmed my current share?"}
  bill -->|"nothing ticked yet"| pick["What did you have? Pick"]
  bill -->|"ticked, share not confirmed"| conf["Confirm your share"]
  pick & conf -->|"tap"| rc(("Bill: see bills.md"))

  N --> col{"get_my_collections: what I am in it"}
  col -->|"organiser, requests waiting"| c1["N people want in, Review"]
  col -->|"organiser, someone asked for a refund"| c6["Name asked for amount back, or N people asked for money back, Answer"]
  col -->|"organiser, payments reported"| c2["N payments to confirm, Confirm"]
  col -->|"organiser, refunds due after a cancel or expiry"| c3["Refund N people, Refund"]
  col -->|"organiser, funded"| c4["Title is funded, Book"]
  col -->|"on the event, not in it, collection open"| c5["Name is collecting amount each, See"]
  c1 & c2 & c3 & c4 & c5 & c6 -->|"tap"| cp(("Collection: see collections.md"))

  N --> mov{"Upcoming event that moved since I said in or maybe (EVT-H16)?"}
  mov -->|"one"| mv1["Title moved to the new date, with the old one. Answer"]
  mv1 -->|"tap"| ev
  mov -->|"several"| mv2["Still coming? · 5. Answer"]
  mv2 -->|"tap"| lst["HOME-H13: One list, soonest first: Still in, Maybe or Can't go for each. A name opens its event"]

  N --> inv{"Upcoming event where my RSVP is invited?"}
  inv -->|"yes"| a["Are you coming? Answer"]
  a -->|"tap"| ev(("Event page: see event.md"))

  mv1 & mv2 & pay & chk & pick & conf & c1 & c2 & c3 & c4 & c5 & a --> grp[["HOME-H3: One row per kind, all of them, in one card: a kind with more than one shows the first and N more, and opens the first. Invites and bills count in the title (Are you coming? · 3). Only Pay is filled"]]:::sys
  grp -->|"nothing at all"| none["Needs you isn't drawn"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

Not in Needs you: requests to join the host's own event (the host hears through Activity, `join_requested`, and sees them under Asking to join on the guest list), and voting on an open event's times (an invited guest gets the "Are you coming?" row). Collections I'm only a member of are listed in Money, not on Home.

## 5. The Albums row, and the desktop side column

```mermaid
flowchart TD
  %% src: src/components/home/AlbumsRow.tsx, src/hooks/useMyAlbums.ts (shared with the Photos page)
  R(["Home gets focus"]) --> alb[["get_my_albums, then signed links for the thumbnails"]]:::sys
  alb -->|"no albums, or the read fails"| HOMEE22["HOME-E22: No Albums row; You, Albums is the way in"]:::err
  alb -->|"albums"| row["HOME-H9: Albums row: how many, and a stack of up to three (newest photo, or the cover before anyone adds one)"]
  row -->|"tap"| albums(("Photos page"))

  %% src: home.tsx isWide branch
  W(["Window 1024 px or wider"]) --> side["HOME-H10: Side column: Needs you with a heading, then the Albums row"]
  W --> main["Main column: greeting, the next up card, Coming up (five rows), All events"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 6. Activity

```mermaid
flowchart TD
  %% src: phones: the bell on Home; desktop: Activity in the top bar; src/app/_layout.tsx guards /activity
  A(["Bell on Home, or Activity in the desktop top bar, or a link to /activity"]) --> si{"Signed in?"}
  si -->|"no"| login(("Login with returnTo: see auth.md"))
  si -->|"yes"| ld[["Newest 60 of my notifications, then the names of their events"]]:::sys
  ld -->|"none, or the read fails"| HOMEE13["HOME-E13: Nothing yet"]:::err
  ld -->|"rows"| list["HOME-H4: Today, then Earlier; an icon per kind; unread rows have a pink dot; 12 min ago, Yesterday, weekday, date"]
  list -->|"more than 60"| HOMEE18["HOME-E18: Only the newest 60 show; the bell still counts every unread one"]:::err

  list -->|"tap a row"| read[["Mark that row read, refresh the bell"]]:::sys
  read --> nkind{"Kind of item"}
  nkind -->|"collection item"| cp(("Collection"))
  nkind -->|"payment_claimed"| dues(("Money"))
  nkind -->|"split_owed"| payp(("Pay page"))
  nkind -->|"bill to claim, ready or reopened"| rc(("Bill"))
  nkind -->|"photos_added"| photos(("Event page, Photos tab"))
  nkind -->|"anything else"| ev(("Event page"))
  ev -->|"event I can no longer see"| HOMEE15["HOME-E15: Event not found: EVT-E1 in event.md"]:::err
  list -->|"row whose event was deleted: no event id"| HOMEE14["HOME-E14: Name from the notification; not tappable"]:::err

  list -->|"Mark all read, shown while any row is unread"| mar[["mark_notifications_read, refresh the bell"]]:::sys
  mar -->|"fails, e.g. offline"| HOMEE19["HOME-E19: Dots clear on screen; the bell keeps its count"]:::err
  mar -->|"ok"| clear(("All read, bell clears"))

  list -->|"Back"| back{"History?"}
  back -->|"yes"| prev(("Previous page"))
  back -->|"no: opened from a link"| HOMEE16["HOME-E16: Replaced with Home"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 7. Badges, the tab bar and the top bar

```mermaid
flowchart TD
  %% src: src/hooks/useUnread.tsx refresh: get_my_chats unread sum, count of my notifications with read_at null
  S(["Signed in"]) --> cnt[["Count unread chat messages and unread Activity items"]]:::sys
  cnt --> live[["Live: a new notification for me, or any new chat message I can see"]]:::sys
  live -->|"insert"| cnt
  cnt --> badge["Badge on Chats and on the bell, or on Activity in the top bar; 9+ past nine"]
  %% src: useUnread subscribes to INSERT only; refresh is called by Activity, Chats and the event page
  badge -->|"read on another device, or a row changed but not added"| HOMEE17["HOME-E17: Count stays until a new item arrives or I open Activity, Chats or a chat"]:::err

  %% src: src/components/nav/AppTabBar.tsx
  S --> wide{"Window 1024 px or wider?"}
  wide -->|"no"| bottom["HOME-H5: Floating bottom bar: Events · Chats · + · Money · You; no bar on Photos, which has Back"]
  homePhotos(["Albums row on Home"]) -->|"tap"| albums(("Photos"))
  bottom -->|"tap another tab"| tab(("That tab; haptic on iPhone"))
  bottom -->|"tap the tab I'm on"| stay["Nothing happens"]
  bottom -->|"+"| create(("New event tab"))
  %% src: barHiddenAfter in src/hooks/useTabBarSpace.ts
  bottom -->|"scroll down a tab page"| away["HOME-H11: Bar slides off the bottom; VoiceOver keeps it"]
  away -->|"scroll up, reach the top or change page"| bottom
  wide -->|"yes"| top["HOME-H6: Top bar: logo, Events · Chats · Money · Photos · Activity, New event, my avatar"]
  top -->|"logo or Events"| home(("Home"))
  top -->|"Activity: not a tab, pushed on top"| act(("Activity"))
  top -->|"avatar"| acc(("You tab"))
  top -->|"New event"| create

  %% src: WithTopBar wraps src/app/event/_layout.tsx, activity, dues, pay, collect, receipt
  P(["Event page, Activity, Money, a pay page, a collection or a bill on desktop"]) --> wtb["Same top bar over the page; Events lit on event pages, Activity on Activity, nothing lit elsewhere"]
  P -->|"phones"| nobar["No bar: a Back button instead"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 8. Deep links and Back

```mermaid
flowchart TD
  %% src: src/app/_layout.tsx: pay, collect, event, receipt, dues and activity keep returnTo
  L(["Link to /event, /pay, /collect, /receipt, /dues or /activity"]) --> si{"Signed in?"}
  si -->|"no"| login(("Login with returnTo, back to the link after: see auth.md"))
  si -->|"yes"| pg["HOME-H7: The page, with no history behind it"]
  pg -->|"Back"| hist{"History?"}
  hist -->|"yes"| prev(("Previous page"))
  %% src: each page's goBack
  hist -->|"no"| HOMEE21["HOME-E21: Replaced with a sensible parent"]:::err
  HOMEE21 -->|"event, pay page, Activity"| home(("Home"))
  HOMEE21 -->|"collection I can open the event of"| ev(("Its event"))
  HOMEE21 -->|"collection otherwise"| home
  HOMEE21 -->|"bill"| bills(("Its event's Money tab, or Home if the bill didn't load"))
  pg -->|"legacy /dues link"| money(("Money tab"))
  HOMEE21 -->|"edit event"| evp(("The event"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## Who sees what on Home

| Role | Home shows |
|---|---|
| Signed out | Never reaches Home: Welcome (HOME-E1) |
| Host | Event in Coming up and All events (Upcoming, Hosting) as Hosting; can be next up; organiser tasks for its collections in Needs you |
| Going (`yes`) | In Coming up and Upcoming as You're in; past events say You went; can be next up |
| Maybe | In Coming up and Upcoming as Maybe; never next up |
| Invited, not answered | In Coming up, Upcoming and Invites with an Answer button; Are you coming? in Needs you |
| Declined (`no`) | Under Upcoming as Can't go (HOME-E9); open collections on the event still show "Name is collecting" (`get_my_collections` uses `is_event_guest`, which includes declined) |
| Asking to join (`requested`) | An "Asked to join" row with no event details (HOME-E10); not in All events |
| Collection organiser / member / requester | Organiser tasks in Needs you; the collections themselves are in Money |
| Debtor | Pay rows in Needs you |
| Paid by someone | "Name says they paid" rows in Needs you, Check opens Money |
| Code-only guest (no password) | Same as any signed-in person; nothing on Home differs |

## Platform differences

- **Layout:** phones have one column with the bell top right, Needs you first, then the next up card, Coming up and All events on cards and the Albums row last; at 1024 px and wider there's no bell (Activity sits in the top bar), Coming up shows five rows, and Needs you and the Albums row move to a side column (`isWide`).
- **Bars:** All events has no bottom bar, only a round back button; phones float a bottom bar over the tab pages (`TabScreen` pads the end with `useTabBarSpace()`); desktop floats a top bar, and pages outside the tabs keep it through `WithTopBar`.
- **Pull to refresh:** a phone gesture. React Native Web's `RefreshControl` has no gesture, so the web refreshes Home, All events and Activity on focus only.
- **Haptics:** changing tabs ticks on iPhone (`haptics.select`), nothing on the web.
- **Status bar:** on iPhone `TabScreen` adds a strip under the notch or Dynamic Island (`useTopInset`); browsers get extra top padding instead.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| HOME-H1 | Signed-in person opens the app or `/` | Welcome redirect, then Home | none |
| HOME-H2 | Next up card, no cover photo | Soonest fixed event I host or am Going to, with its countdown; a plain card | `Home.test.tsx` ("the soonest fixed event I host is the card…", "the card has the countdown above it…", "one card per page…") |
| HOME-H3 | Needs you lists new dates, debts, payments to check, bills, collections and invites, most urgent first, one row per kind (never Who came: decision 15) | A row opens its page; a grouped row opens the first | `Home.test.tsx` ("Needs you comes before the next-up card…", "debts share one row…", the Needs you describe block); `NeedsYou.test.tsx` (order, grouping); `test_8_18_receipts.py`; `test_s1_1_collections.py` (the RPCs only) |
| HOME-H4 | Activity lists my items, newest first | Today and Earlier; only my rows | `rls_check.py` ("nobody can read someone else's notifications") |
| HOME-H5 | Phone tab bar | Each tab opens; + opens New event | `navigation.spec.ts`, `AppTabBar.test.tsx` |
| HOME-H6 | Desktop top bar | Activity pushed on top; New event and avatar go to their tabs | `navigation.spec.ts`, `AppTabBar.test.tsx` |
| HOME-H7 | Deep link into a pushed page while signed in | The page opens | none |
| HOME-H12 | All events, from Home's row or a link | Four tabs; past events by month with what you did; Back returns | `AllEvents.test.tsx`, `Home.test.tsx` (Coming up and All events describe block); `navigation.spec.ts`; `rootRedirect.test.tsx` (signed out) |
| HOME-H13 | Events moved since I said in or maybe | First in Needs you. One opens its event; several open one list to answer them in. Its line in Coming up says New date. Activity has Answer on the note with the current date. All gone once answered | `Home.test.tsx` ("a new date to answer"), `Activity.test.tsx` ("Answer on a new date"), `tests/e2e/date-change.spec.ts` |
| HOME-E1 | Signed out opens a tab | Welcome, the tab isn't remembered | `rootRedirect.test.tsx`; `tests/e2e/signed-out.spec.ts` ("a tab link still sends you to Welcome…") |
| HOME-E2 | Opens an unknown link, signed in or out | Page not found, Go home | `notFound.test.tsx`, `rootRedirect.test.tsx`; `tests/e2e/signed-out.spec.ts` (signed out) |
| HOME-E3 | (retired) Signed out opens an unknown link | Sent to Welcome until J13 (#327); now HOME-E2 | — |
| HOME-E4 | Home's reads fail | A message with Try again, not "Nothing planned yet" (fixed in #288) | `Home.test.tsx` ("failed reads say so with Try again, not \"Nothing planned yet\" (HOME-E4)", "Try again reloads and shows the events (HOME-E4)") |
| HOME-E5 | Nothing coming up | nothing planned, Plans that actually happen, Plan something; a Past events row if there are any | `Home.test.tsx` ("empty Home: … (K2, HOME-E5)", "nothing coming up but past events …") |
| HOME-E6 | No fixed event I host or am Going to | No card | `Home.test.tsx` ("no fixed event I host or go to: no card (HOME-E6)") |
| HOME-E7 | Open event in the list | Time TBD, never next up | `Home.test.tsx` ("an open event is never next up and shows Time TBD (HOME-E7)") |
| HOME-E8 | Open event whose earliest candidate time has passed | Stays under Upcoming, Time TBD, until the host locks a time (fixed in #308) | `AllEvents.test.tsx` ("… stays under Upcoming, still Time TBD (HOME-E8)") |
| HOME-E9 | Declined event | Stays under Upcoming as Can't go, not under Invites | `AllEvents.test.tsx` ("Upcoming has every coming event, the declined one too (HOME-E9)") |
| HOME-E10 | Asking to join | An "Asked to join" row ("Waiting to be let in"), no name or date; several share one row | `Home.test.tsx` ("asked to join (HOME-E10)"); `test_8_01_invite_hardening.py` ("a requested person can't read the event") |
| HOME-E11 | A tab of All events with nothing in it | Its own line | `AllEvents.test.tsx` ("%s with nothing in it has its own line (HOME-E11)") |
| HOME-E12 | (retired) More than 3 Needs you rows | #402: one row per kind, so none are hidden; now HOME-H3 | — |
| HOME-E13 | Activity empty or its read fails | Nothing yet | none |
| HOME-E14 | Item about a deleted event | Icon, not tappable | `rls_check.py` ("guests are notified when an event is cancelled": the row's event id is null) |
| HOME-E15 | Tap an item about an event I can no longer see | Event not found | `rls_check.py` ("removed guest loses access to the event", the read only) |
| HOME-E16 | Back on Activity with no history | Home | none |
| HOME-E17 | Read on another device | Bell count stays until the next refresh | none |
| HOME-E18 | More than 60 items | Newest 60 show | none |
| HOME-E19 | Mark all read fails | Dots clear, bell keeps its count | `rls_check.py` ("mark_notifications_read clears the unread count", the success case only) |
| HOME-E20 | (retired) Latest row about a cancelled event (desktop) | Latest was removed from Home in J7 (#321); Activity covers it (HOME-E14) | — |
| HOME-E21 | Back on a pushed page with no history | Each page's parent | none |
| HOME-H8 | Next up event with a cover photo | The same card with the photo framed beside the words | `Home.test.tsx` ("a photo event is the same card with the photo beside the words") |
| HOME-H9 | Albums row | The count and up to three pictures; opens the Albums page | `Home.test.tsx` (Albums row describe block) |
| HOME-H10 | Desktop side column | Needs you, Albums row | none (screenshots: `docs/redesign/previews/402-desktop.jpg`) |
| HOME-H11 | Scroll a tab page on a phone | Down hides the bottom bar; up, the top or a tab change brings it back; it stays put under VoiceOver | `AppTabBar.test.tsx` (the rule and the page reporting; VoiceOver and the slide itself: none) |
| HOME-E22 | No albums, or the albums read fails | No Albums row | `Home.test.tsx` ("no row at all without albums", "a failed albums read just leaves the row out"); `navigation.spec.ts` |
