# Collections

Collecting money before a booking (stage 1.1 and 1.1b): an organiser sets an amount per person, a minimum and maybe a maximum, and a deadline. People join, pay the organiser by PayID, and the organiser confirms each payment. The collection is funded once enough payments are confirmed, then booked. It can also be cancelled or expire, which leaves refunds to send. A collection can belong to an event or stand alone with a share link (`/c/<code>`) that works signed out.

Sources: `components/collect/CollectForm.tsx` (`submit`), `components/collect/CollectCard.tsx`, `components/collect/PayIdCard.tsx`, `app/collect/[id].tsx` (`run`, `join`, `leave`, organiser `tools`, `linkTools`, requests, `confirmRow`), `app/c/[code].tsx` (`CollectLinkScreen`: `ask`, auto-ask on `?go=1`, `report`), `lib/collections.ts` (`createCollection`, `collectAction`, `shareCollection`, `useCollection`). Database: `create_collection`, `create_standalone_collection`, `join_collection`, `approve_request`, `decline_request`, `withdraw_request`, `set_collection_link`, `report_collection`, `get_collection` (`20261022000000_collection_links.sql`), `request_to_join`, `get_collection_preview` (`20261209000000_collections_back_to_approval.sql`), `add_collect_share`, `make_collection_guest` (`20261210000000_collection_members_are_guests.sql`), `leave_collection`, `mark_booked`, `go_ahead_anyway`, `cancel_collection`, `extend_deadline`, `mark_refunded`, `check_collection_funding`, `process_collection_deadlines` and its 15-minute cron job, `dispute_payment` (`20261210071359_confirmed_payments_final.sql`), `claim_paid`, `confirm_received` (`20261207000000_payid_confirmation.sql`).

