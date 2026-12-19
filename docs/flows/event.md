# Event page and RSVP

What each kind of person sees and can do on `/event/<id>`: the host, a guest who is Going, Maybe, invited (not answered), declined, asking to join, someone not on the event, and a signed-out visitor. Also the tabs (Details, Chat, Money, Photos) on phones and desktop, the RSVP answer, "I'm here", directions, the guest list, removing guests, and editing or deleting the event (including the block on deleting an event with money on it).

Sources: `app/event/_layout.tsx` (stack inside `WithTopBar`), `app/event/[id].tsx` (`fetchEvent`, `fetchCollection`, the `collections:<id>` and `bills:<id>` Realtime channels, `handleRsvp`, `checkIn`, `openDirections`, `shareInvite`, `removeGuest`, `approveJoin`, `declineJoin`, `muteHost`, `goBack`, the `isWide` and phone layouts), `components/event/EventHero.tsx` (`EventPoster`, `EventTitle`, `QuietCounts`, `HostRecord`), `components/event/RsvpBar.tsx`, `components/event/HostTools.tsx`, `components/event/EventChat.tsx` (locked state only), `components/GuestList.tsx`, `app/event/edit/[id].tsx` (`save`, `remove`), `app/_layout.tsx` (signed-out redirect), `lib/events.ts` (`EVENT_COLUMNS`, `withAddresses`), `lib/inviteAccess.ts`, `lib/pledges.ts` (`canCheckIn`), `lib/album.ts` (`deleteEvent`), `lib/eventPhotos.ts` (`deleteEventPhotos`), `lib/collections.ts` (`isLive`). Database: `events` select policy, `can_chat` (`20261010000200_access_control.sql`), `is_event_guest`, `rsvp_capacity`, `rsvp_join_guard` (`20261017000100_invite_hardening.sql`), `get_event_addresses`, `can_view_photos`, `can_invite`, `get_invite_code` (`20261207000300_declined_and_phone.sql`), `get_guest_list`, `check_in` (`20261017000400_check_in.sql`), `remove_guest` (`20261010000300_guest_list.sql`), `notify_rsvp_change`, `mute_host`, `unmute_host` (`20261017000800_agent_actions.sql`), `get_host_record` (`20261022000000_collection_links.sql`), `remember_late_cancel` (`20261017000500_track_records.sql`), `update_event` (`20261207000400_atomic_create.sql`), `notify_event_change` (`20261017000700_open_events.sql`), `block_event_delete_with_money` (`20261209000500_event_delete_keeps_money.sql`), `delete_event` and album permissions (`20261210071230_event_delete_before_files.sql`).

Drawn elsewhere and only linked here: the chat ([chat.md](chat.md)), the Money tab ([bills.md](bills.md)), the Photos tab ([photos.md](photos.md)), the collection card and Collect money form ([collections.md](collections.md)), finding a time on open events and the form's field checks ([create.md](create.md)), the invite link and Invite people ([invite.md](invite.md)).

