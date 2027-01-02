# Event page and RSVP

What each kind of person sees and can do on `/event/<id>`: the host, a guest who is Going, Maybe, invited (not answered), declined, asking to join, someone not on the event, and a signed-out visitor. Also how you get to Chat, Money and Photos (rows that open full pages on a phone, tabs in the top bar on a laptop), the RSVP answer, money, directions, the guest list, removing guests, and Manage: who can get in, editing and deleting the event (including the block on deleting an event with money on it).

Sources: `src/app/event/_layout.tsx` (stack inside `WithTopBar`), `src/app/event/[id].tsx` (which pages and layout you get, `remind`, `goBack`), `src/hooks/useEventPage.ts` (loading, the `collections:<id>` channel, answering), `src/hooks/useEventChat.ts`, `src/components/nav/AppTabBar.tsx` (`EventTopBar`), `src/components/event/` (`EventRows`, `FullPage`, `FloatingButton`, `EventPoster`, `RsvpBar`, `DetailsTab`, `useMoneyRows`, `WhosGoing`, `GuestSheet`, `EventMenu`, `ChatTab`, `MoneyTab` with the `bills:<id>` channel, `PhotosTab`, `HostTools` with `JoinRequests`, `eventLinks`), `src/components/GuestList.tsx`, `src/app/event/manage/[id].tsx` (`saveEvent`, `saveLink`, `remove`), `src/app/event/edit/[id].tsx` (`save`), `src/app/_layout.tsx` (signed-out redirect), `src/lib/events.ts` (`EVENT_COLUMNS`, `withAddresses`), `src/lib/inviteAccess.ts`, `src/lib/album.ts` (`deleteEvent`), `src/lib/eventPhotos.ts` (`deleteEventPhotos`), `src/lib/collections.ts` (`isLive`). Database: `events` select policy, `can_chat` (`20261010000200_access_control.sql`), `is_event_guest`, `rsvp_capacity`, `rsvp_join_guard` (`20261017000100_invite_hardening.sql`), `get_event_addresses`, `can_view_photos`, `can_invite`, `get_invite_code` (`20261207000300_declined_and_phone.sql`), `get_guest_list`, `remove_guest` (`20261010000300_guest_list.sql`), the `link_declines` host delete policy (`20261219120000_link_declines.sql`), `set_invite_limits`, `notify_rsvp_change`, `mute_host`, `unmute_host`, the `host_mutes` select policy (`20261017000800_agent_actions.sql`), `remember_late_cancel` (`20261017000500_track_records.sql`), `update_event` (`20261207000400_atomic_create.sql`), `notify_event_change` (`20261017000700_open_events.sql`), `block_event_delete_with_money`, `event_delete_block` (`20270101000300_keep_dispute_history.sql`), `delete_event` and album permissions (`20261210071230_event_delete_before_files.sql`).

Drawn elsewhere and only linked here: the chat ([chat.md](chat.md)), the Money tab ([bills.md](bills.md)), the Photos tab ([photos.md](photos.md)), the collection card and Ask for money ([collections.md](collections.md)), finding a time on open events and the form's field checks ([create.md](create.md)), the invite link and Invite people ([invite.md](invite.md)).

