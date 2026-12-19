# Home, Activity and getting around

The Events tab (Home), what "Needs you" asks for and where each item leads, the Activity page and the bell, the phone tab bar and the desktop top bar, and what happens with odd links, deep links into pushed pages and the Back button.

Sources: `app/index.tsx`, `app/+not-found.tsx`, `app/_layout.tsx` (auth redirects), `app/(tabs)/_layout.tsx`, `app/(tabs)/home.tsx` (`fetchEvents`, `useCountdown`, `standing`, `when`, `needsYou`, `CollectingRow`, `EventRow`, `LatestActivity`), `components/NeedsYou.tsx` (`group`, `NEEDS_YOU_ORDER`, `NEEDS_YOU_MAX`), `app/activity.tsx` (`load`, `markAllRead`, `open`, `goBack`), `lib/notifications.ts` (`notificationHref`, `describe`), `hooks/useUnread.tsx`, `hooks/useObligations.ts`, `lib/collections.ts` (`useMyCollections`, `isLive`), `components/nav/AppTabBar.tsx` (`AppTabBar`, `BottomBar`, `TopBar`, `WithTopBar`), `components/ui/TabScreen.tsx`, `app/event/_layout.tsx`, and the `goBack` in each pushed page. Database: `events` select policy and `is_event_guest` (`20261017000100_invite_hardening.sql`), `get_event_addresses` (`20261207000300_declined_and_phone.sql`), `get_my_open_receipts` (`20261017001000_receipts.sql`), `is_going` (`20261019000000_bills_everyone_album_anytime.sql`), `get_my_collections` (`20261022000000_collection_links.sql`), `get_my_obligations` (`20261021000000_collections.sql`), `get_my_chats` (`20261021000000_collections.sql`), `mark_notifications_read` and the notifications policies (`20261010000500_chats_and_activity.sql`).

