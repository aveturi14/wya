# Journeys

End-to-end walkthroughs, one per goal, told from the person's point of view. The area files ([auth](auth.md), [invite](invite.md), [event](event.md), [create](create.md), [chat](chat.md), [bills](bills.md), [dues](dues.md), [collections](collections.md), [photos](photos.md), [account](account.md), [home](home.md), [system](system.md), [roles](roles.md)) draw every screen-level path. This file stitches those paths into whole stories. Nothing new is invented here: every box names the path ID it comes from, and the "Gaps" section lists any step that has none.

Legend: [README](README.md#how-to-read-these). Journey IDs are `JRN-1`, `JRN-2` and so on; they are stable, so add new ones at the end. A box labelled `EVT-H2` means "see EVT-H2 in event.md". Out of scope (AGENTS.md): the wallet, pledges and no-show fines, the assistant, push, widgets and live location.

Sources: the area files above, read against the code they cite. Test coverage of whole journeys comes from `supabase/tests/ios/split_bill.py`, `supabase/tests/phase8/manual_checklist.md` and `docs/TWO_DEVICE_TEST.md`.

## 1. People and what they need

Role names are the ones in [roles.md section 1](roles.md#1-whos-who). "Passes through" lists the roles one person can hold during their story, in order.

| Person | Goal | Needs | Worries | Likely platform | Passes through |
|---|---|---|---|---|---|
| **Hannah, hosting a dinner** | Get people to a dinner and settle the bill | One link to send, a clear count of who's coming, chat, a bill that splits itself, to be paid back | No-shows, chasing money, strangers seeing the address | iPhone, sometimes a laptop | Host, Bill payer, Person being paid |
| **Organiser collecting for a booking** (on an event, or standalone) | Get money in before paying a venue | An amount, a minimum, a deadline, a link; to see who paid; refunds if it fails | Not reaching the minimum, losing track of who paid, refunds | iPhone or web | Host or Going guest, Collection organiser, Person being paid |
| **Friend with a WhatsApp link** | See what this is and say yes, without installing anything | A preview that makes sense, no password, no address leaks | Handing over an email to something unknown | Phone browser (web) | Signed-out visitor, Code-only account, Unanswered guest, Going guest |
| **Existing user on iPhone** | Keep every plan, chat, photo and debt in one place | Home with Needs you, push-free reminders in Activity, fast RSVP | Missing a bill or a payment | iPhone app | Any guest status, Debtor, Person being paid |
| **Guest who can't go** | Say no and stay out of it | A one-tap "Can't go"; still see who's going | Being nagged, being charged | Either | Declined guest (`no`) |
| **The maybe** | Keep options open | Maybe counts as a guest: chat and address stay open | Being locked out | Either | Maybe guest |
| **Person asking to join** (event link needing approval, or `/c/<code>`) | Get in when the host or organiser agrees | A clear "waiting" state | Not knowing if anyone saw it | Phone browser | Requester, Collection requester, then Unanswered or Going guest |
| **Payer who splits a bill** | Put a restaurant bill on the group and get it back | Scan or type lines, each person picks theirs, debts made once locked | Lines that don't add up, people who don't pick, no PayID saved | iPhone (scans), web (types) | Person on the bill, Bill payer, Person being paid |
| **Person who owes money** | Pay quickly and have it counted | The payee's PayID, "I've paid", a clear "confirmed" | Paying and being told it didn't arrive | Either | Person on the bill or collection member, Debtor |
| **Collection organiser who isn't the host** | Collect for part of an event the host isn't running the money for | Start a collection as a Going guest, confirm payments | Host can't see it (ROLE-D16, `COL-E28`) | iPhone | Going guest, Collection organiser |
| **Person deleting their account** | Leave and take their data | An export, a clear list of what blocks deletion | Leaving debts behind, files lingering | Either | Any account, Code-only account |

## 2. Journeys

### JRN-1. Host: a fixed-time event, from invite to past event

Hannah books a dinner for a set time, invites people, chats, runs the night, shares photos, splits the bill and gets paid.

```mermaid
flowchart TD
  %% src: create.md, invite.md, event.md, chat.md, photos.md, bills.md, dues.md, system.md
  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3

  start(["+ tab, Fixed time"]) --> form["CRT-H1: three steps, title, time, address, limits"]
  form -->|"missing title or address, end before start, start in the past"| fix["CRT-E3, CRT-E4, CRT-E6, CRT-E7, CRT-E23: fix and go on"]:::err
  fix --> form
  form -->|"Create event"| made[["CRT-H1: create_event; CRT-H2 or CRT-E26 if the reply is lost"]]:::sys
  made --> share["INV-H8, INV-H9: invite past people, or WhatsApp and Text the link"]
  share -->|"share sheet or app won't open"| shareE["INV-E12, INV-E23: copy the link instead"]:::err
  share -->|"guests accept"| joined[["INV-H2, SYS-H1: guest is Unanswered, host told"]]:::sys
  joined --> rsvp{"Guest answers"}
  rsvp -->|"I'm in"| going["EVT-H2: Going; full event refuses with EVT-E3"]
  rsvp -->|"Maybe"| maybe["EVT-H2: Maybe, chat and address stay open"]
  rsvp -->|"Can't go"| no["EVT-H2: Declined, loses address and photos"]
  going --> chat["CHAT-H1, CHAT-H3, CHAT-H5: chat, poll, plan"]
  maybe --> chat
  chat --> nudge[["CHAT-H6, SYS-H7: /remind, 24-hour nudge to unanswered"]]:::sys
  nudge --> day{"The day"}
  day -->|"2 h before to the end"| here["EVT-H3: I'm here (check-in)"]
  day -->|"outside that window"| hereE["EVT-E8: refused"]:::err
  day -->|"find the place"| dir["EVT-H9: Directions"]
  here --> photos["PHO-H1: Going guests and host add photos"]
  dir --> photos
  photos --> bill["BILL-H1: payer starts a bill, sends it, guests claim, payer locks"]
  bill --> debts[["BILL-H1: lock makes one debt per person"]]:::sys
  debts --> paid["PAY-H1: guest reports paid, Hannah confirms"]
  paid -->|"Not received"| again["PAY-H2: guest pays again"]
  again --> paid
  paid -->|"confirmed"| past(["Past event: EVT-E24, EVT-E23"])
  past -->|"Hannah deletes"| del{"Any money on it?"}
  del -->|"owed, reported, confirmed"| blocked["EVT-E14: refused, cancel bills first"]:::err
  del -->|"no"| gone[["EVT-H6: deleted, SYS-H5, SYS-H17"]]:::sys
```

1. Hannah opens the **+** tab, picks Fixed time, fills in the three steps and taps Create (CRT-H1). Mistakes show plain messages (CRT-E3 to CRT-E7, CRT-E23); a lost reply is safe to retry (CRT-H2, CRT-E26).
2. She sends the link with WhatsApp or Text, or ticks past people to invite (INV-H8, INV-H9).
3. Each guest who opens the link is Unanswered until they answer; she's told as they join (INV-H2, SYS-H1).
4. Guests answer I'm in, Maybe or Can't go (EVT-H2). A full event refuses "I'm in" but still takes Maybe (EVT-E3).
5. Going and Maybe guests chat, vote and plan (CHAT-H1, CHAT-H3, CHAT-H5). Unanswered and declined guests can't open the chat (CHAT-E24, EVT-E25). Hannah can nudge unanswered guests (CHAT-H6); the system also nudges within 24 hours (SYS-H7).
6. On the day Going guests tap "I'm here" in the check-in window (EVT-H3, EVT-E8) and open Directions (EVT-H9).
7. Going guests and Hannah add photos (PHO-H1); Maybe and unanswered guests can only look (PHO-E13).
8. Whoever paid starts a bill and the group claims lines (BILL-H1, see JRN-7). Locking makes debts. Each debtor pays by PayID outside wya; Hannah confirms (PAY-H1) or says not received (PAY-H2).
9. Once the event is past, answers can still change (EVT-E24). Hannah can delete the event only when no debt is owed, reported or confirmed (EVT-E14, EVT-H6).

### JRN-2. Host: an open event (Find a time), then the same tail

```mermaid
flowchart TD
  %% src: create.md sections 3 to 5, event.md, system.md
  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3

  start(["+ tab, Find a time"]) --> slots["CRT-H3: two or more future candidate times"]
  slots -->|"one time, a past time, two the same"| slotE["CRT-E8, CRT-E9, CRT-E22: fix"]:::err
  slotE --> slots
  slots -->|"Create"| open[["CRT-H3: event is open, Time TBD, date is the earliest time"]]:::sys
  open --> invite["INV-H8, INV-H9: invite people, same as a fixed event"]
  invite --> votes["CRT-H4: guests mark each time yes, maybe or no"]
  votes -->|"declined guest marks a time"| decl["CRT-E19: allowed, RSVP stays Can't go"]
  votes -->|"stranger or requester marks a time"| strE["CRT-E14, CRT-E28: refused"]:::err
  votes --> lock{"Host locks the best time"}
  lock -->|"a time that has passed"| lockE["CRT-E18: refused"]:::err
  lock -->|"a guest tries"| lockG["CRT-E17: refused"]:::err
  lock -->|"future time"| locked[["CRT-H4, SYS-H6: event becomes fixed, everyone told It's on"]]:::sys
  locked --> after["Marking after locking is refused: CRT-E15"]:::err
  locked --> tail(["Same as JRN-1 from the RSVP card: EVT-H2, chat, check-in, photos, bill, dues"])
  open -->|"earliest time near, nothing locked"| here["EVT-E22: I'm here works before a time is picked"]
  open -->|"earliest time has passed, still open"| stale["HOME-E8, ACC-E32: Home and account delete treat it as stale"]:::err
```

1. Hannah picks Find a time and adds at least two future times (CRT-H3). One time or a past time is refused (CRT-E8, CRT-E9).
2. The event shows Time TBD on Home and the event page (HOME-E7). Invite works the same as JRN-1 step 2.
3. Guests mark each time (CRT-H4). Declined guests may mark times without gaining address, photos or sharing (CRT-E19). Strangers and requesters can't (CRT-E14, CRT-E28).
4. Hannah locks the best future time (CRT-H4). Guests are told "It's on" (SYS-H6). After that the event is fixed and the rest is JRN-1 from step 4. Marking or locking again is refused (CRT-E15).
5. If the earliest time passes with nothing locked, Home shows it differently (HOME-E8) and the host can't delete the account while hosting it as "upcoming" (ACC-E32).

### JRN-3. Collections on events and on their own

A collection is always added after something exists. It never comes from the event form (see collections.md, "What the code doesn't do").

```mermaid
flowchart TD
  %% src: collections.md sections 1 to 3, create.md, event.md, roles.md 3.4
  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3

  ev(["Event exists (fixed or open)"]) --> who{"Who taps Collect money on the event page?"}
  who -->|"host"| h["COL-H1: host starts it, card in the chat"]
  who -->|"Going guest, not host"| g["COL-H11: guest starts it, becomes the organiser"]
  who -->|"Maybe, unanswered, declined, stranger"| no["COL-E1, COL-E6: refused, button not offered"]:::err
  h --> pid{"Organiser has a PayID?"}
  g --> pid
  pid -->|"no"| addpid["COL-E26, COL-E2: add a PayID first"]:::err
  addpid --> pid
  pid -->|"yes"| second{"Another live collection on this event?"}
  second -->|"yes"| two["COL-E4: already_collecting"]:::err
  second -->|"no"| live[["COL-H1, SYS-H13: collection open, guests told, nobody owes yet"]]:::sys
  live --> gvis{"Who sees it?"}
  gvis -->|"guest organiser: the host"| hostno["COL-E28: host has no RSVP row, no card, Collect money fails (ROLE-D16)"]:::err
  gvis -->|"host organiser or guest organiser: event guests"| seen["COL-H13: collect card, one next step per role"]

  solo(["+ tab, Just collecting money?"]) -->|"any signed-in person"| spid{"PayID saved?"}
  spid -->|"no"| addpid
  spid -->|"yes"| st[["COL-H3: create_standalone_collection, hidden event, link /c/code"]]:::sys
  st --> link["COL-H4, COL-H5: share the link; people ask or join"]
  st -->|"turn the link off or replace it"| off["COL-E13, COL-E14: old link stops working"]:::err
  st --> never["Never becomes a real event: nothing makes an event from it"]:::err
  ev --> nostep["No collection step in the event form: CRT-H1 has none"]:::err
```

Allowed, and why:

- **Event first, then a collection by the host** (COL-H1). Host starts it from the event page after the event exists. Needs a PayID (COL-E2, COL-E26); only one live at a time (COL-E4); a new one is fine after the last was booked, expired or cancelled (COL-H12).
- **Collection organised by a Going guest instead of the host** (COL-H11). The guest becomes the organiser and receives the money. The host and guests are told (COL-H11). But the host has no RSVP row, so the host can't open it and is offered "Collect money" again that then fails (COL-E28, ROLE-D16). That is a possible bug in the code, not intended behaviour.
- **Standalone collection** via **Just collecting money?** on the + tab (COL-H3). It gets a hidden event and a share link that works signed out (COL-H3, COL-H5); there is no guest list, chat or bills tab.

The combinations the code does **not** allow (collections.md, "What the code doesn't do"):

- No collection step when creating an event: the event form has none and `create_event` makes none (CRT-H1, collections.md intro). Add it after, from the event page.
- A standalone collection's hidden event (`kind 'collection'`) can never become a real event, and nothing makes an event for an existing collection. To have both, start an event and collect on it.
- A second live collection on one event (COL-E4).
- A collection started by someone who isn't the host or Going (COL-E1, COL-E6).

### JRN-4. Collection outcomes

```mermaid
flowchart TD
  %% src: collections.md sections 4 to 8, dues.md
  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3

  open(["Collection open: COL-H1 or COL-H3"]) --> join["COL-H2: people join, pay by PayID, report I've paid"]
  join -->|"max people reached"| full["COL-E11: full, joins refused"]:::err
  join -->|"event at its guest limit"| evfull["COL-E12: refused before any debt"]:::err
  join --> confirm{"Organiser on each report"}
  confirm -->|"Got it"| conf["PAY-H11, COL-H2: payment confirmed, final"]
  confirm -->|"Not received"| disp["COL-H9: disputed, the member reports again"]
  disp --> confirm
  conf --> enough{"Enough confirmed?"}
  enough -->|"minimum reached"| funded[["COL-H2: funded, everyone told"]]:::sys
  enough -->|"deadline first"| dl[["COL-H6: expired at the deadline, job every 15 min"]]:::sys
  funded --> book["COL-H2: organiser marks it booked"]
  funded -->|"refund ask or leave drops it below the minimum"| unf["COL-H15: back to open, organiser told"]
  unf --> open
  book -->|"cancel after booking"| cancelE["COL-E25: refused, not_cancellable"]:::err
  book -->|"refund after booking"| refund98["COL-E18: undecided, issue 98"]:::undecided
  open -->|"organiser: Go ahead anyway, at least one confirmed"| funded
  open -->|"Go ahead with nothing confirmed"| goE["COL-E23: refused"]:::err
  open -->|"organiser extends"| ext["COL-H19, COL-E24: later deadline only"]
  ext --> open
  open -->|"organiser cancels"| canc[["Cancelled: unpaid shares removed, paid ones get a refund request"]]:::sys
  dl --> refunds["COL-H6: unpaid removed, paid flagged, organiser refunds"]
  canc --> refunds
  refunds --> marked["COL-H8: organiser marks each refunded"]
  join -->|"member leaves before paying"| l1["COL-H7: share deleted"]
  join -->|"member leaves after paying"| l2["COL-H8: refund requested, organiser refunds"]
  l2 --> marked
```

1. People join and report paid (COL-H2); the organiser confirms each one (PAY-H11) or says not received (COL-H9). A "not received" on an already confirmed payment is refused and nothing changes (COL-H9).
2. **Funded then booked.** When enough payments are confirmed the collection is funded and everyone is told; the organiser marks it booked (COL-H2). Booked can't be cancelled (COL-E25), and refunds after booking are undecided (COL-E18).
3. **Not funded by the deadline.** The organiser has three choices before the deadline: go ahead anyway with at least one confirmed payment (COL-E23 is the refusal), extend it (COL-H19, COL-E24), or cancel. If nobody acts, the collection expires on its own (COL-H6, COL-E29 if the job hasn't run yet). Cancel and expiry remove unpaid shares and ask refunds for paid ones (COL-H6, COL-E31).
4. **Full.** Past the maximum people a join is refused (COL-E11); an event at its guest limit refuses before any debt is made (COL-E12).
5. **A member leaves.** Before paying the share is deleted (COL-H7); after paying a refund is requested and the organiser marks it refunded (COL-H8). Rejoining after asking for a refund is refused (COL-E9). A refund ask can drop a funded collection back to open (COL-H15).

### JRN-5. Guest from an invite link (signed-out web)

```mermaid
flowchart TD
  %% src: invite.md sections 1 to 5, auth.md, event.md, roles.md 2.1
  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3

  link(["Opens /invite/code in a phone browser, signed out"]) --> prev[["INV-H1: get_invite_preview, poster and counts, never the address"]]:::sys
  prev -->|"wrong code or deleted event"| e2["INV-E2: link doesn't work"]:::err
  prev -->|"expired"| e3["INV-E3"]:::err
  prev -->|"used up, or one-person link used"| e4["INV-E4"]:::err
  prev -->|"full"| e5["INV-E5: This event is full"]:::err
  prev -->|"no connection"| e1["INV-E1"]:::err
  prev -->|"good link, tap to join"| signin["AUTH-H6: sign in or register, then straight back"]
  signin -->|"no account: name and email, emailed code"| code["AUTH-H4: code-only account"]
  signin -->|"has a password"| pw["AUTH-H3: password"]
  code -->|"wrong or old code, too many codes"| ce["AUTH-E6, AUTH-E19, AUTH-E21: try again"]:::err
  code --> acc
  pw --> acc[["INV-H2: accept_invite"]]:::sys
  acc -->|"link stopped between preview and accept"| e7["INV-E7"]:::err
  acc -->|"removed earlier, or declined by the host"| e6["INV-E6, INV-E16: You can't join this event"]:::err
  acc -->|"event full"| e8["INV-E8: signed-in stranger on a full link"]:::err
  acc -->|"link needs approval"| req["INV-H4: Requested, waiting for the host"]
  acc -->|"no approval"| inv["INV-H2: Unanswered, lands on the event, host told"]
  req -->|"reopens the link"| h5["INV-H5: waiting screen again"]
  req -->|"opens the event page"| e28["INV-E28: Event not found, no waiting card (ROLE-D1)"]:::err
  req -->|"wants to take it back"| e29["INV-E29: no way to"]:::err
  req -->|"host lets in"| letin[["INV-H4, SYS-E3: becomes Unanswered, told"]]:::sys
  req -->|"host declines"| dec[["INV-H4, SYS-E5: removed, can't ask again with this link"]]:::sys
  inv --> ans{"RSVP"}
  letin --> ans
  ans -->|"I'm in"| yes["EVT-H2: address, chat, photos upload, bills, check-in"]
  ans -->|"Maybe"| mb["EVT-H2: address and chat yes; no photo uploads, no check-in"]
  ans -->|"Can't go"| nn["EVT-H2, EVT-E2: no address, no photos, no invites; still sees who's going"]
  ans -->|"no answer"| un["EVT-E25: no chat; address and who's going yes"]
  yes --> rem{"Host removes them later"}
  rem -->|"remove_guest"| rm["EVT-H4, EVT-E20: Event not found, can't rejoin with the link"]:::err
```

1. The friend taps the WhatsApp link and sees the poster, date, host and counts, never the address (INV-H1).
2. Tapping to join sends them to sign in and returns them to the invite (AUTH-H6). With no account they give a name and an email, and type the 6-digit code (AUTH-H4); no password is ever asked. Wrong or expired codes and limits show plain messages (AUTH-E6, AUTH-E19, AUTH-E21).
3. `accept_invite` makes them Unanswered and lands them on the event; the host is told (INV-H2, SYS-H1). On a link that needs approval they are Requested and wait (INV-H4, INV-H5). They can't read the event meanwhile (INV-E28) and can't withdraw (INV-E29).
4. A stopped link (expired, used up, full, turned off) shows its own screen (INV-E3, INV-E4, INV-E5); someone already on the event who signs in still gets through (INV-H7). A removed guest or declined requester is refused (INV-E6, INV-E16).
5. Each answer changes what they can do (EVT-H2). I'm in opens everything; Maybe keeps chat and address but no uploads (PHO-E13); Can't go removes address, photos and invite sharing but not the guest list (EVT-E2); an unanswered guest has address but no chat (EVT-E25). A declined guest reopening the link goes to their event page (INV-H6).
6. If the host removes them, they lose the event and the album and can't rejoin (EVT-H4, EVT-E20, INV-E6).

### JRN-6. Guest from a collection link `/c/<code>`, signed out

```mermaid
flowchart TD
  %% src: collections.md sections 3 and 6, dues.md, auth.md
  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3

  link(["Opens /c/code, signed out"]) --> prev[["COL-H3: get_collection_preview, amount, organiser, counts"]]:::sys
  prev -->|"mistyped or replaced"| e13["COL-E13: This link doesn't work"]:::err
  prev -->|"link turned off"| e14["COL-E14: only title and organiser"]:::err
  prev -->|"collection full"| e30["COL-E30: full page, signed out"]:::err
  prev -->|"I'm in"| signin["AUTH-H6: sign in or register, back to the link; AUTH-H4 for a new person"]
  signin --> ask{"On the event already?"}
  ask -->|"event guest"| straight["COL-H5: joins straight away"]
  ask -->|"stranger"| reqd[["COL-H4: request_to_join, waiting"]]:::sys
  reqd -->|"organiser declines"| dec["COL-E15: can't ask again with this link"]:::err
  reqd -->|"person withdraws"| wd["COL-E35: withdraw, can ask again"]
  reqd -->|"closed or past the deadline"| ce["COL-E10: not_open"]:::err
  reqd -->|"organiser lets in"| appr[["COL-H4: approve_request, share made, becomes Going if the event has room"]]:::sys
  appr -->|"event at its guest limit"| e12["COL-E12: refused, no debt"]:::err
  appr -->|"removed guest"| h10["COL-H10: not added back to the event"]
  appr --> pay["PAY-H4: sees the organiser's PayID"]
  straight --> pay
  pay -->|"I've paid"| rep["PAY-H1: reported"]
  rep -->|"organiser: Got it"| conf["PAY-H11: confirmed, final"]
  rep -->|"organiser: Not received"| dis["PAY-H2, COL-H9: disputed, pay again"]
  dis --> rep
  conf --> done(["Funded, booked: JRN-4"])
```

1. The visitor sees a preview and a button, still signed out (COL-H3). A dead or off link says so (COL-E13, COL-E14); a full collection says so (COL-E30).
2. They sign in or register, with an emailed code if they have no account (AUTH-H6, AUTH-H4), and return to the link.
3. If they're already a guest of the event, they join straight away (COL-H5; declined or unanswered guests too, and the join moves their RSVP to Going: COL-H17). A stranger sends a request (COL-H4) and waits. The organiser lets them in (they become Going if the event has room, COL-H4, COL-E12) or declines (COL-E15).
4. They see the organiser's PayID (PAY-H4), pay outside wya and tap I've paid (PAY-H1). Only the organiser confirms (PAY-H11) or says not received (COL-H9, PAY-H2).

### JRN-7. A bill, from scan to settled

```mermaid
flowchart TD
  %% src: bills.md, dues.md, chat.md, system.md
  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3

  start(["Bills tab: Add a bill, or /bill"]) --> who{"On the bill? Host or any guest not asking and not marked absent"}
  who -->|"no"| e2["BILL-E2, BILL-E29: refused"]:::err
  who -->|"yes"| how{"How to get the lines"}
  how -->|"iPhone: scan"| ios["BILL-H4: Apple Vision reads the photo on the phone"]
  how -->|"web: scan"| web["BILL-E18: depends on the OpenAI step, undecided, issue 139"]:::undecided
  how -->|"type the lines"| typed["BILL-H5: /bill or the paste box"]
  web -->|"not set up or fails"| webE["BILL-E9, BILL-E13: Type the lines in"]:::err
  ios -->|"no prices found, not a receipt"| scanE["BILL-E6, BILL-E12: edit by hand"]:::err
  ios --> draft["BILL-H1: payer checks every line; draft is private to the payer"]
  typed --> draft
  web --> draft
  draft -->|"lines don't match the subtotal"| e15["BILL-E15: send stays off"]:::err
  draft -->|"no PayID saved"| e16["BILL-E16: add a PayID first"]:::err
  draft -->|"Send"| sent[["BILL-H1, SYS-H12: everyone else on the bill told"]]:::sys
  sent --> claim["BILL-H1, BILL-H2: each person ticks what they had, then confirms"]
  claim -->|"claims nothing"| h3["BILL-H3, BILL-E24"]
  claim -->|"payer edits a price"| h7["BILL-H7: only the changed share loses Confirmed"]
  claim --> lock{"Payer locks"}
  lock -->|"blockers"| e26["BILL-E26: lock refused until cleared"]:::err
  lock -->|"clear"| debts[["BILL-H1: one debt per person"]]:::sys
  debts -->|"nobody has paid yet"| reopen["BILL-H8: payer can reopen, then lock again"]
  debts -->|"someone paid"| e27["BILL-E27, BILL-E28: reopen refused, undecided, issue 93"]:::undecided
  debts --> pay["PAY-H4: debtor sees the payer's PayID"]
  pay -->|"payer has none"| e2p["PAY-E2: still can report; only the payee confirms"]
  pay -->|"I've paid"| rep["PAY-H1"]
  rep -->|"Got it"| ok["PAY-H11: confirmed"]
  rep -->|"Not received"| dis["PAY-H2: owes again"]
  dis --> pay
  ok --> dues["PAY-H3, PAY-H8: both see it in Your dues"]
  start -.->|"payer cancels"| can["BILL-H9, BILL-E41: cancelled"]
```

1. Anyone on the bill (host or any guest who isn't asking to join and isn't marked absent) starts one (BILL-E2, BILL-E29).
2. **iPhone** reads the photo on the phone (BILL-H4). **Web** calls `scan-receipt`, whose future is undecided (BILL-E18) and which may say "Scanning isn't set up yet" (BILL-E9); typing the lines always works (BILL-H5).
3. The payer checks every line; Send stays off until the lines add up (BILL-E15) and the payer has a PayID (BILL-E16).
4. Everyone else claims units, then confirms their share (BILL-H1, BILL-H2). Maybe, unanswered and declined guests are on the bill too (BILL-H12).
5. The payer locks once nothing blocks (BILL-E26) and one debt per person is made. Reopening works only while nobody has paid (BILL-H8, BILL-E27).
6. Each debtor sees the payer's PayID (PAY-H4), pays outside wya and taps I've paid (PAY-H1). The payer confirms (PAY-H11) or says not received (PAY-H2). A payer with no PayID can still be reported to (PAY-E2) and can't send the bill in the first place (BILL-E16).
7. The payer who never saved a PayID is the one blocked, not the debtor: they hit BILL-E16 before anyone claims anything.

### JRN-8. Changing your mind

```mermaid
flowchart TD
  %% src: event.md, collections.md, create.md, system.md, dues.md
  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3

  a(["Guest was Going and paid into a collection"]) --> b["EVT-H2: taps Can't go"]
  b --> c[["Share is untouched: the debt and the payment stay as they were"]]:::sys
  c --> d["COL-H8: to get money back, use Leave on the collection"]
  d --> e["Refund requested, organiser marks it refunded"]
  b -->|"also"| f["EVT-E2: loses address and photos; still sees the collection card, HOME-E9"]

  h(["Host edits the time"]) --> h1["EVT-H5: saved"]
  h1 --> h2[["SYS-H4: guests told; Declined and asking guests not told, SYS-E7"]]:::sys
  h1 -->|"edit other fields, or an open event's earliest time"| h3["SYS-E6: no time notice"]
  h1 -->|"non-host"| h4["EVT-E10, EVT-E12: refused"]:::err

  x(["Host taps Delete"]) --> x1{"Debts on the event?"}
  x1 -->|"owed, reported, confirmed"| x2["EVT-E14: refused before any file is touched"]:::err
  x1 -->|"a debt appears mid-delete"| x3["EVT-E15: database refuses, nothing removed"]:::err
  x1 -->|"none"| x4[["EVT-H6: deleted, SYS-H5 and SYS-H17 tell guests; open pages EVT-E19"]]:::sys
  x2 -->|"cancel the bills and collections first"| x5["BILL-H9, COL-E25, COL-H6: then delete works"]
```

1. **Going, then can't go, after paying into a collection.** Changing the answer is allowed any time (EVT-H2, EVT-E24). No path in the area files couples the RSVP to a collection share, and no trigger does either, so the share stays. The person gets their money back only by leaving the collection (COL-H8). See "Gaps".
2. **The host edits the time.** Guests who aren't declined or still asking are told (EVT-H5, SYS-H4, SYS-E7). Other edits send no time notice (SYS-E6).
3. **The host deletes an event that has money on it.** The screen counts first and refuses (EVT-E14). If money appears in between, the database refuses (EVT-E15). Waived or cancelled debts no longer block it (BILL-H9, PAY-H13). On `wya-dev` only, a `@wya.test` host in test mode is exempt (EVT-E17).

### JRN-9. Leaving: sign out, export, delete

```mermaid
flowchart TD
  %% src: account.md, system.md, auth.md
  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3

  you(["You tab"]) --> so["ACC-H7: Sign out, other devices at their next refresh"]
  so -->|"offline"| so2["ACC-E21: signs out here anyway"]
  you --> ex["ACC-H5: Download my data, a JSON file"]
  ex -->|"fails"| exE["ACC-E10, ACC-E35"]:::err
  you --> del["ACC-H4: Delete account"]
  del --> chk{"What's outstanding?"}
  chk -->|"hosting an upcoming event, or an open event whose earliest time has passed"| c1["ACC-E13, ACC-E32: refused"]:::err
  chk -->|"open collection organised"| c2["ACC-E14: refused"]:::err
  chk -->|"refunds due"| c3["ACC-E15: refused"]:::err
  chk -->|"owes money, or a payment unconfirmed"| c4["ACC-E16: refused"]:::err
  chk -->|"collection request waiting"| c5["ACC-E20: handled by the delete"]
  chk -->|"nothing"| gone[["ACC-H4, SYS-H18: account removed, history kept as Deleted user"]]:::sys
  gone --> files["ACC-E34: files removed; ACC-E17 if removal fails"]
  gone --> other["ACC-E33: other devices signed out"]
  del -->|"production, function missing"| e31["ACC-E31: issue 216, launch blocker"]:::err
  del -->|"offline"| e30["ACC-E30"]:::err
```

1. Sign out ends this device straight away and others at their next refresh (ACC-H7, ACC-E21).
2. Export gives a file with the person's own rows (ACC-H5, ACC-E35 on the web).
3. Delete is refused while the person hosts an upcoming event, organises an open collection, is owed or owes a refund, or owes money or has an unconfirmed payment (ACC-E13 to ACC-E16, ACC-E32). A waiting collection request doesn't block (ACC-E20). A code-only account follows the same rules (ACC-H4, ACC-H5 and ACC-E37).
4. On success their name reads "Deleted user" for everyone else and the payment history stays (ACC-H4, SYS-H18). On production the Edge Function isn't deployed yet (ACC-E31).

## 3. Combination matrix

Rows are where a thing starts. Columns are what you can do to it later. Cells: **yes** (allowed), **no** (refused or not offered), **if** (conditional). Each cites the path that shows it. "Collection on event" is split by who organises it.

| Starting point | Invite | Approval | Chat | Poll | Split | Bill | Collection | Photos | Edit time | Delete |
|---|---|---|---|---|---|---|---|---|---|---|
| **Fixed event** | yes, INV-H8 | yes, INV-H4 (host sets it, INV-H11) | yes, CHAT-H1 | yes, CHAT-H3 | yes, CHAT-H4 | yes, BILL-H1 | yes, added later, COL-H1 | yes, PHO-H1 | yes, EVT-H5 | if no money on it, EVT-E14 |
| **Open event (Time TBD)** | yes, INV-H8 | yes, INV-H4 | yes, CHAT-H1 | yes, CHAT-H3 | yes, CHAT-H4 | yes, BILL-H1 | yes, COL-H1 | if open, Going guests only; album opens at the start, PHO-E22 | pick by locking, CRT-H4; later edits too, EVT-H5 | if no money, EVT-E14 |
| **Collection on an event, organised by the host** | yes, link and invite as the event | yes, COL-H4 for non-guests; event approval separately, INV-H4 | yes, CHAT-H15 (card in the chat) | yes | yes | yes | one live only, COL-E4; new after booked, expired or cancelled, COL-H12 | yes | yes, EVT-H5 | if no debts; collection shares block it, EVT-E14 |
| **Collection on an event, organised by a guest** | yes, same event | yes, COL-H4 | yes, CHAT-H15 | yes | yes | yes | one live only, COL-E4 | yes | host only, EVT-H5; organiser can't, EVT-E12 | host only, if no money, EVT-E14; host also can't see it, COL-E28 |
| **Standalone collection** | the link only, `/c/<code>`, COL-H3; no event invite | yes, COL-H4 | no, no chat or tabs | no | no | no | itself; a second one is a new collection, COL-E5 (10 an hour) | no | no, there is no event page; extend the deadline instead, COL-H19 | cancel instead, COL-E25 for booked; hidden event can't be turned into one, collections.md |
| **Bill on an event** | n/a, the bill is inside the event | n/a | card in the Bills tab, not the chat, BILL-H10 | n/a | n/a, it is one | one at a time per payer, BILL-H1 | yes, independent | yes | yes, EVT-H5 | no once locked into debts; yes if cancelled or reopened, BILL-H9, EVT-E14 |

Notes on the cells:

- **Standalone collection has no event**, so chat, poll, split, bill, photos and edit time don't exist there (collections.md; roles.md section 2.2). Its only "invite" is the link.
- **Split from chat** needs Going and the payer having a PayID (CHAT-E7, CHAT-E27). Custom shares by someone who isn't Going is a possible bug (CHAT-E36, ROLE-D3).
- **Approval** applies to event links (INV-H4) and to collection links for people who aren't on the event (COL-H4); event guests skip it (COL-H5).
- **Delete** is blocked by owed, reported or confirmed debts of any kind, bill, split or collection share (EVT-E14, ROLE-26).

## 4. Gaps

A journey step with no existing path ID. Strict list: each is an "unmapped" step, with the screen or code involved. Possible bugs found along the way stay in the area files and roles.md.

| Step | Why unmapped | Screen or code |
|---|---|---|
| Host marks who came (Who came? attendance) | Mapped since: [event.md](event.md) section 8, EVT-H13 and EVT-E30 to E33 | `record_attendance`, `components/pledges/AttendanceCard.tsx` |
| Changing RSVP to Can't go after paying into a collection | No path says what the collection does. No code ties the RSVP to a share (shown from the absence of any trigger on `rsvps` touching `obligations`). The only exit is Leave (COL-H8). Worth a flow row and a test | `rsvps` update policy, `leave_collection` |
| Getting back into an event after leaving it | The person can't leave an event at all (ROLE-D7), so there is no "I changed my mind and left" journey beyond answering Can't go | rsvp delete revoked in `20261010000200_access_control.sql` |
| Host opens the collection a guest organises | Drawn as an error (COL-E28, ROLE-D16) but there is no happy path for the host to follow the money | `can_see_collection`, `app/event/[id].tsx` Collect money row |
| Receiving the queued emails | Nothing sends yet (ACC-E18, ACC-E22, SYS-E22); journeys that rely on an email (reminders, "you owe") only reach Activity today | `private.email_outbox`, issues 100 and 154 |

Everything else in sections 2 and 3 cites an existing ID.

## Platform differences

- **Web vs iPhone for the friend with a link (JRN-5, JRN-6):** the web is where they first arrive, signed out; the iPhone app is where an existing user lives. The code-only sign-in, the preview and the pay page are the same on both.
- **Receipts (JRN-7):** iPhone scans with Apple Vision; the web still calls `scan-receipt`, whose future is undecided (BILL-E18) and may not be set up (BILL-E9). Typing always works (BILL-H5).
- **Photos, save and share:** the iPhone saves to the library, the web downloads (PHO-H5, PHO-H6); WhatsApp and Text hand-offs open the system apps (INV-H9).
- **Desktop (1024 px and wider):** the same journeys under the floating top bar (EVT-H11, HOME-H6).
- **Roles:** every permission in these journeys is enforced in the database, so the web and iPhone answers match (roles.md, Platform differences).

## Coverage

"End-to-end test" means one script or checklist runs the whole journey, not just a piece. `supabase/tests/ios/split_bill.py` taps the iOS app through a split: Jo pays Hannah, Hannah says not received, Jo pays again, Hannah confirms (PAY-H1, PAY-H2). `phase8/manual_checklist.md` §8.18 and §8.7 are manual rows. `docs/TWO_DEVICE_TEST.md` runs link, code sign-in, RSVP, chat, bill and delete by hand across two devices.

| ID | Journey | Path IDs | End-to-end test |
|---|---|---|---|
| JRN-1 | Host: fixed event, invite to past event | CRT-H1, INV-H2, EVT-H2, EVT-H3, CHAT-H1, PHO-H1, BILL-H1, PAY-H1, EVT-E14 | Partly by hand: `docs/TWO_DEVICE_TEST.md` §1 to §4 (create, join, I'm in, chat, bill, pay) and `manual_checklist.md` 11.7. No photos, check-in or delete step. No script. |
| JRN-2 | Host: open event, lock, same tail | CRT-H3, CRT-H4, SYS-H6, EVT-H2 | Partly by hand: `manual_checklist.md` §8.7 rows 7.1 to 7.4 (create, Time TBD, grid, lock). Not the tail. |
| JRN-3 | Event then collection; guest organiser; standalone; disallowed combos | COL-H1, COL-H11, COL-H3, COL-E4, COL-E28 | none |
| JRN-4 | Collection outcomes: funded, expired, cancelled, full, leave | COL-H2, COL-H6, COL-H7, COL-H8, COL-H15, COL-E23 | none |
| JRN-5 | Guest from an invite link: preview, code sign-in, accept, RSVP, approval, stopped links, removal | INV-H1, INV-H2, INV-H4, AUTH-H4, AUTH-H6, EVT-H2 | Web half scripted: `tests/e2e/signed-out.spec.ts` (preview) and `tests/e2e/guest.spec.ts` (password sign-up, accept, I'm in, Can't go). Code sign-in by hand in `docs/TWO_DEVICE_TEST.md` §2 and §6. Approval and removal not in either. |
| JRN-6 | Guest from `/c/<code>`: request, let in, pay | COL-H3, COL-H4, COL-H5, PAY-H1, PAY-H11 | none |
| JRN-7 | A bill: scan or type, claim, lock, pay, confirm or dispute | BILL-H1, BILL-H4, BILL-H5, PAY-H1, PAY-H2, PAY-H11 | iOS split only: `supabase/tests/ios/split_bill.py` (pay, not received, pay again, confirm) for the debt half; whole journey by hand in `manual_checklist.md` §8.18 rows 18.1 to 18.9 and `TWO_DEVICE_TEST.md` §4. |
| JRN-8 | Changing your mind: can't go after paying, time edit, blocked delete | EVT-H2, EVT-H5, EVT-E14, COL-H8, SYS-H4 | none |
| JRN-9 | Leaving: sign out, export, delete | ACC-H4, ACC-H5, ACC-H7, ACC-E13 to ACC-E16 | `docs/TWO_DEVICE_TEST.md` §7 (delete the guest, by hand). Delete-with-blockers has no end-to-end run. |