Legend: [README](README.md#how-to-read-these). Pledges and no-show fines are switched off and left out (`AGENTS.md`). Who came?, I'm here and the host's record line were removed with the redesign (#318, decision 15); their database functions and tests remain.

## Who sees what: role by event state

Any signed-in account counts the same, including a code-only guest with no password.

| Role | Reaches the page | Answer | Address and Directions | Chat tab | Money tab | Photos tab | Guest list | Invite sharing | Deposit (Ask for money) | Manage, edit, delete |
|---|---|---|---|---|---|---|---|---|---|---|
| Signed out | No: Login, then back (`returnTo`) | | | | | | | | | |
| Stranger, removed guest | No: "Event not found" (EVT-E1, EVT-E20) | | | | | | | | | |
| Requested (asking to join) | No: "Waiting to be let in" ([INV-E28](invite.md)) | | | | | | | | | |
| Host | Yes | HostTools: Invite, Remind, Manage, Who's coming counts, a card per request | Yes | Yes | Yes | View and add | Who's coming: everyone, with notes, Asked to join, Remind, Remove | Always, through the Invite tool | Yes, one live at a time | Yes |
| Going (`yes`) | Yes | Status line with Change | Yes | Yes | Yes | View and add | Going and Maybe, no notes | If the host allows re-sharing | No (bills only) | No ("Event not found" on Manage and edit) |
| Maybe | Yes | Status line with Change | Yes | Yes | Yes | View only | Going and Maybe | If allowed | No | No |
| Invited (not answered) | Yes | Three buttons: I'm in, Maybe, Can't go | Yes | Locked: "Chat is for people who are coming" | Yes | View only | Going and Maybe | If allowed (#236) | No | No |
| Declined (`no`) | Yes | Status line with Change | No: "Address is for people who are coming", venue name only | Locked | Only what they paid or owe (#518) | No tab (EVT-E2) | Going and Maybe | Never | No | No |

| Event state | What changes on the page |
|---|---|
| Fixed | The poster gives the date, start and end; time changes notify guests |
| Open (Time TBD) | The poster says "Time TBD"; the find-a-time card for the host and anyone with an RSVP row ([create.md](create.md)); moving the date sends no note |
| Upcoming | Everything above |
| Past | Once it starts, Going stays and Maybe can only become Going; once it's over no answer changes, but someone who never answered still can (EVT-E24); album adding closes 30 days after the start ([photos.md](photos.md)); Manage, edit and delete still allowed; deleting with Going guests counts as called off late (EVT-E23) |
| Full (`max_guests` reached) | Guests not Going see "It's full. You can still say Maybe"; I'm in refused (EVT-E3); the host's counts show "Full at N"; the invite link says full ([INV-E5](invite.md)) |
| Has money (owed, reported, confirmed or disputed debts) | The page looks the same; Delete is refused (EVT-E14, EVT-E15) |
| Has a collection | A Pay row with the venue (the organiser sees the collection card), unless cancelled ([collections.md](collections.md)); asking happens on the Money page |
| Deleted | "Event not found" on the next open; a page already open stays until it's reopened (EVT-E19) |

## 1. Opening the page

```mermaid
flowchart TD
  %% src: src/app/_layout.tsx sends signed-out visitors on event/* to Login with returnTo
  O(["Opens /event/id: Home, Chats, Activity, Photos tab, invite link, typed URL"]) --> s{"Signed in?"}
  s -->|"no"| login(("Login, returnTo this event: see auth.md"))
  s -->|"yes"| load[["Parallel: events row with EVENT_COLUMNS, get_guest_list, own rsvps row, get_invite_code; then get_event_addresses and the host's profile"]]:::sys
  %% src: [id].tsx, a null events row covers deleted, not invited, removed, requested, and a failed request
  load -->|"no event row: RLS hides it, or deleted"| EVTE1["EVT-E1: Event not found. It may have been deleted, or you haven't been invited. Go home"]:::err
  load -->|"removed guest: row deleted, RLS hides the event"| EVTE20["EVT-E20: Same Event not found"]:::err
  load -->|"status requested: is_event_guest excludes it"| INVE28["invite.md INV-E28: Waiting to be let in. Go home"]
  load -->|"the event read fails, e.g. offline"| EVTE18["EVT-E18: Couldn't load this event, with Try again"]:::err
  load -->|"event row"| role{"Who am I here?"}

  role -->|"host_id is me"| host["Host: HostTools, request cards, address, chat, money, photos, Manage"]
  role -->|"status yes"| going["Going: status line, address, chat, money, add photos"]
  role -->|"status maybe"| maybe["Maybe: status line, address, chat, money, view photos"]
  role -->|"status invited"| invited["Invited: answer buttons, address, money, view photos; chat locked"]
  role -->|"status no"| declined["Declined: status line, who's going, money with only what they paid or owe; no address, chat, photos or invite"]

  %% src: get_event_addresses excludes requested and no
  going & maybe & invited --> addr[["get_event_addresses returns the address: Directions button"]]:::sys
  declined --> noaddr["Address is for people who are coming, venue name only"]
  %% src: EventChat canChat = host or yes or maybe; policies use private.can_chat
  invited & declined --> EVTE25["EVT-E25: Chat: Chat is for people who are coming. Say I'm in or Maybe"]:::err
  %% src: can_view_photos excludes requested and no
  declined --> EVTE2["EVT-E2: No Photos row or tab; an old ?tab=photos link opens the event; get_album refuses with 42501"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Layout: Chat, Money and Photos

```mermaid
flowchart TD
  %% src: src/app/event/[id].tsx tabFrom and the page a person may not see
  T(["Event page loaded"]) --> init{"?tab in the link"}
  init -->|"chat, from Chats"| chatT
  init -->|"photos, from Activity"| may{"May see photos?"}
  init -->|"bills or money"| billT
  init -->|"none or anything else"| detT
  may -->|"yes"| photoT
  may -->|"declined or asking to join"| detT

  detT["EVT-H10: The event: the photo if there is one, title and date, host tools or your answer, who's coming, place and money asked, host's note, venue photos. A phone adds a row each for Chat, Money and Photos, with one line about what's inside"] -->|"Chat row or tab"| chatT["Chat: see chat.md"]
  detT -->|"Money, shown to host and any guest"| billT["Money: see bills.md. One button, Ask for money, for the host or someone going"]
  detT -->|"Photos, not for declined"| photoT["Photos: see photos.md"]
  chatT & billT & photoT -->|"phone: the back arrow or the name pill"| detT
  detT -->|"tap a venue photo"| lb["Full-screen viewer, swipe"]
  detT -->|"who's going card, or the host's Who's coming card"| gl["Guest sheet: section 5"]
  detT -->|"Pay on your share"| pay["Pay page: pay.md"]
  detT -->|"collection row or card, unless cancelled"| cc["Collection: collections.md"]
  detT -->|"Back"| back{"Anything to go back to?"}
  back -->|"yes"| prev(("Previous screen"))
  back -->|"no, opened from a link"| homeB(("Home"))

  detT -->|"•••, guests only"| menu["EVT-H14: Share invite, Invite people, Stop direct invites: section 3"]

  %% src: [id].tsx isWide branch
  T --> wide{"Window 1024 px or wider?"}
  wide -->|"yes"| desk["EVT-H11: Desktop: the event stays on the left (photo, title, host tools or answer, who's coming). The top bar becomes the event's: Home, Details, Chat, Money, Photos, •••, bell, you. The tabs change the right side only"]
  wide -->|"no"| phone["Phone: no tabs. Chat, Money and Photos slide up over the event as full pages; swipe-back is off while one is open. The floating back arrow and ••• slide away as you scroll down, never under VoiceOver"]

  %% src: useEventPage useFocusEffect and collections channel; MoneyTab bills channel
  T -.->|"page comes back into focus"| refetch[["Reloads the event, guest list, RSVP, code and collection"]]:::sys
  T -.->|"a collection on this event starts or changes"| live[["collections Realtime: the row appears or updates"]]:::sys

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

On a phone, Chat, Money and Photos are not addresses of their own: the browser's back button leaves the event from one of them.

## 3. Answering: I'm in, Maybe, Can't go

```mermaid
flowchart TD
  %% src: src/components/event/RsvpBar.tsx, src/hooks/useEventPage.ts answer
  G(["Guest with an RSVP row"]) --> new{"In or maybe, for a date that has since moved a day, or an hour or more, and not started?"}
  new -->|"yes"| ask["EVT-H16: The date changed, with the new and old date: Still in, Maybe or Can't go"]
  ask --> upd
  new -->|"no"| line{"Answered already?"}
  line -->|"yes"| st["Status line: You're in, a maybe, or can't make it"]
  st -->|"Change, gone from the start if Going, and for everyone once it's over (EVT-E24)"| pick
  line -->|"no, invited"| pick{"I'm in, Maybe or Can't go"}
  pick --> upd
  st -->|"EVT-H8: Add or edit a note for the host, then Save note: same status, new note"| upd
  upd[["rsvps update status and additional_details, column grant allows only these two"]]:::sys
  upd --> cap{"rsvp_capacity: changing to yes and max_guests set?"}
  cap -->|"Going count already at max_guests"| EVTE3["EVT-E3: This event is full. You can still say Maybe"]:::err
  EVTE3 -->|"page reloads"| G
  cap -->|"room, or not yes"| ok[["Saved"]]:::sys
  upd -->|"other error, e.g. offline"| EVTE4["EVT-E4: Could not update RSVP, with the message"]:::err
  ok --> forget[["rsvp_answers_date: answered_for is cleared, unless only the note changed"]]:::sys
  ok --> trig[["notify_rsvp_change: host gets rsvp in Activity only when the status changes"]]:::sys
  ok --> first{"First time to yes?"}
  first -->|"yes"| conf["Confetti and haptic"]
  first -->|"no"| quiet["Page reloads quietly"]
  conf --> reload(("EVT-H2: One status line; address, chat, photos and sharing follow the new status"))
  quiet --> reload

  %% src: RsvpBar spotsLeft line, shown while not Going
  G -.->|"max_guests set and not Going, unless answered and over"| spots["Line: N spots left, or It's full"]

  %% src: src/components/event/EventMenu.tsx
  G -->|"•••"| menu{"Already muted this host?"}
  menu -->|"no: Stop direct invites, then confirm"| mute[["mute_host"]]:::sys
  menu -->|"yes: Let the host invite me again"| unmute[["unmute_host"]]:::sys
  mute & unmute -->|"error"| EVTE5["EVT-E5: Could not save"]:::err
  mute -->|"ok"| muted(("Direct invites skip you as can't be invited right now; links still work; host isn't told"))
  unmute -->|"ok"| EVTE27(("EVT-E27: The host can invite you directly again"))

  EVTE6["EVT-E6: Guest moving own RSVP to another event or back to invited"]:::err
  upd -.->|"API only"| EVTE6
  %% src: rsvp_answer_closes; isAnswerFixed in src/lib/events.ts
  EVTE24["EVT-E24: This event has started, so you can't back out now; or, This event is over, so your answer can't change. A first answer and a note still save"]:::err
  upd -->|"backing out once it has started, or any change once it's over"| EVTE24

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Directions

```mermaid
flowchart TD
  %% src: src/components/event/eventLinks.ts openDirections, only when the address is visible
  D(["Place row, with an address"]) -->|"EVT-H9: Directions"| plat{"Platform"}
  plat -->|"web"| gm["New tab: Google Maps search"]
  plat -->|"iPhone, no Google Maps or Waze"| am["Apple Maps"]
  plat -->|"iPhone with Google Maps or Waze"| choose["Get directions: Apple Maps, installed apps, Cancel"]
  plat -->|"Android, not a focus"| geo["System maps chooser"]
  am & choose & geo -->|"app won't open"| gm
```

## 5. The guest list

```mermaid
flowchart TD
  %% src: src/components/GuestList.tsx; get_guest_list returns everyone with notes to the host, Going and Maybe without notes to guests
  L(["The who's going row, or the host's Who's coming counts"]) --> who{"Host?"}
  who -->|"no"| gview["EVT-H7: Who's going: In and Maybe, notes hidden"]
  gview -->|"nobody yet"| ge["EVT-E26: Nobody's said they're going yet. Be the first"]:::err
  who -->|"yes"| hview["Who's coming: chips All, In, Maybe, Waiting, Can't; notes under names; no-account declines marked"]
  hview -->|"nobody has joined"| he["EVT-E26: Nobody has opened your invite yet. Share the link"]:::err
  hview -->|"All filter and people asking"| ask["Asked to join: Let in or Decline, see invite.md section 3"]
  hview -->|"Remind N, the Waiting and Maybe count"| rem
  hview -->|"•••, Remove from event, then confirm"| rg[["remove_guest"]]:::sys
  hview & gview -->|"•••: report, hide, and for the host chat or photos"| safe(("chat.md section 10"))
  hview -->|"Remove, then cancel"| hview
  hview -->|"Remove on a no-account row, then confirm"| rd[["Deletes the link_declines row"]]:::sys
  rd -->|"error"| EVTE40["EVT-E40: Could not remove answer"]:::err
  rd -->|"ok"| hview
  rg -->|"not the host"| EVTE9["EVT-E9: 42501 Only the host can remove guests"]:::err
  rg -->|"other error"| EVTE21["EVT-E21: Could not remove guest, with the message"]:::err
  rg -->|"ok: they aren't told"| gone[["RSVP deleted; added to event_removed_guests"]]:::sys
  gone --> nojoin(("EVT-H4: They lose access and can't rejoin with the link: invite.md INV-E6"))

  %% src: HostTools onRemind, src/app/event/[id].tsx remind
  H(["Host's tools"]) -->|"Remind"| rem["remind_unanswered: CHAT-H6, a second time within 12 h says Already reminded (CHAT-E13)"]
  H -->|"someone hasn't answered a new date"| nd["EVT-H17: 5 haven't answered the new date, 3 of 8 have"]
  nd -->|"Remind 5"| rnd["remind_new_date: only them, and a second time within 12 h says Already reminded"]
  H -->|"Invite"| inv["Invite people: invite.md section 5"]
  H -->|"Manage"| mg["Manage page: section 6"]
  H -->|"Let in or Decline on a request card"| ask

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. Host: Manage, edit and delete

```mermaid
flowchart TD
  %% src: src/app/event/manage/[id].tsx, src/app/event/edit/[id].tsx
  H(["Host taps Manage"]) --> M["Manage: details row, Who can get in, Money, Delete event"]
  M -->|"not the host, or deleted"| EVTE10["EVT-E10: Event not found, Go home"]:::err
  M -->|"the read fails"| EVTE41["EVT-E41: Couldn't load this event, Try again"]:::err
  M -->|"Guest limit, Link uses, expiry or a switch"| set[["events update, or set_invite_limits: saved one at a time, see invite.md section 6"]]:::sys
  set -->|"error"| EVTE42["EVT-E42: Could not save; the saved value comes back"]:::err
  set -->|"ok"| M
  M -->|"Collect money before booking: the collection, or Ask for money when there is none"| col(("Collection: collections.md"))
  M -->|"details row, or an old /event/edit/id link"| E["Edit page: the details form from create.md"]
  E -->|"not the host, or deleted"| EVTE10
  E -->|"Back"| M
  E -->|"Save changes"| nd{"Another day, or an hour or more, with someone to tell?"}
  nd -->|"yes"| mv{"EVT-H15: Move it to Sat 20 Feb?"}
  mv -->|"Cancel"| E
  mv -->|"Move it"| up
  nd -->|"no"| up[["Uploads new photos, then update_event with the event and the link settings as saved"]]:::sys
  up -->|"photo upload fails"| EVTE11["EVT-E11: Photo upload failed, nothing saved"]:::err
  up -->|"0 rows updated: not the host"| EVTE12["EVT-E12: 42501 Only the host can edit this event"]:::err
  up -->|"any other refusal"| EVTE28["EVT-E28: Error alert; new uploads removed, old photos kept"]:::err
  up -->|"ok"| notif[["notify_event_change: time on a fixed event, place or name changed tells everyone not no or requested; a new start tells no too"]]:::sys
  notif --> rmimg[["Removes replaced photo files"]]:::sys
  rmimg --> backE(("EVT-H5: Back"))

  %% src: manage/[id].tsx remove; block_event_delete_with_money trigger
  M -->|"Delete event"| pre[["event_delete_block: money on it, or ever disputed"]]:::sys
  pre -->|"money"| EVTE14["EVT-E14: Can't delete this event. It has payments on it. Cancel its bills and collections first"]:::err
  pre -->|"disputed"| EVTE43["EVT-E43: Can't delete this event. A payment on it was once marked as not received"]:::err
  pre -->|"none"| cf{"Confirm delete?"}
  cf -->|"cancel"| M
  cf -->|"Delete"| del[["delete_event: captures album paths and deletes event atomically"]]:::sys
  del -->|"trigger finds money or a dispute that appeared since the count"| EVTE15["EVT-E15: has_money refused; event and files stay untouched"]:::err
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
  %% src: notify_rsvp_change, approve_join, approve_action, notify_event_change; remove_guest, decline_join and mute_host notify nobody
  A1(["Someone joins through the link"]) --> n1[["Host: joined, or join_requested on an approval link"]]:::sys
  A2(["Host or guest direct-invites from Invite people"]) --> n2[["Invited person: direct_invite; the host's joined note is skipped"]]:::sys
  A3(["Guest changes their answer"]) --> n3[["Host: rsvp with the new status; a note-only save sends nothing"]]:::sys
  A4(["Host lets someone in"]) --> n4[["Guest: join_approved"]]:::sys
  A5(["Host edits time, place or name"]) --> n5[["Everyone not no or requested: event_updated with what changed. A new start: no too, with both dates"]]:::sys
  A6(["Host deletes the event"]) --> n6[["Everyone not no or requested: event_cancelled"]]:::sys
  A7(["Host removes a guest, declines a request; guest mutes the host"]) --> n7(("Nobody is told"))
  n1 & n2 & n3 & n4 & n5 & n6 --> act(("Activity bell and badge: see the Home and Activity flows; email copies are queued but not sent: account.md"))

  %% src: [id].tsx has no Realtime on events or rsvps; only collections, chat and bills channels
  O(["Someone else has the page open"]) -.->|"RSVP, guest list or event edit by another person"| EVTE29["EVT-E29: Not live: shows at the next focus or reload"]:::err
  O -.->|"event deleted, or they were removed"| EVTE19["EVT-E19: The old page stays; actions then fail with raw errors"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Directions:** web opens Google Maps in a new tab; iPhone offers Apple Maps plus Google Maps or Waze when installed (`Linking.canOpenURL`); Android hands a `geo:` link to the system (not a focus, #141).
- **Layout:** at 1024 px and wider the event is two columns, at most 1160 px: the event on the left, and Details, Chat, Money or Photos on the right, picked in the top bar (`EventTopBar`; edit and Manage keep the normal bar). Phones are one column with a floating back arrow bottom left, and Chat, Money and Photos are full pages that slide up over it.
- **Bills for declined guests:** `private.is_going` counts every RSVP except `requested` (and anyone marked absent), and Can't go, so a declined guest isn't asked to claim a bill and can't see or claim from it (#518). They keep a bill they paid, and any debt they already had; see [bills.md](bills.md).
- **Confirmations** use `confirmAction` (`src/lib/alert.ts`), which works on both; `Alert.alert` is only used for the iPhone maps chooser.
- **Share invite** (in the ••• menu, guests only; the host uses Invite): iPhone opens the system share sheet; the web uses `navigator.share` or a copy prompt ([invite.md](invite.md) section 4).

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| EVT-H1 | Host opens their event | Everything, including notes and the address | `rls_check.py` ("host sees guests with their notes", "can read their invite code") |
| EVT-H2 | Guest answers I'm in, Maybe, Can't go | One status line; host told; access follows | `rls_check.py` ("can change their answer", "host is notified when a guest changes their RSVP"); `RsvpBar.test.tsx`; `tests/e2e/guest.spec.ts` (I'm in; status line, address and Pay row; Can't go removes the address, checked on the network) |
| EVT-H4 | Host removes a guest | Access gone; can't rejoin | `rls_check.py` ("host can remove a guest", "removed guest loses access to the event", "removed guest can't rejoin with the invite link"); `EventPage.test.tsx`. Their debts and payment history stay: `event_delete_money.py` ("a removed guest's confirmed payment and its history stay, for both of them") |
| EVT-H5 | Host edits time, place or name | Saved; guests told | `atomic_create.py` ("the host's edit saves"); `rls_check.py` ("guests are notified when the time changes") |
| EVT-H6 | Host deletes an event with no money | Deleted; guests told | `rls_check.py` ("host can delete their event", "guests are notified when an event is cancelled"); `event_delete_money.py` ("an event with no money can be deleted") |
| EVT-H7 | Guest opens Who's going | Going and Maybe only, no notes | `rls_check.py` ("guest sees who's going", "guest sees only Going/Maybe", "guest never sees anyone's notes", "declined: still sees who's going") |
| EVT-H8 | Save note without changing the answer | Note saved; host not notified | `EventPage.test.tsx` |
| EVT-H9 | Directions | Maps app or Google Maps | none |
| EVT-H10 | Chat, Money and Photos, and `?tab=` links from Chats, Activity and bills | Opens that page or tab; Money only for host and guests | `EventPage.test.tsx`, `navigation.spec.ts` |
| EVT-H11 | Desktop layout | The event on the left; one top bar that becomes the event's | `EventPage.test.tsx` (one ••• menu), `AppTabBar.test.tsx` |
| EVT-E1 | Stranger or deleted event | "Event not found" | `rls_check.py` ("can't open the seed event by id") |
| EVT-E2 | Declined guest and photos | No Photos row or tab, also from a `?tab=photos` link; the database refuses | `EventPage.test.tsx`; `tests/e2e/guest.spec.ts` |
| EVT-E3 | I'm in on a full event | "This event is full", Maybe still allowed | `test_8_01_invite_hardening.py` ("a full event refuses another 'I'm in' with event_full", "Maybe isn't capped") |
| EVT-E4 | RSVP update fails another way | Message shown | none |
| EVT-E5 | Mute or unmute fails | "Could not save" | `EventPage.test.tsx` |
| EVT-E6 | Guest moves RSVP to another event or back to invited (API) | Refused | `rls_check.py` ("can't move their RSVP to another event", "can't set their status back to 'invited'") |
| EVT-E9 | Guest tries to remove someone | 42501 | `rls_check.py` ("a guest can't remove anyone") |
| EVT-E10 | Non-host opens Manage or edit, or a mistyped link to the event or Manage | "Event not found" with Go home | `tests/components/event/Manage.test.tsx`; `rls_check.py` ("can't edit the host's event") |
| EVT-E11 | Photo upload fails on save | Nothing saved | `app_logic.mjs` ("event photos: partial upload failure removes only this attempt’s uploads") |
| EVT-E12 | `update_event` by a non-host | 42501, nothing changes | `atomic_create.py` ("only the host can edit") |
| EVT-E13 | Bad invite limit on save | Manage won't save it; `update_event` rolls the whole edit back | `Manage.test.tsx`; `atomic_create.py` ("a failed edit changes nothing") |
| EVT-E14 | Delete with owed, reported or confirmed money | Manage refuses before touching files | `Manage.test.tsx`; `tests/e2e/money.spec.ts`; `event_delete_money.py` ("an event with an outstanding debt can't be deleted") |
| EVT-E15 | Money appears between the count and the delete | Trigger refuses; event and files stay untouched (#231) | `event_delete_money.py` ("a delete racing with money is refused", "a refused delete preserves guest album files") |
| EVT-E16 | Delete fails another way | "Could not delete event" | `Manage.test.tsx` |
| EVT-E17 | Test-mode host on `wya-dev` | Money block skipped | none for the exemption (`event_delete_money.py` runs on the local stack) |
| EVT-E18 | Network failure on first load | "Couldn't load this event" with Try again, not "Event not found" | `tests/components/event/EventPage.test.tsx` |
| EVT-E19 | Event deleted or viewer removed while the page is open | Old page stays until reopened | none |
| EVT-E20 | Removed guest opens the event | "Event not found" | `rls_check.py` ("removed guest loses access to the event") |
| EVT-E21 | `remove_guest` fails another way | "Could not remove guest" | `EventPage.test.tsx` |
| EVT-E23 | Host deletes a past event that had Going guests | Counted as called off late. Kept (agreed 2026-12-31) | none (`test_8_05` covers within 48 h, 3 days ahead, and nobody going) |
| EVT-E24 | Guest backs out once the event has started, or changes an answer once it's over (its end, or 6 hours after the start; never while the time is open) | From the start, Going can't change and Maybe can only become Going, so nobody backs out of sharing the cost (`event_started`). Once over, nothing changes (`event_over`). No Change on the page for a fixed answer, and the host isn't told. Someone who never answered still can, once; a note still saves. Joining a collection still makes them Going (ROLE-D2) (#519) | `rls_check.py` ("…and Going can't become no", "…but can't change it to no (event_over)", "someone who never answered can answer once after the event"); `test_s1_1_collections.py` ("a declined guest who joins it after the event becomes Going"); `RsvpBar.test.tsx`; `unit_events.mjs` |
| EVT-E25 | Invited or declined guest opens Chat | "Chat is for people who are coming" | `rls_check.py` ("can't read the chat before answering Going/Maybe", "an invited (unanswered) guest doesn't get the chat") |
| EVT-E26 | Guest list empty | Empty text for host or guest | none |
| EVT-E27 | Undo stopping direct invites, from ••• | `unmute_host`; the host can invite them again | `EventPage.test.tsx` |
| EVT-E28 | `update_event` refused another way | "Error"; new uploads removed, old photos kept | `app_logic.mjs` ("event photos: a refused save removes new uploads, never existing photos") |
| EVT-E29 | Another person's change while the page is open | Shows at the next focus or reload | none |
| EVT-H14 | The ••• menu | Share invite, Invite people and muting, each only when allowed | `EventPage.test.tsx` |
| EVT-H15 | Host saves another day, or a start an hour or more away | Asked first, with how many people get told and how many are asked again. Cancel saves nothing. A smaller change, or nobody to tell, saves straight away | `EditEvent.test.tsx` ("a new date"), `EventForm.test.tsx` ("saying no to the new date saves nothing…"); `tests/e2e/date-change.spec.ts` |
| EVT-H16 | A guest who said in or maybe opens an event that has moved | A card in place of "You're in" gives both dates and asks again. They keep their answer until they give one; several moves ask once, from the date they answered for. Can't go, after paying a deposit, says that doesn't ask for it back | `RsvpBar.test.tsx`, `EventPage.test.tsx` ("can't go after paying"), `unit_events.mjs`, `rls_check.py` ("after a move, a Going answer is still for the old date"), `tests/e2e/date-change.spec.ts` |
| EVT-H17 | The host opens an event whose date moved | A line under the counts says how many haven't answered the new date, and how many have. Remind tells only them, once in 12 hours. The line goes once everyone has answered, or the event starts | `HostTools.test.tsx` ("after a date change"), `EventPage.test.tsx` ("a new date: Remind"), `unit_events.mjs`, `rls_check.py` ("the host reminds only who still has to answer"), `tests/e2e/date-change.spec.ts` |
| EVT-H18 | Host closes Edit event | Nothing changed, or just saved: it closes. Otherwise "Discard changes?", and Cancel keeps the form. On a phone the swipe back is off while there are changes | `EventForm.test.tsx` ("closing the edit page"), `EditEvent.test.tsx` ("swipe back"), `tests/e2e/event-pages.spec.ts` |
| EVT-E40 | Removing a no-account answer fails | "Could not remove answer" | none |
| EVT-E41 | Manage can't load | "Couldn't load this event" with Try again | none |
| EVT-E42 | A Manage setting fails to save | "Could not save"; the saved value comes back | `Manage.test.tsx` |
| EVT-E43 | Delete after any payment on the event was ever disputed, even once everything is cancelled | Manage says why before asking; the database refuses too | `Manage.test.tsx`; `event_delete_money.py` ("a disputed payment keeps the event after the bill is cancelled", "...and the app is told why") |
