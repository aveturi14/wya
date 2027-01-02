# Collections

Collecting money before a booking (stage 1.1 and 1.1b): an organiser sets an amount per person, a minimum and maybe a maximum, and a deadline. People join, pay the organiser by PayID, and the organiser confirms each payment. The collection is funded once enough payments are confirmed, then booked. It can also be cancelled or expire, which leaves refunds to send. A collection can belong to an event or stand alone with a share link (`/c/<code>`) that works signed out.

Sources: `src/components/money/AskSheet.tsx` (`collect`), `src/components/money/AskPeople.tsx`, `src/components/collect/CollectCard.tsx` (`CollectCard`, `CollectProgress`, `statusChip`), `src/components/collect/PayIdCard.tsx`, `src/components/collect/AnswerRefundSheet.tsx`, `src/app/collect/[id].tsx` (`run`, `join`, `leave`, organiser `tools`, `linkTools`, requests, `personActions`), `src/app/c/[code].tsx` (`CollectLinkScreen`: `ask`, auto-ask on `?go=1`, `report`), `src/components/LinkParts.tsx` (the sender's line, the photo and the laptop's columns), `src/components/EmailCodeSignIn.tsx` (the sign-in sheet), `src/lib/collections.ts` (`createCollection`, `collectAction`, `shareCollection`, `useCollection`, `useMyCollections`), `src/app/event/[id].tsx` (`fetchCollection`, Collect money row), `src/components/event/EventChat.tsx` (collect card), `src/app/(tabs)/create.tsx` (Just collecting money?), `src/app/(tabs)/home.tsx` (Needs you, Collecting), `src/lib/notifications.ts`. Database: `notify_collection`, `check_collection_funding`, `leave_collection`, `mark_booked`, `go_ahead_anyway`, `cancel_collection`, `extend_deadline`, `mark_refunded`, `process_collection_deadlines` and its 15-minute cron job, `get_collect_stats` (first version) (`20261021000000_collections.sql`), `create_collection`, `create_standalone_collection`, `join_collection`, `approve_request`, `decline_request`, `withdraw_request`, `set_collection_link`, `report_collection`, `get_collection`, `get_my_collections`, `get_collect_stats`, `can_see_collection` (`20261022000000_collection_links.sql`), `request_to_join`, `get_collection_preview` (`20261227000000_link_preview_deposit_photo.sql`), `add_collect_share`, `make_collection_guest` (`20261210000200_collection_full_event.sql`), `dispute_payment` (`20261210071359_confirmed_payments_final.sql`), `claim_paid`, `confirm_received` (`20261207000000_payid_confirmation.sql`), `is_event_guest` (`20261017000100_invite_hardening.sql`: any RSVP except `requested`).