Legend: [README](README.md#how-to-read-these). Refund deadlines and cancellation terms are still being decided (#98): the diagrams show what the code does today.

## 1. Starting a collection

```mermaid
flowchart TD
  %% src: app/event/[id].tsx Collect money row (Going or host, no live collection); app/(tabs)/create.tsx Just collecting money?
  E1(["Event page: Collect money, shown to the host and Going guests while no collection is live"]) --> form
  E2(["+ tab: Just collecting money? no event"]) --> form
  form["Collect money sheet: what for, amount each, min people not counting you, max optional, deadline, note"] --> ready{"Title, $1 to $200, min 1 to 200, max not below min, deadline future and within 60 days?"}
  ready -->|"no"| dis["Start button disabled; field hints say why"]
  ready -->|"yes, Start"| which{"From an event?"}
  which -->|"yes"| cc[["create_collection"]]:::sys
  which -->|"no"| cs[["create_standalone_collection: hidden event kind collection plus a link"]]:::sys

  cc & cs -->|"not host or Going guest"| COLE1["COL-E1: 42501 Only the host or someone going can collect"]:::err
  cc & cs -->|"no PayID: needs_payid"| COLE2["COL-E2: Add your PayID first, so people can pay you"]:::err
  cc & cs -->|"title, note, amount, min, max, target or deadline out of range"| COLE3["COL-E3: Couldn't start collecting, with the rule"]:::err
  cc -->|"open or funded collection already on the event"| COLE4["COL-E4: already_collecting"]:::err
  cc & cs -->|"10 an hour per event, or per person standalone"| COLE5["COL-E5: rate_limited"]:::err
  cc -->|"ok"| post[["Collect card posted in the chat; guests get collect_started; nobody owes yet"]]:::sys
  cs -->|"ok"| link[["Link code made; no chat card"]]:::sys
  post & link --> page(("Opens /collect/id"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Joining from inside the app

```mermaid
flowchart TD
  %% src: app/collect/[id].tsx; get_collection
  O(["/collect/id"]) --> sg{"Signed in?"}
  sg -->|"no"| login(("Login, returnTo: auth.md"))
  sg -->|"yes"| gc[["get_collection"]]:::sys
  gc -->|"not organiser, not in it, not an event guest, no request"| COLE6["COL-E6: Ask the organiser for the invite link"]:::err
  gc -->|"other error"| COLE7["COL-E7: Can't open this"]:::err
  gc -->|"ok"| me{"My place"}
  me -->|"organiser"| org(("Organiser view: section 5"))
  me -->|"request waiting"| wreq["Waiting for X to let you in"]
  wreq -->|"Withdraw my request"| wd[["withdraw_request"]]:::sys
  me -->|"request declined"| decl["X said no to this one"]
  me -->|"request withdrawn"| wdn["Open the link again to ask again"]
  me -->|"can_join: event guest, open, before deadline, not standalone"| join["Tapping I'm in means you'll pay X by the deadline"]
  me -->|"not in, can't join"| full["It's full, or You're not in this one"]
  me -->|"in"| state(("My share: section 4"))

  %% src: join_collection, add_collect_share
  join -->|"I'm in, amount"| jc[["join_collection"]]:::sys
  jc -->|"no longer a guest, or standalone"| COLE6
  jc -->|"organiser"| COLE8["COL-E8: is_organiser"]:::err
  jc -->|"left after paying: refund asked or done"| COLE9["COL-E9: You've asked for your money back on this one"]:::err
  jc -->|"closed or past the deadline"| COLE10["COL-E10: not_open, isn't taking people any more"]:::err
  jc -->|"max_people reached"| COLE11["COL-E11: full, It's full"]:::err
  jc -->|"already in"| pay
  jc -->|"ok"| share[["RSVP set to yes first, unless the event is hidden or they were removed; then the collect debt is made"]]:::sys
  share --> pay(("Opens /pay/obligation: PayID card, dues.md section 2"))

  share -->|"event at its guest limit"| COLE12["COL-E12: event_full, The event is full, so no one else can join this collection; no debt is made"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. The share link `/c/<code>`, signed out or in

```mermaid
flowchart TD
  %% src: app/c/[code].tsx; get_collection_preview works signed out and never returns a PayID, names of others or an address
  L(["Opens /c/code"]) --> pv[["get_collection_preview"]]:::sys
  pv -->|"no row: mistyped, or replaced by a new link"| COLE13["COL-E13: This link doesn't work"]:::err
  pv -->|"link turned off"| COLE14["COL-E14: This link is turned off"]:::err
  pv -->|"ok"| sg{"Signed in?"}
  sg -->|"no"| so["Title, amount each, progress, deadline"]
  so -->|"I'm in, amount"| code["Emailed code form: auth.md section 4"]
  so -->|"I already have an account"| login["Login, returnTo this link with go=1"]
  code -->|"session appears"| auto
  login -->|"back with go=1"| auto[["Auto-asks once if open and me is none, withdrawn or guest"]]:::sys
  auto --> ask

  sg -->|"yes"| me{"me"}
  me -->|"organiser, member or approved"| open1(("Open the collection: /collect/id"))
  me -->|"requested"| wait["Waiting; updates live when the organiser answers"]
  wait -->|"Withdraw my request"| wd[["withdraw_request"]]:::sys
  me -->|"declined"| decl["X said no to this one"]
  me -->|"closed or past the deadline"| closed["This collection isn't taking people any more"]
  me -->|"full"| fullT["It's full"]
  me -->|"none, withdrawn, or event guest"| btn["I'm in, amount"]
  btn --> ask[["request_to_join code"]]:::sys

  %% src: request_to_join
  ask -->|"link off or gone"| COLE14
  ask -->|"organiser"| open1
  ask -->|"already has a share"| open1
  ask -->|"event guest, not standalone: joins straight away"| open1
  ask -->|"not open or past the deadline"| COLE10
  ask -->|"declined before"| COLE15["COL-E15: declined, The organiser said no to this one"]:::err
  ask -->|"30 requests an hour"| COLE16["COL-E16: rate_limited"]:::err
  ask -->|"ok: request saved, organiser told"| wait

  sg -->|"yes, not organiser"| rpt["Report this"]
  rpt -->|"confirm"| rc[["report_collection, kept once per person"]]:::sys
  rc -->|"error"| COLE17["COL-E17: Couldn't send that"]:::err
  rc -->|"ok"| thanks(("Thanks. Don't send money if you're unsure"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. A participant's share

```mermaid
flowchart TD
  %% src: app/collect/[id].tsx mine card; get_collection my_state
  S(["My share"]) --> st{"my_state"}
  st -->|"in: owes"| in1["You're in for X; Pay X"]
  in1 -->|"Pay"| pay(("PayID card: dues.md section 2"))
  pay -->|"I've paid"| says["says_paid: You've paid. X hasn't confirmed it yet"]
  says -->|"organiser: Got it"| conf["confirmed"]
  says -->|"organiser: Not received"| disp["disputed: X hasn't received your amount"]
  disp -->|"Pay again"| pay

  in1 -->|"Leave, then confirm"| lv[["leave_collection"]]:::sys
  disp -->|"Leave"| lv
  lv -->|"not paid yet"| gone(("Share deleted; owes nothing; funding rechecked"))
  says -->|"Ask for a refund, open, funded or booked"| lv2[["leave_collection"]]:::sys
  conf -->|"Ask for a refund"| lv2
  lv2 -->|"ok"| rr["refund_requested: X will refund your amount; organiser told; funding rechecked"]
  rr -->|"organiser: Refunded"| rf(("refunded"))

  COLE18["COL-E18: When and whether a booked share can be refunded is undecided, #98"]:::undecided
  lv2 -.-> COLE18

  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 5. The organiser

```mermaid
flowchart TD
  %% src: app/collect/[id].tsx organiser tools
  G(["Organiser on /collect/id"]) --> rows["People and their states"]
  rows -->|"says_paid: Got it"| cr[["confirm_received"]]:::sys
  cr --> fund[["check_collection_funding: open becomes funded when confirmed shares meet the minimum; everyone told"]]:::sys
  rows -->|"says_paid: Not received"| dp[["dispute_payment"]]:::sys
  dp -->|"already refunded"| COLE19["COL-E19: already_refunded"]:::err
  dp -->|"unconfirmed report"| unfund[["Share becomes disputed; funding rechecked without clearing confirmed payments"]]:::sys
  dp -->|"already confirmed"| final["Refused: This payment has already been confirmed; share and funding unchanged (PAY-E7)"]:::err
  rows -->|"refund_requested, or any paid share after expiry or cancel: Refunded"| mr[["mark_refunded"]]:::sys
  mr -->|"nothing to refund: open and nobody asked"| COLE20["COL-E20: not_refundable"]:::err
  mr -->|"ok"| told(("Participant told; funding rechecked"))

  G -->|"Requests: Let in"| ap[["approve_request: adds the share, makes them a guest, tells them"]]:::sys
  ap -->|"not asking any more"| COLE21["COL-E21: no_request"]:::err
  ap -->|"full or closed meanwhile"| COLE11b["COL-E11: full or not_open"]:::err
  G -->|"Requests: Decline, then confirm"| dc[["decline_request: they can't ask again with this link"]]:::sys
  dc -->|"not asking any more"| COLE21

  G -->|"funded: Mark as booked"| bk[["mark_booked: everyone told; card updates"]]:::sys
  bk -->|"not funded"| COLE22["COL-E22: not_funded"]:::err
  G -->|"open, at least one confirmed, under the minimum: Go ahead anyway"| ga[["go_ahead_anyway: funded, marked short"]]:::sys
  ga -->|"none confirmed"| COLE23["COL-E23: none_confirmed"]:::err
  G -->|"open: Extend deadline"| ex[["extend_deadline"]]:::sys
  ex -->|"earlier, or over 60 days"| COLE24["COL-E24: deadline"]:::err
  G -->|"open or funded: Cancel, then confirm"| cx[["cancel_collection: unpaid shares removed, paid ones flagged for refund, everyone told"]]:::sys
  cx -->|"booked or expired"| COLE25["COL-E25: not_cancellable"]:::err

  G -->|"Link: Share, New link, Turn off, Turn back on"| sl[["set_collection_link; a new link kills the old one; people in stay in"]]:::sys

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. Deadlines (scheduled job)

```mermaid
flowchart TD
  %% src: process_collection_deadlines, cron wya-collection-deadlines every 15 minutes
  J(["Every 15 minutes"]) --> r1{"Open, deadline within 24 h, people still owe?"}
  r1 -->|"yes"| rem[["collect_reminder at 24 h and 2 h, once each"]]:::sys
  J --> r2{"Someone says they paid and the organiser hasn't confirmed?"}
  r2 -->|"yes"| nudge[["collect_reminder to the organiser"]]:::sys
  J --> r3{"Open and the deadline has passed?"}
  r3 -->|"yes"| exp[["Status expired; unpaid shares removed; paid shares flagged for refund; everyone told"]]:::sys
  exp --> refunds(("Organiser sends refunds by hand, then taps Refunded"))
  r3 -->|"funded or booked"| keep(("Unchanged"))

  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Share link:** iPhone uses the system share sheet; the web uses `navigator.share`, else a copy prompt (`shareCollection`).
- **Deadline picker:** web `datetime-local`; iPhone spinner with Done; Android one dialog for the date, one for the time.
- **Signed-out visitors** only ever reach `/c/<code>` (the root layout lets `c` through); `/collect/<id>` sends them to Login.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| COL-H1 | Host starts a collection on an event | Card in chat; guests told; nobody owes | `phase8/test_s1_1_collections.py` ("Hannah starts collecting $60 each", "a collect card is posted in the chat", "…and nobody owes anything yet") |
| COL-H2 | Guest joins, pays, organiser confirms; minimum reached | Funded, everyone told; booked | `test_s1_1` ("Gary taps I'm in", "Hannah confirms Gary's $60", "two confirmed: funded", "Hannah marks it booked") |
| COL-H3 | Standalone collection with a link | Hidden event, link works signed out | `phase8/test_s1_1b_collection_links.py` ("Hannah starts a standalone collection", "the link works signed out") |
| COL-H4 | Stranger asks, organiser lets in | Owes only after approval; becomes a Going guest | `test_s1_1b` ("Gary taps I'm in: a request", "Hannah approves Gary", "…now he owes $60", "…as going") |
| COL-H5 | Event guest opens the link | Joins straight away | `test_s1_1b` ("event guests join straight away through the link") |
| COL-H6 | Deadline passes | Expired; unpaid removed; paid flagged; refunds | `test_s1_1` ("process_collection_deadlines runs", "…the collection expired", "Hannah refunds Gary after expiry") |
| COL-E1 | Stranger starts one | 42501 | `test_s1_1` ("a stranger can't start a collection") |
| COL-E2 | No PayID | `needs_payid` | `test_s1_1` ("a going guest without a PayID is told to add one"); `test_s1_1b` ("a standalone collection needs a PayID too") |
| COL-E3 | Amount, min, max or deadline out of range | Refused with the rule | `test_s1_1` ("a deadline in the past is refused", "under $1 each is refused", "a maximum below the minimum is refused"); `test_s1_1b` ("over $200 a person is refused") |
| COL-E4 | Second live collection on an event | `already_collecting` | `test_s1_1` ("a second live collection on the same event is refused") |
| COL-E5 | Over 10 an hour | `rate_limited` | none |
| COL-E6 | Not a guest opens or joins | "Ask the organiser for the invite link" | `test_s1_1` ("a stranger can't read it", "…or join it"); `test_s1_1b` ("Sam can't open the collection before asking") |
| COL-E7 | `get_collection` fails another way | "Can't open this" | none |
| COL-E8 | Organiser joins their own | `is_organiser` | `test_s1_1` ("the organiser can't join their own") |
| COL-E9 | Rejoin after asking for a refund | `left` | none |
| COL-E10 | Join or ask after close or deadline | `not_open` | `test_s1_1` ("joins are refused once it isn't open", "joins after the deadline are refused", "no joining a cancelled collection") |
| COL-E11 | Join past `max_people` | `full` | `test_s1_1` ("over max_people is refused (full)") |
| COL-E12 | Join on an event at its guest limit | Refused before any debt, with a message about the collection (fixed in #225) | `test_s1_1b_collection_links.py` ("letting someone into a collection on a full event is refused") |
| COL-E13 | Mistyped or replaced link | "This link doesn't work" | `test_s1_1b` ("…the old link is dead") |
| COL-E14 | Link turned off | "This link is turned off"; requests refused | `test_s1_1b` ("a link that's off shows as off", "…and refuses requests") |
| COL-E15 | Ask again after being declined | `declined` | `test_s1_1b` ("…and can't ask again with this link") |
| COL-E16 | Over 30 requests an hour | `rate_limited` | none |
| COL-E17 | Report fails | Message | `test_s1_1b` ("…signed-out visitors can't report") |
| COL-E18 | Refund after booking | Undecided (#98) | none |
| COL-E19 | Not received on a refunded share | `already_refunded` | none |
| COL-E20 | Refund with nothing to refund | `not_refundable` | `test_s1_1` ("nothing to refund while it's open and nobody asked") |
| COL-E21 | Let in or decline someone no longer asking | `no_request` | none |
| COL-E22 | Book before funded | `not_funded` | none |
| COL-E23 | Go ahead with nothing confirmed | `none_confirmed` | `test_s1_1` ("'Go ahead anyway' needs a confirmed payment") |
| COL-E24 | Extend to an earlier or too-late deadline | `deadline` | `test_s1_1` ("the deadline can't move earlier") |
| COL-E25 | Cancel a booked collection | `not_cancellable` | `test_s1_1` ("a booked collection can't be cancelled") |
| COL-H7 | Leave before paying | Share deleted | `test_s1_1` ("Gary leaves before paying: his debt is removed") |
| COL-H8 | Leave after paying | Refund requested; organiser refunds | `test_s1_1` ("Gary leaves after paying: a refund request", "Hannah marks Gary refunded") |
| COL-H9 | Organiser disputes a payment report | Unconfirmed report can be disputed; confirmed payment refuses and funding stays unchanged (#233) | `test_s1_1` ("'Not received' works on an unconfirmed collect payment", "a refused dispute keeps the collection funded and its counts unchanged") |
| COL-H10 | Removed guest let into the collection | Not added back to the event | `test_s1_1b` ("a removed guest let into the collection is not added back to the event") |