Legend: [README](README.md#how-to-read-these). Pledges, the Pledges panel, PayCard, "Settle up first" and no-show fines are switched off and left out (`AGENTS.md`). Who came? attendance marking is still live, because it decides who can add photos and who is on a bill: section 8.

## Who sees what: role by event state

Any signed-in account counts the same, including a code-only guest with no password.

| Role | Reaches the page | Answer block | Address and Directions | Chat tab | Money tab | Photos tab | Guest list | Invite sharing | Collect money | Edit, delete |
|---|---|---|---|---|---|---|---|---|---|---|
| Signed out | No: Login, then back (`returnTo`) | | | | | | | | | |
| Stranger, removed guest | No: "Event not found" (EVT-E1, EVT-E20) | | | | | | | | | |
| Requested (asking to join) | No: "Event not found" ([INV-E28](invite.md)) | | | | | | | | | |
| Host | Yes | HostTools: Invite, Remind, Edit, and the guest bar | Yes | Yes | Yes | View and add | Everyone, with notes, check-ins, Asking to join, Remove | Always | Yes, unless a collection is live | Yes |
| Going (`yes`) | Yes | RsvpBar; "I'm here" in the window | Yes | Yes | Yes | View and add | Going and Maybe, no notes | If the host allows re-sharing | Yes, unless a collection is live | No ("Event not found" on edit) |
| Maybe | Yes | RsvpBar | Yes | Yes | Yes | View only | Going and Maybe | If allowed | No | No |
| Invited (not answered) | Yes | RsvpBar without Save note; Stop direct invites | Yes | Locked: "Chat is for people who are coming" | Yes | View only | Going and Maybe | If allowed (#236) | No | No |
| Declined (`no`) | Yes | RsvpBar | No: "Address after you RSVP", venue name only | Locked | Yes (8.18: bills are for everyone) | Refused (EVT-E2) | Going and Maybe | Never | No | No |

| Event state | What changes on the page |
|---|---|
| Fixed | Date row with start and end; "8 going" or "you're in" sticker; time changes notify guests |
| Open (Time TBD) | "time TBD" sticker; "Time to be decided" row; the find-a-time card for the host and anyone with an RSVP row ([create.md](create.md)); moving the date sends no note; "I'm here" uses the earliest candidate time (EVT-E22) |
| Upcoming | Everything above |
| Past | "I'm here" gone after the end (or start + 6 h); answers can still change (EVT-E24); album adding closes 30 days after the start ([photos.md](photos.md)); edit and delete still allowed; deleting with Going guests counts as called off late (EVT-E23) |
| Full (`max_guests` reached) | Guests not Going see "It's full. You can still say Maybe"; I'm in refused (EVT-E3); host bar shows "Full at N"; the invite link says full ([INV-E5](invite.md)) |
| Has money (owed, reported, confirmed or disputed debts) | The page looks the same; Delete is refused (EVT-E14, EVT-E15) |
| Has a collection | The collection card, unless cancelled; Collect money hidden while it's open or funded ([collections.md](collections.md)) |
| Deleted | "Event not found" on the next open; a page already open stays until it's reopened (EVT-E19) |

## 1. Opening the page

```mermaid
flowchart TD
  %% src: app/_layout.tsx sends signed-out visitors on event/* to Login with returnTo
  O(["Opens /event/id: Home, Chats, Activity, Photos tab, invite link, typed URL"]) --> s{"Signed in?"}
  s -->|"no"| login(("Login, returnTo this event: see auth.md"))
  s -->|"yes"| load[["Parallel: events row with EVENT_COLUMNS, get_guest_list, own rsvps row, get_invite_code; then get_event_addresses and the host's profile"]]:::sys
  %% src: [id].tsx, a null events row covers deleted, not invited, removed, requested, and a failed request
  load -->|"no event row: RLS hides it, or deleted"| EVTE1["EVT-E1: Event not found. It may have been deleted, or you haven't been invited. Go home"]:::err
  load -->|"removed guest: row deleted, RLS hides the event"| EVTE20["EVT-E20: Same Event not found"]:::err
  load -->|"status requested: is_event_guest excludes it"| INVE28["invite.md INV-E28: Same Event not found"]:::err
  load -->|"the event read fails, e.g. offline"| EVTE18["EVT-E18: Couldn't load this event, with Try again"]:::err
  load -->|"event row"| role{"Who am I here?"}

  role -->|"host_id is me"| host["Host: HostTools, guest bar, address, every tab, edit"]
  role -->|"status yes"| going["Going: RsvpBar, address, chat, bills, add photos, Collect money"]
  role -->|"status maybe"| maybe["Maybe: RsvpBar, address, chat, bills, view photos"]
  role -->|"status invited"| invited["Invited: RsvpBar, address, bills, view photos; chat locked"]
  role -->|"status no"| declined["Declined: RsvpBar, who's going, bills; no address, chat, photos or invite"]

  %% src: get_event_addresses excludes requested and no
  going & maybe & invited --> addr[["get_event_addresses returns the address: Directions button"]]:::sys
  declined --> noaddr["Address after you RSVP, venue name only"]
  %% src: EventChat canChat = host or yes or maybe; policies use private.can_chat
  invited & declined --> EVTE25["EVT-E25: Chat tab: Chat is for people who are coming. Say I'm in or Maybe"]:::err
  %% src: can_view_photos excludes requested and no
  declined --> EVTE2["EVT-E2: Photos tab: Couldn't load the photos; get_album refuses with 42501"]:::err
  role -.->|"not the host, host has happened or late-cancelled events"| EVTH12["EVT-H12: Host's record line under the title, via get_host_record"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Tabs and layout

```mermaid
flowchart TD
  %% src: [id].tsx tab state from ?tab=chat, photos or bills, else details; tabsBlock hides Bills when onBills is false
  T(["Event page loaded"]) --> init{"?tab in the link"}
  init -->|"chat, from Chats"| chatT
  init -->|"photos, from Activity"| photoT
  init -->|"bills"| billT
  init -->|"none or anything else"| detT

  detT["EVT-H10: Details: poster, answer block, collection card, address, date, contact, notes, venue photos, guests"] -->|"Chat"| chatT["Chat: see chat.md"]
  detT -->|"Money, shown to host and any guest"| billT["Money: see bills.md"]
  detT -->|"Photos, with the count once loaded"| photoT["Photos: see photos.md"]
  detT -->|"tap a venue photo"| lb["Full-screen viewer, swipe"]
  detT -->|"Guest list or Who's going"| gl["Guest sheet: section 5"]
  detT -->|"Invite people, when allowed"| ip["invite.md section 5"]
  detT -->|"Collect money, Going or host, no live collection"| cf["Collect money sheet: collections.md"]
  detT -->|"collection card, unless cancelled"| cc["Collection: collections.md"]

  %% src: [id].tsx isWide branch
  T --> wide{"Window 1024 px or wider?"}
  wide -->|"yes"| desk["EVT-H11: Desktop: top bar, poster on the left, title, answer, tabs and content on the right; no back or share icons"]
  wide -->|"no"| phone["Phone: back and share icons over the glow, big poster on Details; slim header on other tabs; tabs stick under the status bar"]
  desk -->|"Chat tab"| deskChat["Answer block hidden; the chat fills the right column"]

  %% src: goBack
  phone -->|"Back"| back{"Anything to go back to?"}
  back -->|"yes"| prev(("Previous screen"))
  back -->|"no, opened from a link"| homeB(("Home"))

  %% src: useFocusEffect fetchEvent, fetchCollection; collections Realtime channel; bills channel while on Bills
  T -.->|"page comes back into focus"| refetch[["Reloads the event, guest list, RSVP, code and collection"]]:::sys
  T -.->|"a collection on this event starts or changes"| live[["collections Realtime: card appears or updates"]]:::sys

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Answering: I'm in, Maybe, Can't go

```mermaid
flowchart TD
  %% src: components/event/RsvpBar.tsx, app/event/[id].tsx handleRsvp
  G(["Guest with an RSVP row: invited, yes, maybe or no"]) --> pick{"Taps"}
  pick -->|"I'm in"| upd
  pick -->|"Maybe"| upd
  pick -->|"Can't go"| upd
  pick -->|"EVT-H8: Save note: same status, new note; not shown while invited"| upd
  pick -->|"Add a note for the host"| note["Note box opens; saved with the next answer"]
  upd[["rsvps update status and additional_details, column grant allows only these two"]]:::sys
  upd --> cap{"rsvp_capacity: changing to yes and max_guests set?"}
  cap -->|"Going count already at max_guests"| EVTE3["EVT-E3: This event is full. You can still say Maybe"]:::err
  EVTE3 -->|"page reloads"| G
  cap -->|"room, or not yes"| ok[["Saved"]]:::sys
  upd -->|"other error, e.g. offline"| EVTE4["EVT-E4: Could not update RSVP, with the message"]:::err
  ok --> trig[["notify_rsvp_change: host gets rsvp in Activity only when the status changes"]]:::sys
  ok --> first{"First time to yes?"}
  first -->|"yes"| conf["Confetti and haptic"]
  first -->|"no"| quiet["Page reloads quietly"]
  conf --> reload(("EVT-H2: Event reloads: address, chat, photos and sharing follow the new status"))
  quiet --> reload

  %% src: RsvpBar spotsLeft line, shown while not Going
  G -.->|"max_guests set and not Going"| spots["Line: N spots left, or It's full"]
  %% src: RsvpBar, shown only while status is invited; [id].tsx muteHost
  G -->|"Stop direct invites from host, only while invited, then confirm"| mute[["mute_host"]]:::sys
  mute -->|"error"| EVTE5["EVT-E5: Could not save"]:::err
  mute -->|"ok"| muted["Done: You can change this later under You"]
  muted --> EVTE27["EVT-E27: There is no setting under You: unmute_host has no screen"]:::err
  muted -.-> mutedEnd(("Host's direct invites skip you as can't be invited right now; links still work; host isn't told"))

  EVTE6["EVT-E6: Guest moving own RSVP to another event or back to invited"]:::err
  upd -.->|"API only"| EVTE6
  EVTE24["EVT-E24: The event is over: answers still change and still notify the host"]:::err
  upd -.->|"past event"| EVTE24

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. On the day: I'm here, directions

```mermaid
flowchart TD
  %% src: RsvpBar arriving = status yes and canCheckIn(event); check_in RPC
  D(["Going guest on the event page"]) --> win{"From 2 hours before the start until the end, or start + 6 h?"}
  win -->|"no"| none["No I'm here button"]
  win -->|"yes"| here["I'm here button"]
  win -.->|"open event: start is only the earliest candidate time"| EVTE22["EVT-E22: I'm here can show for a time nobody picked"]:::err
  here -->|"tap, or /here in chat"| ci[["check_in"]]:::sys
  ci -->|"not Going"| EVTE7["EVT-E7: 42501 Only people going can check in"]:::err
  ci -->|"outside the window, e.g. clock skew"| EVTE8["EVT-E8: Couldn't check you in: check_in_closed"]:::err
  ci -->|"ok, twice keeps the first time"| done(("EVT-H3: You checked in at time; host sees it in the guest list"))

  %% src: [id].tsx openDirections, only when the address is visible
  D -->|"EVT-H9: Directions"| plat{"Platform"}
  plat -->|"web"| gm["New tab: Google Maps search"]
  plat -->|"iPhone, no Google Maps or Waze"| am["Apple Maps"]
  plat -->|"iPhone with Google Maps or Waze"| choose["Get directions: Apple Maps, installed apps, Cancel"]
  plat -->|"Android, not a focus"| geo["System maps chooser"]
  am & choose & geo -->|"app won't open"| gm

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 5. The guest list

```mermaid
flowchart TD
  %% src: components/GuestList.tsx; get_guest_list returns everyone with notes to the host, Going and Maybe without notes to guests
  L(["Guest list row, host's guest bar, or the counts under a guest's answer"]) --> who{"Host?"}
  who -->|"no"| gview["EVT-H7: Who's going: In and Maybe, notes and check-ins hidden"]
  gview -->|"nobody yet"| ge["EVT-E26: Nobody's said they're going yet. Be the first"]:::err
  who -->|"yes"| hview["Guests: filter chips All, In, Maybe, Waiting, Can't go; track record, check-in, note"]
  hview -->|"nobody has joined"| he["EVT-E26: Nobody has opened your invite yet. Share the link"]:::err
  hview -->|"All filter and people asking"| ask["Asking to join: Let in or Decline, see invite.md section 3"]
  hview -->|"Remove on a row, then confirm"| rg[["remove_guest"]]:::sys
  hview -->|"Remove, then cancel"| hview
  rg -->|"not the host"| EVTE9["EVT-E9: 42501 Only the host can remove guests"]:::err
  rg -->|"other error"| EVTE21["EVT-E21: Could not remove guest, with the message"]:::err
  rg -->|"ok: they aren't told"| gone[["RSVP deleted; added to event_removed_guests"]]:::sys
  gone --> nojoin(("EVT-H4: They lose access and can't rejoin with the link: invite.md INV-E6"))

  %% src: HostTools onRemind runs the same remind as /remind
  H(["Host's tools"]) -->|"Remind"| rem["remind_unanswered: see chat.md CHAT-H6 and CHAT-E13"]
  H -->|"Invite"| inv["Invite people: invite.md section 5"]
  H -->|"Edit"| ed["Edit page: section 6"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. Host: edit and delete

```mermaid
flowchart TD
  %% src: app/event/edit/[id].tsx
  H(["Host taps Edit"]) --> E["Edit page: same EventForm as create, plus invite link limits"]
  E --> who{"Event loaded and I'm the host?"}
  who -->|"no: guest, stranger, or deleted"| EVTE10["EVT-E10: Event not found, Go home"]:::err
  who -->|"yes"| form["Form: see create.md for field checks, invite.md section 6 for link limits"]
  form -->|"Back"| backE0(("Event page, nothing saved"))
  form -->|"Save changes"| up[["Uploads new photos, then update_event with event, link limits"]]:::sys
  up -->|"photo upload fails"| EVTE11["EVT-E11: Photo upload failed, nothing saved"]:::err
  up -->|"0 rows updated: not the host"| EVTE12["EVT-E12: 42501 Only the host can edit this event"]:::err
  up -->|"bad link limit, e.g. uses over 10,000"| EVTE13["EVT-E13: whole edit rolls back"]:::err
  up -->|"any other refusal"| EVTE28["EVT-E28: Error alert; new uploads removed, old photos kept"]:::err
  up -->|"ok"| notif[["notify_event_change: time on a fixed event, place or name changed tells everyone not no or requested"]]:::sys
  notif --> rmimg[["Removes replaced photo files"]]:::sys
  rmimg --> backE(("EVT-H5: Back to the event"))

  %% src: edit/[id].tsx remove; block_event_delete_with_money trigger
  E -->|"Delete event"| pre[["Counts obligations owed, excuse_pending, paid or disputed"]]:::sys
  pre -->|"any"| EVTE14["EVT-E14: Can't delete this event. It has payments on it. Cancel its bills and collections first"]:::err
  pre -->|"none"| cf{"Confirm delete?"}
  cf -->|"cancel"| E
  cf -->|"Delete"| del[["delete_event: captures album paths and deletes event atomically"]]:::sys
  del -->|"trigger finds money that appeared since the count"| EVTE15["EVT-E15: has_money refused; event and files stay untouched"]:::err
  del -->|"other error"| EVTE16["EVT-E16: Could not delete event"]:::err
  del -->|"ok"| late[["remember_late_cancel: within 48 h of the start, or after it, with someone Going"]]:::sys
  late --> cancel[["event_cancelled to everyone not no or requested; RSVPs, chat, photo rows go with it"]]:::sys
  late -.->|"event already happened"| EVTE23["EVT-E23: Counted as called off late on the host's record"]:::err
  cancel --> files[["Returns album paths; former host keeps permission to clean this deleted album"]]:::sys
  files --> imgs[["Deletes album files, then cover and venue photos; cleanup failures ignored"]]:::sys
  imgs --> homeD(("EVT-H6: Home"))

  EVTE17["EVT-E17: Test mode plus a wya.test host skips the money block"]:::undecided
  del -.->|"wya-dev only"| EVTE17

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 7. In the background: notes and what others see

```mermaid
flowchart TD
  %% src: notify_rsvp_change, approve_join, approve_action, notify_event_change; remove_guest, decline_join, check_in and mute_host notify nobody
  A1(["Someone joins through the link"]) --> n1[["Host: joined, or join_requested on an approval link"]]:::sys
  A2(["Host or guest direct-invites from Invite people"]) --> n2[["Invited person: direct_invite; the host's joined note is skipped"]]:::sys
  A3(["Guest changes their answer"]) --> n3[["Host: rsvp with the new status; a note-only save sends nothing"]]:::sys
  A4(["Host lets someone in"]) --> n4[["Guest: join_approved"]]:::sys
  A5(["Host edits time, place or name"]) --> n5[["Everyone not no or requested: event_updated with what changed"]]:::sys
  A6(["Host deletes the event"]) --> n6[["Everyone not no or requested: event_cancelled"]]:::sys
  A7(["Host removes a guest, declines a request; guest checks in or mutes the host"]) --> n7(("Nobody is told"))
  n1 & n2 & n3 & n4 & n5 & n6 --> act(("Activity bell and badge: see the Home and Activity flows; email copies are queued but not sent: account.md"))

  %% src: [id].tsx has no Realtime on events or rsvps; only collections, chat and bills channels
  O(["Someone else has the page open"]) -.->|"RSVP, guest list or event edit by another person"| EVTE29["EVT-E29: Not live: shows at the next focus or reload"]:::err
  O -.->|"event deleted, or they were removed"| EVTE19["EVT-E19: The old page stays; actions then fail with raw errors"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 8. Host: Who came?

```mermaid
flowchart TD
  %% src: app/(tabs)/home.tsx (attendance item: hosted, started, nobody marked yet), components/NeedsYou.tsx
  NY(["Home, Needs you: Mark who came"]) -->|"Mark"| page["Event page"]
  P(["Host opens own event"]) --> page
  page --> win{"Started, and within 7 days of the start?"}
  %% src: lib/pledges.ts canMarkAttendance, app/event/[id].tsx markable
  win -->|"no: before the start or 7+ days after"| EVTE30["EVT-E30: No Who came? card or host tool"]
  win -->|"yes"| card["Who came? card and host tool: every Going guest ticked, check-in times shown"]
  %% src: components/pledges/AttendanceCard.tsx
  card --> any{"Anyone Going?"}
  any -->|"no"| EVTE31["EVT-E31: Card hidden"]
  any -->|"yes"| tick["Untick who didn't come"]
  tick -->|"Save, or Update if marked before"| ra[["record_attendance"]]:::sys
  ra -->|"not the host"| EVTE32["EVT-E32: 42501 Only the host can mark attendance"]:::err
  ra -->|"before the start or 7+ days after, e.g. page left open"| EVTE33["EVT-E33: Could not save, with the database's own words"]:::err
  ra -->|"ok"| mark[["Going guests get attended true or false and attendance_marked_at"]]:::sys
  mark --> eff[["Unticked guests drop out of is_going: no new photos, off new bills and splits"]]:::sys
  eff --> done(("Needs you item gone; marked-absent guests: photos.md PHO-E14, bills.md BILL-E35 and BILL-E36"))
  card -->|"re-tick someone and Update"| ra

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

The same function also writes no-show debts for pledges, which are switched off in the database; that branch isn't drawn.

## Platform differences

- **Directions:** web opens Google Maps in a new tab; iPhone offers Apple Maps plus Google Maps or Waze when installed (`Linking.canOpenURL`); Android hands a `geo:` link to the system (not a focus, #141).
- **Layout:** at 1024 px and wider the event sits under the desktop top bar (`WithTopBar` in `app/event/_layout.tsx`), the poster in a left column and title, answer, tabs and content on the right (`useLayout().isWide`). There are no back or share icons; sharing goes through Invite people, then Link. On the Chat tab the answer block is hidden. Phones keep one column with a sticky tab bar, the big poster only on Details, and a slim header on the other tabs.
- **Bills for declined guests:** `private.is_going` counts every RSVP except `requested` (and anyone marked absent), so a guest who said Can't go still sees the Money tab and is asked to claim. That is the 8.18 "bills for everyone" rule; see [bills.md](bills.md).
- **Confirmations** use `confirmAction` (`lib/alert.ts`), which works on both; `Alert.alert` is only used for the iPhone maps chooser.
- **Share icon:** iPhone opens the system share sheet; the web uses `navigator.share` or a copy prompt ([invite.md](invite.md) section 4).

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| EVT-H1 | Host opens their event | Everything, including notes and the address | `rls_check.py` ("host sees guests with their notes", "can read their invite code") |
| EVT-H2 | Guest answers I'm in, Maybe, Can't go | Status saved; host told; access follows | `rls_check.py` ("can change their answer", "host is notified when a guest changes their RSVP"); `tests/e2e/guest.spec.ts` (I'm in; Can't go removes the address, checked on the network) |
| EVT-H3 | Going guest checks in during the window | `checked_in_at` set once | `phase8/test_8_04_check_in.py` ("a Going guest checks in during the event", "checking in twice is fine (same time kept)") |
| EVT-H4 | Host removes a guest | Access gone; can't rejoin | `rls_check.py` ("host can remove a guest", "removed guest loses access to the event", "removed guest can't rejoin with the invite link") |
| EVT-H5 | Host edits time, place or name | Saved; guests told | `atomic_create.py` ("the host's edit saves"); `rls_check.py` ("guests are notified when the time changes") |
| EVT-H6 | Host deletes an event with no money | Deleted; guests told | `rls_check.py` ("host can delete their event", "guests are notified when an event is cancelled"); `event_delete_money.py` ("an event with no money can be deleted") |
| EVT-H7 | Guest opens Who's going | Going and Maybe only, no notes | `rls_check.py` ("guest sees who's going", "guest sees only Going/Maybe", "guest never sees anyone's notes", "declined: still sees who's going") |
| EVT-H8 | Save note without changing the answer | Note saved; host not notified | none |
| EVT-H9 | Directions | Maps app or Google Maps | none |
| EVT-H10 | Tabs, and `?tab=` links from Chats, Activity and bills | Opens on that tab; Money only for host and guests | `EventPage.test.tsx`, `navigation.spec.ts` |
| EVT-H11 | Desktop layout | Two columns under the top bar | none |
| EVT-H12 | Guest sees the host's record | "N happened · N called off late" once there is one | `test_8_05_track_records.py` ("a guest who shares an event with Hannah can see it", "a stranger can't") |
| EVT-E1 | Stranger or deleted event | "Event not found" | `rls_check.py` ("can't open the seed event by id") |
| EVT-E2 | Declined guest opens Photos | "Couldn't load the photos" (refused) | `tests/e2e/guest.spec.ts` ("a guest who says Can't go loses the address and the photos") |
| EVT-E3 | I'm in on a full event | "This event is full", Maybe still allowed | `test_8_01_invite_hardening.py` ("a full event refuses another 'I'm in' with event_full", "Maybe isn't capped") |
| EVT-E4 | RSVP update fails another way | Message shown | none |
| EVT-E5 | Mute fails | "Could not save" | none (`test_8_08_agent_actions.py` covers the happy path: "Jo mutes Hannah's direct invites") |
| EVT-E6 | Guest moves RSVP to another event or back to invited (API) | Refused | `rls_check.py` ("can't move their RSVP to another event", "can't set their status back to 'invited'") |
| EVT-E7 | Not Going calls `check_in` | 42501 | none found by name in `test_8_04` |
| EVT-E8 | Check in outside the window | `check_in_closed` | `test_8_04` ("checking in 5 hours early is refused") |
| EVT-E9 | Guest tries to remove someone | 42501 | `rls_check.py` ("a guest can't remove anyone") |
| EVT-E10 | Non-host opens the edit page | "Event not found" | none for the screen; `rls_check.py` ("can't edit the host's event") |
| EVT-E11 | Photo upload fails on save | Nothing saved | `app_logic.mjs` ("event photos: partial upload failure removes only this attempt’s uploads") |
| EVT-E12 | `update_event` by a non-host | 42501, nothing changes | `atomic_create.py` ("only the host can edit") |
| EVT-E13 | Bad invite limit on save | Whole edit rolls back | `atomic_create.py` ("a failed edit changes nothing") |
| EVT-E14 | Delete with owed, reported or confirmed money | Screen refuses before touching files | none for the screen; database half in `event_delete_money.py` ("an event with an outstanding debt can't be deleted") |
| EVT-E15 | Money appears between the count and the delete | Trigger refuses; event and files stay untouched (#231) | `event_delete_money.py` ("a delete racing with money is refused", "a refused delete preserves guest album files") |
| EVT-E16 | Delete fails another way | "Could not delete event" | none |
| EVT-E17 | Test-mode host on `wya-dev` | Money block skipped | none for the exemption (`event_delete_money.py` runs on the local stack) |
| EVT-E18 | Network failure on first load | "Couldn't load this event" with Try again, not "Event not found" | `tests/components/event/EventPage.test.tsx` |
| EVT-E19 | Event deleted or viewer removed while the page is open | Old page stays until reopened | none |
| EVT-E20 | Removed guest opens the event | "Event not found" | `rls_check.py` ("removed guest loses access to the event") |
| EVT-E21 | `remove_guest` fails another way | "Could not remove guest" | none |
| EVT-E22 | Open event: I'm here near the earliest candidate time | Button shows and check-in is accepted before any time is picked | none |
| EVT-E23 | Host deletes a past event that had Going guests | Counted as called off late | none (`test_8_05` covers within 48 h, 3 days ahead, and nobody going) |
| EVT-E24 | Guest changes answer after the event | Allowed; host notified | none |
| EVT-E25 | Invited or declined guest opens Chat | "Chat is for people who are coming" | `rls_check.py` ("can't read the chat before answering Going/Maybe", "an invited (unanswered) guest doesn't get the chat") |
| EVT-E26 | Guest list empty | Empty text for host or guest | none |
| EVT-E27 | Mute confirmation points to a setting under You | No such setting exists | none |
| EVT-E28 | `update_event` refused another way | "Error"; new uploads removed, old photos kept | `app_logic.mjs` ("event photos: a refused save removes new uploads, never existing photos") |
| EVT-E29 | Another person's change while the page is open | Shows at the next focus or reload | none |
| EVT-H13 | Host marks who came within 7 days of the start | Unticked guests marked absent; Needs you item gone | `phase8/test_8_04_check_in.py` ("the host can still mark a checked-in guest absent (a check-in is a claim)") |
| EVT-E30 | Host opens the event before the start or 7+ days after | No Who came? card | none |
| EVT-E31 | Nobody is Going | Card hidden | none |
| EVT-E32 | Someone other than the host calls `record_attendance` | 42501 | `rls_check.py` ("only the host marks attendance") |
| EVT-E33 | Save after the window closes (page left open) | "Could not save" with "Attendance can only be marked within 7 days of the event."; technical failures get plain words (`friendlyError`) | `tests/components/event/AttendanceCard.test.tsx` |