Legend: [README](README.md#how-to-read-these). What writes each Activity item is in [system.md](system.md). Pledge items (a pledge debt, a guest's excuse) can still be drawn by Home, but pledges are switched off and left out here (`AGENTS.md`).

## 1. Arriving: the root, the tabs and odd links

```mermaid
flowchart TD
  %% src: app/index.tsx always redirects to Welcome; app/_layout.tsx then moves signed-in people on
  R(["Opens / or the app"]) --> idx["Redirect to Welcome"]
  idx --> sess{"Signed in?"}
  sess -->|"no"| welcome(("Welcome: see auth.md"))
  sess -->|"yes: in the auth group, no returnTo"| home["HOME-H1: Events tab: Home"]

  %% src: app/_layout.tsx, tabs are not in the returnTo list
  T(["Opens /home, /chats, /create, /photos or /account"]) --> s2{"Signed in?"}
  s2 -->|"no"| HOMEE1["HOME-E1: Sent to Welcome; the tab isn't remembered"]:::err
  s2 -->|"yes"| tabs["That tab, with the bar"]

  %% src: app/+not-found.tsx; app/_layout.tsx redirects anything outside auth, invite, c and reset when signed out
  U(["Opens a link that matches no page, e.g. the old wallet"]) --> s3{"Signed in?"}
  s3 -->|"no"| HOMEE3["HOME-E3: Sent to Welcome; Page not found never shows"]:::err
  s3 -->|"yes"| HOMEE2["HOME-E2: Page not found"]:::err
  HOMEE2 -->|"Go home: replace with /"| idx

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 2. Loading Home

```mermaid
flowchart TD
  %% src: home.tsx fetchEvents, run on every focus (useFocusEffect) and on pull to refresh
  H(["Events tab gets focus"]) --> spin["First time only: spinner"]
  spin --> q[["In parallel: events I host, not hidden collection events; my rsvps rows with their event; get_my_open_receipts. Also get_my_obligations and get_my_collections"]]:::sys
  %% src: events select policy = host or is_event_guest, which leaves out requested
  q -->|"an rsvps row whose event RLS hides: asking to join"| HOMEE10["HOME-E10: That event isn't on Home at all; the Asked to join label never shows"]:::err
  q -->|"a query fails, e.g. offline"| HOMEE4["HOME-E4: Home says it couldn't load, with Try again (fixed in #288)"]:::err
  q -->|"rows"| addr[["get_event_addresses: only addresses I may see"]]:::sys
  addr --> mark[["Hosted events from start to 7 days after: read Going rows; unmarked if none has attendance marked"]]:::sys
  mark --> any{"Any events or live collections?"}
  any -->|"no"| HOMEE5["HOME-E5: Hey name, Nothing planned yet; sample poster; Plan something"]:::err
  HOMEE5 -->|"Plan something"| create(("New event tab: see create.md"))
  any -->|"yes"| page["Hey name, Your week; next up poster; Needs you; Collecting; filter chips; list"]
  page -->|"pull down, phones"| q

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 3. Next up, the filters and the list

```mermaid
flowchart TD
  %% src: home.tsx upcomingAll (date now or later, soonest first), nextUp, lists, emptyText
  P(["Home has events"]) --> next{"Soonest upcoming event that is fixed, where I host or I'm Going?"}
  next -->|"yes"| poster["HOME-H2: Next up poster: countdown In 2 days, Tomorrow, Tonight after 5pm, On now; ticks each minute"]
  poster -->|"I host it"| going[["Count Going rows: N going sticker"]]:::sys
  poster -->|"tap"| ev(("Event page: see event.md"))
  next -->|"no: only open, Maybe, invited or declined events"| HOMEE6["HOME-E6: No poster"]:::err

  P --> chips{"Filter chip"}
  chips -->|"All, default"| all["Upcoming, minus the poster's event"]
  chips -->|"Hosting"| hosting["Upcoming I host"]
  chips -->|"Invited"| invited["Upcoming I don't host, any RSVP"]
  chips -->|"Past"| past["Before now, newest first"]
  all & hosting & invited & past --> rows{"Anything in it?"}
  rows -->|"no, All with a poster"| nothing["Nothing more below"]
  rows -->|"no"| HOMEE11["HOME-E11: One line per filter, e.g. Nothing hosted coming up, or No invites coming up"]:::err
  rows -->|"yes"| row["Row: thumbnail, date, where I stand: Hosting, You're in, Maybe, Can't go, Invited"]
  row -->|"Invited: RSVP button, or tap"| ev
  row -->|"tap"| ev

  %% src: when() shows Time TBD for kind open; nextUp skips open events
  row -->|"open event"| HOMEE7["HOME-E7: Time TBD instead of a date; never the next up poster"]:::err
  %% src: upcomingAll and past compare events.date, which on an open event is its earliest candidate
  HOMEE7 -->|"earliest candidate time passes before the host locks one"| HOMEE8["HOME-E8: Moves to Past while still Time TBD"]:::err
  row -->|"I declined"| HOMEE9["HOME-E9: Stays under All and Invited as Can't go"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 4. Needs you

```mermaid
flowchart TD
  %% src: home.tsx needsYou; components/NeedsYou.tsx order owe, bill, collect, excuse, attendance, invite
  N(["Home builds Needs you"]) --> owe{"A debt where I'm the guest, owed or not received?"}
  owe -->|"split or collection share"| pay["Pay: You owe name amount, or Pay name amount for the collection; Not received shows name hasn't received it"]
  pay -->|"Pay"| payp(("Pay page: see dues.md"))

  N --> bill{"get_my_open_receipts: a bill in claiming, not mine, I'm on the event and haven't confirmed my current share?"}
  bill -->|"nothing ticked yet"| pick["What did you have? Pick"]
  bill -->|"ticked, share not confirmed"| conf["Confirm your share"]
  pick & conf -->|"tap"| rc(("Bill: see bills.md"))

  N --> col{"get_my_collections: what I am in it"}
  col -->|"organiser, requests waiting"| c1["N people want in, Review"]
  col -->|"organiser, payments reported"| c2["N payments to confirm, Confirm"]
  col -->|"organiser, refunds due"| c3["Refund N people, Refund"]
  col -->|"organiser, funded"| c4["Title is funded, Book"]
  col -->|"on the event, not in it, collection open"| c5["Name is collecting amount each, See"]
  c1 & c2 & c3 & c4 & c5 -->|"tap"| cp(("Collection: see collections.md"))

  N --> att{"I host an event that started in the last 7 days, with Going guests and nobody marked?"}
  att -->|"yes"| m["Mark who came"]
  N --> inv{"Upcoming event where my RSVP is invited?"}
  inv -->|"yes"| a["Are you coming? Answer"]
  m & a -->|"tap"| ev(("Event page: see event.md"))

  pay & pick & conf & c1 & c2 & c3 & c4 & c5 & m & a --> grp[["HOME-H3: Same kind twice or more: one row, Are you coming? · 3, first one and 2 more; debts and collections stay one per row. Then only the first 3 rows"]]:::sys
  grp -->|"more than 3 rows"| HOMEE12["HOME-E12: The rest wait until these are done"]:::err
  grp -->|"nothing at all"| none["Needs you isn't drawn"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

Not in Needs you: requests to join the host's own event (the host hears through Activity, `join_requested`, and sees them under Asking to join on the guest list), and voting on an open event's times (an invited guest gets the "Are you coming?" row).

## 5. Collecting, and the desktop side column

```mermaid
flowchart TD
  %% src: home.tsx collectingList: organiser, member or requested, status open or funded
  C(["Collections I run, am in or asked to join, still open or funded"]) --> crow["Collecting row: amount each, then my state"]
  crow -->|"organiser"| s1["N in · N paid, funded"]
  crow -->|"asked through the link"| s2["Waiting for name to let you in"]
  crow -->|"member"| s3["Not paid yet, Paid · name to confirm, or name got your share"]
  s1 & s2 & s3 -->|"tap"| cp(("Collection: see collections.md"))

  %% src: home.tsx isWide branch; LatestActivity reads the newest 4 notifications on focus
  W(["Window 1024 px or wider"]) --> side["Side column: Needs you with a heading, Collecting, Latest"]
  side --> latest["Latest: 4 newest Activity items"]
  latest -->|"tap a row with an event"| ev(("Event page"))
  latest -->|"row whose event was cancelled"| HOMEE20["HOME-E20: Not tappable"]:::err
  W --> grid["Upcoming as small posters in a grid; next up poster scales with the window"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 6. Activity

```mermaid
flowchart TD
  %% src: phones: the bell on Home; desktop: Activity in the top bar; app/_layout.tsx guards /activity
  A(["Bell on Home, or Activity in the desktop top bar, or a link to /activity"]) --> si{"Signed in?"}
  si -->|"no"| login(("Login with returnTo: see auth.md"))
  si -->|"yes"| ld[["Newest 60 of my notifications, then the posters of their events"]]:::sys
  ld -->|"none, or the read fails"| HOMEE13["HOME-E13: Nothing yet"]:::err
  ld -->|"rows"| list["HOME-H4: Today, then Earlier; unread rows have a dot; 12 min ago, Yesterday, weekday, date"]
  list -->|"more than 60"| HOMEE18["HOME-E18: Only the newest 60 show; the bell still counts every unread one"]:::err

  list -->|"tap a row"| read[["Mark that row read, refresh the bell"]]:::sys
  read --> nkind{"Kind of item"}
  nkind -->|"collection item"| cp(("Collection"))
  nkind -->|"payment_claimed"| dues(("Your dues"))
  nkind -->|"split_owed"| payp(("Pay page"))
  nkind -->|"bill to claim, ready or reopened"| rc(("Bill"))
  nkind -->|"photos_added"| photos(("Event page, Photos tab"))
  nkind -->|"anything else"| ev(("Event page"))
  ev -->|"event I can no longer see"| HOMEE15["HOME-E15: Event not found: EVT-E1 in event.md"]:::err
  list -->|"row whose event was deleted: no event id"| HOMEE14["HOME-E14: Icon instead of a poster; not tappable"]:::err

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
  %% src: hooks/useUnread.tsx refresh: get_my_chats unread sum, count of my notifications with read_at null
  S(["Signed in"]) --> cnt[["Count unread chat messages and unread Activity items"]]:::sys
  cnt --> live[["Live: a new notification for me, or any new chat message I can see"]]:::sys
  live -->|"insert"| cnt
  cnt --> badge["Badge on Chats and on the bell, or on Activity in the top bar; 9+ past nine"]
  %% src: useUnread subscribes to INSERT only; refresh is called by Activity, Chats and the event page
  badge -->|"read on another device, or a row changed but not added"| HOMEE17["HOME-E17: Count stays until a new item arrives or I open Activity, Chats or a chat"]:::err

  %% src: components/nav/AppTabBar.tsx
  S --> wide{"Window 1024 px or wider?"}
  wide -->|"no"| bottom["HOME-H5: Floating bottom bar: Events · Chats · + · Money · You"]
  homePhotos(["Recent photos on Home"]) -->|"See all"| albums(("Photos"))
  bottom -->|"tap another tab"| tab(("That tab; haptic on iPhone"))
  bottom -->|"tap the tab I'm on"| stay["Nothing happens"]
  bottom -->|"+"| create(("New event tab"))
  wide -->|"yes"| top["HOME-H6: Top bar: logo, Events · Chats · Money · Photos · Activity, New event, my avatar"]
  top -->|"logo or Events"| home(("Home"))
  top -->|"Activity: not a tab, pushed on top"| act(("Activity"))
  top -->|"avatar"| acc(("You tab"))
  top -->|"New event"| create

  %% src: WithTopBar wraps app/event/_layout.tsx, activity, dues, pay, collect, receipt
  P(["Event page, Activity, Your dues, a pay page, a collection or a bill on desktop"]) --> wtb["Same top bar over the page; Events lit on event pages, Activity on Activity, nothing lit elsewhere"]
  P -->|"phones"| nobar["No bar: a Back button instead"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 8. Deep links and Back

```mermaid
flowchart TD
  %% src: app/_layout.tsx: pay, collect, event, receipt, dues and activity keep returnTo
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
  HOMEE21 -->|"bill"| bills(("Its event's Bills tab, or Home if the bill didn't load"))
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
| Host | Event under All and Hosting as Hosting; can be next up with an N going sticker; Mark who came for 7 days after the start; organiser rows for its collections |
| Going (`yes`) | Under All and Invited as You're in; can be next up |
| Maybe | Under All and Invited as Maybe; never next up |
| Invited, not answered | Under All and Invited with an RSVP button; Are you coming? in Needs you |
| Declined (`no`) | Under All and Invited as Can't go (HOME-E9); open collections on the event still show "Name is collecting" (`get_my_collections` uses `is_event_guest`, which includes declined) |
| Asking to join (`requested`) | Not on Home (HOME-E10) |
| Collection organiser / member / requester | Collecting row; organiser tasks in Needs you |
| Debtor | Pay rows in Needs you |
| Code-only guest (no password) | Same as any signed-in person; nothing on Home differs |

## Platform differences

- **Layout:** phones have one column with the bell top right and Needs you under the poster; at 1024 px and wider there's no bell (Activity sits in the top bar), the poster scales with the window, upcoming events are a poster grid, and Needs you, Collecting and Latest move to a side column (`isWide`).
- **Bars:** phones float a bottom bar over the page (`TabScreen` pads the end with `useTabBarSpace()`); desktop floats a top bar, and pages outside the tabs keep it through `WithTopBar`.
- **Pull to refresh:** a phone gesture. React Native Web's `RefreshControl` has no gesture, so the web refreshes Home and Activity on focus only.
- **Haptics:** changing tabs ticks on iPhone (`haptics.select`), nothing on the web.
- **Status bar:** on iPhone `TabScreen` adds a strip under the notch or Dynamic Island (`useTopInset`); browsers get extra top padding instead.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| HOME-H1 | Signed-in person opens the app or `/` | Welcome redirect, then Home | none |
| HOME-H2 | Next up poster | Soonest fixed event I host or am Going to, with a countdown | none |
| HOME-H3 | Needs you lists debts, bills, collections, Who came and invites | Each item opens its page | `test_8_18_receipts.py` ("Jo sees the new bill under Needs you", the RPC only); `test_s1_1_collections.py` ("get_my_collections lists what Gary joined", the RPC only) |
| HOME-H4 | Activity lists my items, newest first | Today and Earlier; only my rows | `rls_check.py` ("nobody can read someone else's notifications") |
| HOME-H5 | Phone tab bar | Each tab opens; + opens New event | `navigation.spec.ts`, `AppTabBar.test.tsx` |
| HOME-H6 | Desktop top bar | Activity pushed on top; New event and avatar go to their tabs | `navigation.spec.ts`, `AppTabBar.test.tsx` |
| HOME-H7 | Deep link into a pushed page while signed in | The page opens | none |
| HOME-E1 | Signed out opens a tab | Welcome, the tab isn't remembered | none |
| HOME-E2 | Signed in opens an unknown link | Page not found, Go home | none |
| HOME-E3 | Signed out opens an unknown link | Welcome | none |
| HOME-E4 | Home's reads fail | A message with Try again, not "Nothing planned yet" (fixed in #288) | `Home.test.tsx` ("failed reads say so with Try again, not \"Nothing planned yet\" (HOME-E4)", "Try again reloads and shows the events (HOME-E4)") |
| HOME-E5 | No events and no live collections | Nothing planned yet, Plan something | none |
| HOME-E6 | No fixed event I host or am Going to | No poster | none |
| HOME-E7 | Open event in the list | Time TBD, never next up | none |
| HOME-E8 | Open event whose earliest candidate time has passed | Listed under Past, still Time TBD | none |
| HOME-E9 | Declined event | Stays under All and Invited as Can't go | none |
| HOME-E10 | Asking to join | Event not on Home | `test_8_01_invite_hardening.py` ("a requested person can't read the event") |
| HOME-E11 | A filter with nothing in it | Its own empty line | none |
| HOME-E12 | More than 3 Needs you rows after grouping | First 3 only | none |
| HOME-E13 | Activity empty or its read fails | Nothing yet | none |
| HOME-E14 | Item about a deleted event | Icon, not tappable | `rls_check.py` ("guests are notified when an event is cancelled": the row's event id is null) |
| HOME-E15 | Tap an item about an event I can no longer see | Event not found | `rls_check.py` ("removed guest loses access to the event", the read only) |
| HOME-E16 | Back on Activity with no history | Home | none |
| HOME-E17 | Read on another device | Bell count stays until the next refresh | none |
| HOME-E18 | More than 60 items | Newest 60 show | none |
| HOME-E19 | Mark all read fails | Dots clear, bell keeps its count | `rls_check.py` ("mark_notifications_read clears the unread count", the success case only) |
| HOME-E20 | Latest row about a cancelled event (desktop) | Not tappable | none |
| HOME-E21 | Back on a pushed page with no history | Each page's parent | none |