Legend: [README](README.md#how-to-read-these). The diagrams show what the code does today. The pictures for answering a refund are in [19-refuse-a-refund.html](../redesign/pages/19-refuse-a-refund.html).

**What the code doesn't do:** there's no collection step when creating an event (the event form has none, and `create_event` makes no collection): a collection is always added later from the event page. A standalone collection's hidden event (`kind 'collection'`) can never become a real event, and nothing makes an event for an existing collection.

## 1. Starting a collection

```mermaid
flowchart TD
  %% src: src/components/money/AskSheet.tsx (before): event Money tab, chat +, Manage (host only); Money tab (your own events or none)
  E1(["Ask for money on your own event: Money tab, chat +, Manage; only the host sees Before: a deposit"]) --> form
  E2(["Money tab: Ask for money, one of your events or no event"]) --> form
  %% src: AskSheet useMyPayid, reloaded each time the sheet opens
  form["Ask for money, Before: a deposit"] -->|"opens"| pid{"PayID saved?"}
  pid -->|"no"| COLE26["COL-E26: First, add your PayID: Get paid card, then Done, carry on"]:::err
  COLE26 -->|"Done, carry on: checks again"| pid
  pid -->|"yes"| fields["For, Each, Due (shared calendar), event, Need at least (everyone going, not you); More options: At most, where you'll book"]
  fields -->|"typing"| ready{"Title, $1 to $200, min 1 to 200, max not below min, deadline future and within 60 days?"}
  ready -->|"no"| dis["Button disabled; field hints say why"]
  ready -->|"yes, Ask"| which{"From an event?"}
  which -->|"yes"| cc[["create_collection"]]:::sys
  which -->|"no"| cs[["create_standalone_collection: hidden event kind collection, dated at the deadline, plus a link"]]:::sys

  cc -->|"not the host"| COLE1["COL-E1: 42501 Only the host can collect money for this event"]:::err
  cc & cs -->|"no PayID: needs_payid"| COLE2["COL-E2: Add your PayID first, so people can pay you"]:::err
  cc & cs -->|"title, note, amount, min, max, target or deadline out of range"| COLE3["COL-E3: Couldn't start collecting, with the rule"]:::err
  cc & cs -->|"max over 200"| COLE27["COL-E27: Can't be more than 200, shown under the field; the button stays off (fixed in #287)"]:::err
  cc -->|"open or funded collection already on the event"| COLE4["COL-E4: already_collecting"]:::err
  cc & cs -->|"10 an hour per event, or per person standalone"| COLE5["COL-E5: rate_limited"]:::err
  cc -->|"ok"| post[["Collect card posted in the chat; host and guests told collect_started, except requested and declined; nobody owes yet"]]:::sys
  cs -->|"ok"| link[["Link code made; no chat card; nobody told"]]:::sys
  post & link -->|"form clears"| page(("Opens /collect/id"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Joining from inside the app

```mermaid
flowchart TD
  %% src: src/app/collect/[id].tsx; get_collection
  O(["/collect/id"]) --> sg{"Signed in?"}
  sg -->|"no"| login(("Login, returnTo: auth.md"))
  sg -->|"yes"| gc[["get_collection"]]:::sys
  gc -->|"loading"| spin["Spinner"]
  gc -->|"not organiser, not in it, not an event guest, no request"| COLE6["COL-E6: Ask the organiser for the invite link"]:::err
  gc -->|"other error"| COLE7["COL-E7: Can't open this"]:::err
  gc -->|"ok"| me{"My place"}
  me -->|"organiser"| org(("Organiser view: section 5"))
  me -->|"request waiting"| wreq["Waiting for X to let you in"]
  wreq -->|"Withdraw my request"| wd[["withdraw_request"]]:::sys
  wd -->|"no longer waiting"| COLE35["COL-E35: Nothing happens, no error"]:::err
  me -->|"request declined"| decl["X said no to this one"]
  me -->|"request withdrawn"| wdn["Open the link again to ask again"]
  me -->|"can_join: event guest, open, before deadline, not standalone, not full"| join["Tapping I'm in means you'll pay X by the deadline"]
  me -->|"not in, can't join"| full["Past the deadline: not taking people any more; full: It's full; let in before with no share: Open the link again to ask again; otherwise You're not in this one"]
  full -.->|"open but the deadline just passed"| COLE29["COL-E29: This collection isn't taking people any more, job run or not"]:::err
  me -->|"in"| state(("My share: section 4"))

  %% src: join_collection, add_collect_share, make_collection_guest
  join -->|"I'm in, amount"| jc[["join_collection"]]:::sys
  jc -->|"no longer a guest, or standalone"| COLE6
  jc -->|"organiser"| COLE8["COL-E8: is_organiser"]:::err
  jc -->|"left after paying: refund asked or done"| COLE9["COL-E9: You've asked for your money back on this one"]:::err
  jc -->|"already in"| pay
  jc -->|"closed or past the deadline"| COLE10["COL-E10: not_open, isn't taking people any more"]:::err
  jc -->|"max_people reached"| COLE11["COL-E11: full, It's full"]:::err
  jc -->|"the last spot belongs to someone waiting for a refund"| COLE42["COL-E42: full, It's full"]:::err
  jc -->|"open, room left"| share{"My RSVP on the event"}
  share -->|"already going"| debt[["Collect debt made; funding rechecked"]]:::sys
  share -->|"invited, maybe or declined, event has room"| COLH17["COL-H17: RSVP moved to going first"]
  COLH17 -->|"then"| debt
  share -->|"invited, maybe or declined, event at its guest limit"| COLE12["COL-E12: event_full, The event is full, so no one else can join this collection; no debt is made"]:::err
  debt -->|"go to pay"| pay(("Opens /pay/obligation: PayID card, dues.md section 2"))
  COLE8 & COLE9 & COLE10 & COLE11 & COLE12 -->|"shown as"| alert["Alert: Something went wrong, with the reason"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. The share link `/c/<code>`, signed out or in

```mermaid
flowchart TD
  %% src: src/app/c/[code].tsx; get_collection_preview works signed out and never returns a PayID, names of others or an address; each open is logged privately
  L(["Opens /c/code"]) --> pv[["get_collection_preview"]]:::sys
  pv -->|"the read fails: offline or server error"| COLE37["COL-E37: Couldn't load this link; Try again and Go home"]:::err
  COLE37 -->|"Try again"| pv
  pv -->|"no row: mistyped, or replaced by a new link"| COLE13["COL-E13: This link doesn't work; Go home at the foot"]:::err
  pv -->|"link turned off"| COLE14["COL-E14: This link is turned off; Go home at the foot"]:::err
  pv -->|"ok"| note["COL-H21: Organiser, title, amount each, pay by, in so far, and the safety note, in every state"]
  note -.->|"the event has a photo"| COLH20["COL-H20: The photo shows, signed out too"]
  note -->|"then"| sg{"Signed in?"}
  sg -->|"no"| so["I'm in at the foot; on a laptop it is in a card beside the photo and words, under Sign in"]
  so -->|"closed or past the deadline"| closedSO["This collection isn't taking people any more; a laptop still has Sign in"]
  so -->|"open but full"| COLE30["COL-E30: It's full, no I'm in; a phone keeps I already have an account, without go=1"]:::err
  so -->|"open with room: I'm in, amount"| code["Emailed code sheet: auth.md section 4"]
  so -->|"I already have an account"| login["Login, returnTo this link with go=1"]
  so -->|"Sign in, on a laptop"| plain["Login, returnTo this link without go=1: nothing is asked until they tap I'm in"]
  plain --> sg
  code -->|"session appears"| auto
  login -->|"back with go=1"| auto[["Auto-asks once if open, not full, and me is none, withdrawn, approved or guest"]]:::sys
  auto -->|"conditions met"| ask

  sg -->|"yes"| me{"me"}
  me -->|"organiser or member"| open1(("Open the collection: /collect/id"))
  me -->|"approved, but no share any more"| COLE31["COL-E31: Treated as not in: closed, full, or I'm in to ask again"]:::err
  me -->|"requested"| wait["Waiting; updates live when the organiser answers"]
  wait -->|"Withdraw my request"| wd[["withdraw_request"]]:::sys
  me -->|"declined"| decl["X said no to this one"]
  me -->|"closed or past the deadline"| closed["This collection isn't taking people any more"]
  me -->|"full"| fullT["It's full"]
  me -->|"none, withdrawn, or event guest"| btn["I'm in, amount"]
  btn -->|"tap"| ask[["request_to_join code"]]:::sys

  %% src: request_to_join
  ask -->|"link off or gone"| COLE14
  ask -->|"organiser"| open1
  ask -->|"already has a share"| open1
  ask -->|"event guest, not standalone: joins straight away, same rules as section 2"| open1
  ask -->|"not open or past the deadline"| COLE10
  ask -->|"demo account and real organiser, or the other way round"| COLE37["COL-E38: This isn't open to your account"]:::err
  ask -->|"declined before"| COLE15["COL-E15: declined, The organiser said no to this one"]:::err
  ask -->|"30 requests an hour"| COLE16["COL-E16: rate_limited"]:::err
  ask -->|"ok: request saved, organiser told collect_requested"| wait
  COLE10 & COLE15 & COLE16 -->|"alert, then reload"| alert2["Couldn't ask to join, with the reason"]

  sg -->|"yes, not organiser"| rpt["Report this"]
  rpt -->|"confirm"| rc[["report_collection, kept once per person"]]:::sys
  rc -->|"error, e.g. the link was replaced"| COLE17["COL-E17: Couldn't send that"]:::err
  rc -->|"ok"| thanks(("Thanks. Don't send money if you're unsure"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. A participant's share

```mermaid
flowchart TD
  %% src: src/app/collect/[id].tsx mine card; get_collection my_state
  S(["My share"]) -->|"get_collection"| st{"my_state"}
  st -->|"in: owes"| in1["You're in for X; Pay X"]
  in1 -->|"Pay"| pay(("PayID card: dues.md section 2"))
  pay -->|"I've paid"| says["says_paid: You've paid. X hasn't confirmed it yet"]
  says -->|"organiser: Got it"| conf["confirmed"]
  says -->|"organiser: Not received"| disp["disputed: X hasn't received your amount"]
  disp -->|"Pay again"| pay

  in1 -->|"Leave, then confirm, collection open"| lv[["leave_collection"]]:::sys
  disp -->|"Leave, collection open"| lv
  lv -->|"not paid yet"| gone(("Out; owes nothing; share deleted, or kept as history if ever reported; funding rechecked; RSVP stays going"))
  in1 -.->|"collection funded or booked"| COLE32["COL-E32: No Leave button, unless Not received closed a refund request and it is only funded; the share stays owed, with no reminders"]:::err
  says -->|"Ask for a refund, open, funded or booked"| lv2[["leave_collection"]]:::sys
  conf -->|"Ask for a refund"| lv2
  lv2 -->|"ok"| rr["refund_requested: You asked X for your amount back; organiser told; funding rechecked; your spot is kept until X answers"]
  rr -.->|"was funded, now short"| COLH15["COL-H15: Back to open; organiser told collect_unfunded; not after Go ahead anyway"]
  rr -->|"organiser: I've sent it back"| rf(("refunded"))
  rr -->|"organiser: No refund"| COLH23["COL-H23: X said no refund; still in and counted; told collect_refund_refused"]
  COLH23 -->|"organiser: Mark refunded later"| rf
  COLH23 -.->|"asks again: no button, and refused"| COLE39["COL-E39: refund_refused: once per payment"]:::err
  rr -->|"organiser: Not received, if never confirmed"| disp
  st -->|"collection expired or cancelled"| closedS["Unpaid share removed; a paid one shows amount refund due from X"]

  COLE18["COL-E18: The organiser decides on refunds, outside wya; the app says to ask them, #98"]
  lv2 -.->|"after booking"| COLE18

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 5. The organiser

```mermaid
flowchart TD
  %% src: src/app/collect/[id].tsx organiser tools; tools and link card only while open or funded
  G(["Organiser on /collect/id"]) -->|"sees"| rows["People and their states"]
  rows -->|"says_paid: Got it"| cr[["confirm_received: participant told collect_confirmed"]]:::sys
  cr -->|"then"| fund[["check_collection_funding: open becomes funded when confirmed shares meet the minimum; everyone told"]]:::sys
  rows -->|"says_paid: Not received, then confirm"| dp[["dispute_payment"]]:::sys
  dp -->|"already refunded"| COLE19["COL-E19: already_refunded"]:::err
  dp -->|"unconfirmed report"| unfund[["Share becomes disputed; participant told payment_disputed; funding rechecked without clearing confirmed payments"]]:::sys
  dp -->|"already confirmed"| final["Refused: This payment has already been confirmed; share and funding unchanged (PAY-E7)"]:::err
  rows -->|"Asked for a refund: Answer"| sh["COL-H24: AnswerRefundSheet: I've sent it back, No refund, and Not received if never confirmed"]
  need(["Home or Money: Answer"]) -->|"?answer=1: opens by itself when one person is waiting"| sh
  sh -->|"Not received, then confirm"| dp
  sh -->|"I've sent it back"| mr
  dp -.->|"through the API on a share due back after a cancel or expiry"| COLE33["COL-E33: Refused: refund_requested; nothing changes"]:::err
  sh -->|"No refund, then confirm"| rfr[["refuse_refund: confirms the payment if needed; participant told; funding rechecked, with no second collect_funded"]]:::sys
  rfr -->|"nobody asked, already refused, already refunded, or cancelled or expired"| COLE40["COL-E40: not_requested, already_refused, already_refunded or refund_due"]:::err
  sh -->|"already answered on another device, or offline"| COLE41["COL-E41: Already answered, Already refunded or Couldn't save that; the page reloads"]:::err
  rows -->|"said no earlier, or any paid share after expiry or cancel: Mark refunded, then confirm"| mr[["mark_refunded"]]:::sys
  mr -->|"nothing to refund: open and nobody asked"| COLE20["COL-E20: not_refundable"]:::err
  mr -->|"already refunded"| same(("No change"))
  mr -->|"ok"| told(("Participant told; funding rechecked"))

  G -->|"Requests: Let in"| ap[["approve_request: adds the share, makes them a guest unless removed, tells them"]]:::sys
  ap -->|"not asking any more"| COLE21["COL-E21: no_request"]:::err
  ap -->|"full or closed meanwhile"| COLE11b["COL-E11: full or not_open"]:::err
  ap -->|"event at its guest limit"| COLE12b["COL-E12: event_full; request stays waiting"]:::err
  G -->|"Requests: Decline, then confirm"| dc[["decline_request: they can't ask again with this link; told collect_declined"]]:::sys
  dc -->|"not asking any more"| COLE21

  G -->|"funded: Mark as booked, then confirm"| bk[["mark_booked: everyone told; card updates"]]:::sys
  bk -->|"not funded"| COLE22["COL-E22: not_funded"]:::err
  G -->|"open, at least one confirmed, under the minimum: Go ahead anyway"| ga[["go_ahead_anyway: funded, marked short"]]:::sys
  ga -->|"none confirmed"| COLE23["COL-E23: none_confirmed"]:::err
  G -->|"open: Extend deadline, pick a later time"| ex[["extend_deadline: new reminder windows"]]:::sys
  ex -->|"earlier, or over 60 days"| COLE24["COL-E24: deadline"]:::err
  G -->|"open or funded: Cancel, then confirm"| cx[["cancel_collection: unpaid shares closed, paid ones flagged for refund, everyone told"]]:::sys
  cx -->|"booked or expired"| COLE25["COL-E25: not_cancellable"]:::err

  G -->|"Link: Share, New link, Turn off, Turn back on"| sl[["set_collection_link; a new link kills the old one; people in stay in"]]:::sys
  G -.->|"booked, expired or cancelled"| none["No tools and no link card; only Answer and Mark refunded buttons on rows"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. Deadlines (scheduled job)

```mermaid
flowchart TD
  %% src: process_collection_deadlines, cron wya-collection-deadlines every 15 minutes
  J(["Every 15 minutes"]) -->|"check"| r1{"Open, deadline within 24 h, people still owe?"}
  r1 -->|"yes"| rem[["collect_reminder at 24 h and 2 h, once each"]]:::sys
  J -->|"check"| r2{"Someone says they paid over 12 h ago and the organiser hasn't confirmed, open, funded or booked?"}
  r2 -->|"yes"| nudge[["collect_reminder to the organiser, once per waiting share"]]:::sys
  J -->|"check"| r3{"Open and the deadline has passed?"}
  r3 -->|"yes"| exp[["Status expired; unpaid shares closed; paid shares flagged for refund; everyone told, with how many refunds are due"]]:::sys
  exp -->|"then"| refunds(("Organiser sends refunds by hand, then taps Mark refunded"))
  r3 -->|"funded or booked"| keep(("Unchanged"))
  X(["Organiser extends the deadline"]) -->|"extend_deadline"| COLH19["COL-H19: The 24 h and 2 h reminders can go out again"]
  rem & nudge -.->|"also queued as email; nothing sends yet"| mail[["Email outbox: collect_paid and collect_reminder"]]:::sys

  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 7. Who can see and join a collection

```mermaid
flowchart TD
  %% src: private.can_see_collection and get_collection can_join (20261022000000_collection_links.sql); private.is_event_guest; make_collection_guest (20261210000200_collection_full_event.sql); collections RLS policy
  R(["Someone opens /collect/id, or the event page looks for its collection"]) -->|"get_collection or RLS"| who{"Who are they?"}
  who -->|"signed out"| login(("Login, returnTo: auth.md"))
  who -->|"the organiser"| org(("Organiser view: section 5"))
  who -->|"the event host, for a collection a guest started before 20261223000000"| COLE28["COL-E28: The host has no RSVP row, so isn't a guest: Ask the organiser for the link; no card on the event page; Collect money shows again and fails with already_collecting"]:::err
  COLE28 -->|"asks through /c/code"| COLH18["COL-H18: A request; once let in, the host gets a share; the RSVP step skips the host"]
  who -->|"guest of an event collection"| g{"RSVP"}
  g -->|"going"| j1["Sees it; I'm in; RSVP stays going"]
  g -->|"invited, maybe or declined"| j2["Sees it; I'm in moves the RSVP to going: COL-H17"]
  who -->|"asked to join the event, or removed from it"| COLE6b["COL-E6: Ask the organiser for the link"]:::err
  who -->|"anyone else, event collection"| hasE{"Has a share or a collection request?"}
  hasE -->|"yes"| viewE["Sees the page; Open the event only once they're a guest"]
  hasE -->|"no"| COLE6b
  who -->|"anyone else, standalone collection"| hasS{"Has a share or a collection request?"}
  hasS -->|"yes"| viewS["Sees the page; never the hidden event; joins only through the link"]
  hasS -->|"no"| COLE6b
  who -->|"a person reading the stats"| COLE34["COL-E34: get_collect_stats is service role only"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
```

## 8. Collection states

```mermaid
flowchart LR
  %% src: check_collection_funding, go_ahead_anyway, mark_booked, cancel_collection, process_collection_deadlines, extend_deadline (20261021000000_collections.sql)
  open["open"] -->|"confirmed shares meet the minimum and target: everyone told"| funded["funded"]
  open -->|"Go ahead anyway, one or more confirmed"| short["funded, short"]
  funded -->|"Not received or a refund request drops it below: organiser told"| open
  funded -->|"Mark as booked"| booked["booked"]
  short -->|"Mark as booked"| booked
  open -->|"Cancel"| cancelled["cancelled"]
  funded -->|"Cancel"| cancelled
  short -->|"Cancel"| cancelled
  open -->|"deadline passes"| late["past the deadline, job not run yet: up to 15 minutes"]
  late -->|"job runs"| expired["expired"]
  late -->|"organiser extends"| open
  late -.->|"meanwhile"| COLE29["COL-E29: Joins and requests refused; the page says it isn't taking people"]:::err
  rule[["Expired and cancelled: unpaid shares removed, paid ones flagged for refund. Funded and booked never expire. Booked can't be cancelled"]]:::sys
  expired -.->|"rule"| rule
  cancelled -.->|"rule"| rule

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 9. Where a collection shows up

```mermaid
flowchart TD
  %% src: src/app/event/[id].tsx fetchCollection (latest by created_at, read through RLS); src/components/receipts/BillsTab.tsx; src/components/event/EventChat.tsx; src/components/collect/CollectCard.tsx; src/app/(tabs)/home.tsx; src/lib/notifications.ts; src/lib/collections.ts useCollection
  ev(["Event page"]) -->|"fetchCollection"| latest{"The event's latest collection"}
  latest -->|"none"| rowC["COL-H12: nothing on Details; the host asks from the Money tab or Manage, one live deposit at a time"]
  mt(["Event Money tab"]) -->|"every collection on the event"| card
  card -->|"Money tab, organiser"| ppl["Each person: paid, says they paid (Check, opens the page) or not yet (Remind)"]
  latest -->|"any status but cancelled"| card["Collect card: status, progress, what you stand"]
  chat(["Chat: the collect card posted at the start"]) -->|"shows"| card
  card -->|"get_collection fails"| COLE36["COL-E36: Collecting money, with the reason"]:::err
  card -->|"loaded"| act{"COL-H13: one next step"}
  act -->|"organiser, requests waiting"| a1["N people want in: opens the page"]
  act -->|"organiser, someone asked for a refund"| a8["Name asked for amount back: opens the answer"]
  act -->|"organiser, payments to confirm"| a2["Confirm N payments"]
  act -->|"organiser, refunds due after a cancel or expiry"| a3["Refund N people"]
  act -->|"organiser, funded"| a4["Mark as booked: opens the page"]
  act -->|"can join"| a5["Pay amount: join_collection, then the pay page; error alert Couldn't join"]
  act -->|"in or disputed"| a6["Pay X"]
  act -->|"otherwise"| a7["Progress only; tap for the page"]
  home(["Home"]) -->|"get_my_collections"| COLH14["COL-H14: Needs you: Review requests, Answer a refund request, Confirm, Refund, Book, or See one you could join; Collecting list: live ones you organise, are in or asked to join, standalone too"]
  act2(["Activity item about a collection"]) -->|"tap"| page(("/collect/id"))
  rt[["COL-H16: Realtime: the page and card reload on changes to the collection, its shares or requests; the link page reloads while waiting; the event page refetches when a collection starts or closes"]]:::sys
  rt -.->|"keeps fresh"| card

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Share link:** iPhone uses the system share sheet; the web uses `navigator.share`, else a copy prompt (`shareCollection`).
- **Deadline picker (start and extend):** web `datetime-local`; iPhone spinner with Done; Android one dialog for the date, one for the time.
- **Signed-out visitors** only ever reach `/c/<code>` (the root layout lets `c` through); `/collect/<id>` sends them to Login.
- **Desktop:** `/collect/<id>` keeps the top bar (`WithTopBar`); `/c/<code>` is a plain page with the logo on every platform.
- **Alerts and haptics:** browser dialogs on the web, native alerts on iPhone; haptics on iPhone only.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| COL-H1 | Host starts a collection on an event | Card in chat; guests told; nobody owes | `phase8/test_s1_1_collections.py` ("Hannah starts collecting $60 each", "a collect card is posted in the chat", "…and nobody owes anything yet") |
| COL-H2 | Guest joins, pays, organiser confirms; minimum reached | Funded, everyone told; booked | `test_s1_1` ("Gary taps I'm in", "Hannah confirms Gary's $60", "two confirmed: funded", "Hannah marks it booked") |
| COL-H3 | Standalone collection with a link | Hidden event, link works signed out | `phase8/test_s1_1b_collection_links.py` ("Hannah starts a standalone collection", "the link works signed out"); `CollectLink.test.tsx` (the page, phone and laptop); `tests/e2e/collect.spec.ts` |
| COL-H4 | Stranger asks, organiser lets in | Owes only after approval; becomes a Going guest | `test_s1_1b` ("Gary taps I'm in: a request", "Hannah approves Gary", "…now he owes $60", "…as going") |
| COL-H5 | Event guest opens the link | Joins straight away | `test_s1_1b` ("event guests join straight away through the link") |
| COL-H6 | Deadline passes | Expired; unpaid closed; paid flagged; refunds | `test_s1_1` ("process_collection_deadlines runs", "…the collection expired", "Hannah refunds Gary after expiry") |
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
| COL-E13 | Mistyped or replaced link | "This link doesn't work" | `test_s1_1b` ("…the old link is dead"); `CollectLink.test.tsx` ("COL-E13 broken…") |
| COL-E14 | Link turned off | "This link is turned off"; requests refused | `test_s1_1b` ("a link that's off shows as off", "…and refuses requests"); `CollectLink.test.tsx` ("COL-E14 turned off…") |
| COL-E15 | Ask again after being declined | `declined` | `test_s1_1b` ("…and can't ask again with this link") |
| COL-E16 | Over 30 requests an hour | `rate_limited` | none |
| COL-E17 | Report fails | Message | `test_s1_1b` ("…signed-out visitors can't report") |
| COL-E18 | Refund after booking | Between the guest and the organiser, outside wya; the app says so where people agree to a cost (#98, #477) | `test_s1_1c` ("a request on a booked collection can be refused") |
| COL-E19 | Not received on a refunded share | `already_refunded` | none |
| COL-E20 | Refund with nothing to refund | `not_refundable` | `test_s1_1` ("nothing to refund while it's open and nobody asked") |
| COL-E21 | Let in or decline someone no longer asking | `no_request` | none |
| COL-E22 | Book before funded | `not_funded` | none |
| COL-E23 | Go ahead with nothing confirmed | `none_confirmed` | `test_s1_1` ("'Go ahead anyway' needs a confirmed payment") |
| COL-E24 | Extend to an earlier or too-late deadline | `deadline` | `test_s1_1` ("the deadline can't move earlier") |
| COL-E25 | Cancel a booked collection | `not_cancellable` | `test_s1_1` ("a booked collection can't be cancelled") |
| COL-H7 | Leave before paying | Share deleted; one with payment history is kept, nothing owed (also on cancel and expiry) | `test_s1_1` ("Gary leaves before paying: his debt is removed", "…it's kept, not owed, with its history", "cancelling keeps a disputed share and its history", "…but a disputed one is kept, not owed, with its history") |
| COL-H8 | Leave after paying | Refund requested; organiser refunds | `test_s1_1` ("Gary leaves after paying: a refund request", "Hannah marks Gary refunded") |
| COL-H9 | Organiser disputes a payment report | Unconfirmed report can be disputed; confirmed payment refuses and funding stays unchanged (#233) | `test_s1_1` ("'Not received' works on an unconfirmed collect payment", "a refused dispute keeps the collection funded and its counts unchanged") |
| COL-H10 | Removed guest let into the collection | Not added back to the event | `test_s1_1b` ("a removed guest let into the collection is not added back to the event") |
| COL-H11 | A Going guest, not the host, starts a collection | Retired: refused since 20261223000000 (COL-E1) | `rls_check.py` ("a Going guest can't collect money before the event"); `test_s1_1` |
| COL-H12 | Start a new collection after the last one was booked, expired or cancelled | Allowed; the event page shows only the latest; a cancelled one isn't shown | none |
| COL-H13 | Collect card's one next step for each role and state | As drawn in section 9 | none |
| COL-H14 | Home lists collections in Needs you and Collecting | Organiser tasks, ones you could join, ones you're in or asked to join | `test_s1_1` ("get_my_collections lists what Gary joined") for the data; none for the screen |
| COL-H15 | A refund request or "Not received" drops a funded collection below the minimum | Back to open; organiser told `collect_unfunded`; not after Go ahead anyway. Funded again tells only people who haven't been told | `test_s1_1c` ("Gary asks for a refund, and it's no longer funded", "...without telling anyone 'funded' a second time") |
| COL-H16 | Someone else changes the collection while it's open on screen | Page, card and link page update without a reload | `tests/e2e/collect.spec.ts` (link page updates live, #295); page and card: none |
| COL-H17 | An event guest who hadn't answered, said maybe or declined joins | RSVP moved to going, then the debt | none (`test_s1_1b` "…as going" covers a stranger let in) |
| COL-H18 | The event host, not the organiser, asks through the link and is let in | Gets a share; no RSVP row is made for the host | none |
| COL-H19 | Organiser extends the deadline | 24 h and 2 h reminders can go out again | none (`test_s1_1` "Hannah extends the deadline" doesn't check reminders) |
| COL-E26 | Ask for a deposit with no PayID | Form replaced by "add your PayID first" | e2e `collect.spec.ts`; `AskSheet.test.tsx` |
| COL-E27 | Maximum over 200 | The form blocks it and says "Can't be more than 200" (fixed in #287); the database still refuses | `AskSheet.test.tsx` ("COL-E3 / COL-E27 a maximum of exactly 200 is allowed") |
| COL-E28 | The event host opens a collection a guest started | Only possible for collections made before 20261223000000: the host is refused | none |
| COL-E29 | Deadline passed, job not run yet | Joins and requests refused; the page says "This collection isn't taking people any more."; organiser can still extend | `test_s1_1` ("joins after the deadline are refused") for the refusal; `CollectPage.test.tsx` ("COL-E29 …") for the screen |
| COL-E30 | Signed-out visitor opens a full collection's link | "It's full.", no "I'm in"; a phone keeps "I already have an account", which asks nothing | `CollectLink.test.tsx` ("COL-E30 …") |
| COL-E31 | Approved, then left before paying, or the collection closed unpaid | The link shows "I'm in" again (or "It's full.", or closed); the page says why, or "Open the link again to ask again." | `CollectLink.test.tsx` ("COL-E31 …"); `CollectPage.test.tsx` ("COL-E31 …") |
| COL-E32 | In but unpaid when the collection is funded or booked | No Leave button; still owes; no reminders. If "Not received" closed their refund request, Leave stays until it's booked. The database allows leaving until it's booked, then refuses (`booked`) | `test_s1_1c` ("Gary leaves while it's funded but not booked", "once it's booked, someone who hasn't paid can't leave"); `Refunds.test.tsx` ("COL-E32 …") |
| COL-E33 | "Not received" through the API on a share due back after a cancel or expiry | Refused: `refund_requested` (`already_refunded` once refunded); nothing changes (#471). While the collection is live and the payment was never confirmed, it closes the request and they owe again (#553, `test_s1_1c`) | `test_s1_1` ("'Not received' is refused on a share flagged for refund", "…and nothing changes", "'Not received' is refused on a refunded share") |
| COL-E34 | A person reads the collection stats | Refused: service role only | `test_s1_1` ("only the service role can read the stats"); `test_s1_1b` ("the stats are still service role only") |
| COL-E35 | Withdraw a request that's no longer waiting | Nothing happens, no error | none |
| COL-E36 | The collect card can't load | "Collecting money" with the reason | none |
| COL-E37 | The link's preview fails to load | "Couldn't load this link" with Try again, not "This link doesn't work" | `CollectLink.test.tsx` ("COL-E37 …") |
| COL-H20 | Link of a collection on an event with a photo | The photo shows above the title, signed out too; a standalone collection, or no photo, keeps the plain card on a phone | `CollectLink.test.tsx` ("M1: …", "no photo, event_image …", "M2 …"); `rls_check.py` for what the preview returns |
| COL-H21 | Any open link, whoever is looking | The safety note is there in full | `CollectLink.test.tsx` ("…: its words, and the whole safety note") |
| COL-H22 | Anyone but the organiser opens the collection page | The money terms (`moneyTerms`) show once under who organises it; the organiser sees who holds the money instead (#98) | `CollectPage.test.tsx` ("COL-H22 …") |
| COL-E38 | A demo account (#150) and a real person's collection, or the other way round | "This isn't open to your account"; no request or share is made | `rls_check.py` ("Demo accounts") |
| COL-H23 | The organiser refuses a refund (#98, #553) | Still in and counted; the payment is confirmed; the person is told; can still be refunded later; cancelling clears it | `test_s1_1c` ("Hannah says no", "...he counts again, so it's funded", "refusing a payment nobody confirmed also confirms it", "cancelling after a no clears it: the money is due back"); `Refunds.test.tsx` ("COL-H23 …") |
| COL-E39 | Asking again after a no | No button; refused: `refund_refused` | `test_s1_1c` ("Gary can ask only once per payment"); `Refunds.test.tsx` ("the person who asked") |
| COL-E40 | Refusing with nothing to refuse | `not_requested`, `already_refused`, `already_refunded`, or `refund_due` after a cancel or expiry | `test_s1_1c` ("nothing to refuse when nobody asked", "a second no is refused (already_refused)", "a refunded one can't be refused (already_refunded)", "...and it can't be refused") |
| COL-H24 | The organiser answers a refund request | One Answer button per person; the sheet offers I've sent it back, No refund, and Not received if they never confirmed it. Answer on Home or Money opens it when only one person is waiting | `Refunds.test.tsx` ("COL-H24 …"); `tests/e2e/collect.spec.ts` |
| COL-E41 | Answering a request that's already answered, or offline | "Already answered", "Already refunded" or "Couldn't save that"; the page reloads, and offline the sheet stays open | `Refunds.test.tsx` ("COL-E41 …") |
| COL-E42 | Joining when the last spot belongs to someone waiting for a refund (#578) | `full`, until the organiser answers. Refunded frees the spot; "No refund" and "Not received" keep them in | `test_s1_1d` ("while Gary waits, Sam isn't offered the spot", "two are in, never three"); `CollectPage.test.tsx` ("COL-E42 …") |
