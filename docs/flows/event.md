# Event page and RSVP

What each kind of person sees and can do on `/event/<id>`: the host, a guest who is Going, Maybe, invited (not answered), declined, asking to join, and someone not on the event. Also the RSVP answer, "I'm here", removing guests, and editing or deleting the event (including the block on deleting an event with money on it).

Sources: `app/event/[id].tsx` (`fetchEvent`, `handleRsvp`, `checkIn`, `removeGuest`, `muteHost`, `openDirections`), `components/event/RsvpBar.tsx`, `components/event/HostTools.tsx`, `components/GuestList.tsx`, `app/event/edit/[id].tsx` (`save`, `remove`), `lib/events.ts` (`withAddresses`), `lib/pledges.ts` (`canCheckIn`). Database: `get_event_addresses`, `can_view_photos`, `can_invite` (`20261207000300_declined_and_phone.sql`), `can_chat` (`20261010000200_access_control.sql`), `rsvp_capacity` (`20261017000100_invite_hardening.sql`), `check_in` (`20261017000400_check_in.sql`), `remove_guest` (`20261010000300_guest_list.sql`), `notify_rsvp_change`, `mute_host` (`20261017000800_agent_actions.sql`), `update_event` (`20261207000400_atomic_create.sql`), `notify_event_change` (`20261017000700_open_events.sql`), `block_event_delete_with_money` (`20261209000500_event_delete_keeps_money.sql`), `delete_event` (`20261210072605_reserve_deleted_event_ids.sql`; album permissions in `20261210071230_event_delete_before_files.sql`).

Legend: [README](README.md#how-to-read-these). Pledges, attendance marking and no-show fines are switched off and left out (`AGENTS.md`).

## 1. Who sees what

```mermaid
flowchart TD
  %% src: app/_layout.tsx sends signed-out visitors to Login with returnTo
  O(["Opens /event/id"]) --> s{"Signed in?"}
  s -->|"no"| login(("Login, returnTo this event: see auth.md"))
  s -->|"yes"| load[["Parallel: events row with EVENT_COLUMNS, get_guest_list, own rsvps row, get_invite_code"]]:::sys
  %% src: [id].tsx, a null events row covers deleted and not invited alike
  load -->|"no event row: RLS hides it, or deleted"| EVTE1["EVT-E1: Event not found. It may have been deleted, or you haven't been invited"]:::err
  load -->|"event row"| role{"Who am I here?"}

  role -->|"host_id is me"| host["Host: HostTools, full guest list with notes, address, chat, bills, photos, edit"]
  role -->|"status yes"| going["Going: RsvpBar, address, chat, Bills tab, add photos, Collect money"]
  role -->|"status maybe"| maybe["Maybe: RsvpBar, address, chat, Bills tab, view photos"]
  role -->|"status invited"| invited["Invited: RsvpBar, address, Bills tab, view photos; chat locked"]
  role -->|"status no"| declined["Declined: RsvpBar, who's going, Bills tab; no address, chat, photos or invite"]
  role -->|"status requested"| requested["Asking to join: waiting card only; see invite.md section 3"]

  %% src: get_event_addresses excludes requested and no
  going & maybe & invited --> addr[["get_event_addresses returns the address"]]:::sys
  declined --> noaddr["Address after you RSVP, venue name only"]
  %% src: EventChat canChat = host or yes or maybe; policies use private.can_chat
  invited & declined --> chatLock["Chat tab: Chat is for people who are coming"]
  %% src: can_view_photos excludes requested and no; can_add_photos needs yes and within 30 days
  declined --> EVTE2["EVT-E2: Photos tab: Couldn't load the photos; get_album refuses with 42501"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Answering: I'm in, Maybe, Can't go

```mermaid
flowchart TD
  %% src: components/event/RsvpBar.tsx, app/event/[id].tsx handleRsvp
  G(["Guest with an RSVP row, not requested"]) --> pick{"Taps"}
  pick -->|"I'm in"| upd
  pick -->|"Maybe"| upd
  pick -->|"Can't go"| upd
  pick -->|"Save note: same status, new additional_details"| upd
  upd[["rsvps update status and additional_details, column grant allows only these two"]]:::sys
  upd --> cap{"Going to yes and max_guests set?"}
  cap -->|"Going count already at max_guests"| EVTE3["EVT-E3: This event is full. You can still say Maybe"]:::err
  EVTE3 -->|"page reloads"| G
  cap -->|"room, or not yes"| ok[["Saved"]]:::sys
  upd -->|"other error"| EVTE4["EVT-E4: Could not update RSVP, with the message"]:::err
  ok --> trig[["notify_rsvp_change: host gets rsvp in Activity when the status changes"]]:::sys
  ok --> first{"First time to yes?"}
  first -->|"yes"| conf["Confetti and haptic"]
  first -->|"no"| quiet["Page reloads quietly"]
  conf --> reload(("Event reloads: address, chat and photos follow the new status"))
  quiet --> reload

  %% src: RsvpBar spotsLeft line
  G -.->|"max_guests set and not Going"| spots["Line: N spots left, or It's full"]
  %% src: RsvpBar, shown only while status is invited
  G -->|"Stop direct invites from host, only while invited"| mute[["mute_host"]]:::sys
  mute -->|"error"| EVTE5["EVT-E5: Could not save"]:::err
  mute -->|"ok"| muted(("Host can no longer add you directly; links still work; host isn't told"))

  EVTE6["EVT-E6: Guest moving own RSVP to another event or back to invited"]:::err
  upd -.->|"API only"| EVTE6

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. On the day: I'm here, directions

```mermaid
flowchart TD
  %% src: RsvpBar arriving = status yes and canCheckIn(event); check_in RPC
  D(["Going guest on the event page"]) --> win{"From 2 hours before the start until the end, or start + 6 h?"}
  win -->|"no"| none["No I'm here button"]
  win -->|"yes"| here["I'm here button"]
  here -->|"tap, or /here in chat"| ci[["check_in"]]:::sys
  ci -->|"not Going"| EVTE7["EVT-E7: 42501 Only people going can check in"]:::err
  ci -->|"outside the window, e.g. clock skew"| EVTE8["EVT-E8: check_in_closed"]:::err
  ci -->|"ok, twice keeps the first time"| done(("You checked in at time; host sees it"))

  %% src: [id].tsx openDirections
  D -->|"Directions"| plat{"Platform"}
  plat -->|"web"| gm["New tab: Google Maps search"]
  plat -->|"iPhone, no Google Maps or Waze"| am["Apple Maps"]
  plat -->|"iPhone with Google Maps or Waze"| choose["Choose your maps app: Apple Maps, installed apps, Cancel"]
  am & choose -->|"app won't open"| gm

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Host: guests, edit, delete

```mermaid
flowchart TD
  %% src: components/event/HostTools.tsx, GuestList.tsx, [id].tsx removeGuest
  H(["Host on the event page"]) -->|"Guests"| gl["Guest list sheet: Going, Maybe, Waiting, Can't go, Asking to join"]
  gl -->|"Remove, then confirm"| rg[["remove_guest"]]:::sys
  rg -->|"not the host"| EVTE9["EVT-E9: 42501 Only the host can remove guests"]:::err
  rg -->|"ok"| gone[["RSVP deleted; added to event_removed_guests"]]:::sys
  gone --> nojoin(("They lose access and can't rejoin with the link: invite.md INV-E6"))
  H -->|"Remind, or /remind"| rem["See chat.md"]

  %% src: app/event/edit/[id].tsx
  H -->|"Edit"| E["Edit page: same EventForm as create, plus invite link limits"]
  E --> who{"Event loaded and I'm the host?"}
  who -->|"no"| EVTE10["EVT-E10: Event not found, Go home"]:::err
  who -->|"yes"| form["Form: see create.md for field checks"]
  form -->|"Save changes"| up[["Uploads new photos, then update_event with event, link limits"]]:::sys
  up -->|"photo upload fails"| EVTE11["EVT-E11: Photo upload failed, nothing saved"]:::err
  up -->|"0 rows updated: not the host"| EVTE12["EVT-E12: 42501 Only the host can edit this event"]:::err
  up -->|"bad link limit, e.g. uses over 10,000"| EVTE13["EVT-E13: whole edit rolls back"]:::err
  up -->|"ok"| notif[["notify_event_change: time, place or name changed tells everyone not no or requested"]]:::sys
  notif --> rmimg[["Removes replaced photo files"]]:::sys
  rmimg --> backE(("Back to the event"))

  %% src: edit/[id].tsx remove; block_event_delete_with_money trigger
  E -->|"Delete event"| pre[["Counts obligations owed, excuse_pending, paid or disputed"]]:::sys
  pre -->|"any"| EVTE14["EVT-E14: Can't delete this event. It has payments on it. Cancel its bills and collections first"]:::err
  pre -->|"none"| cf{"Confirm delete?"}
  cf -->|"cancel"| E
  cf -->|"Delete"| del[["delete_event: captures album paths and deletes event atomically"]]:::sys
  del -->|"trigger finds money that appeared since the count"| EVTE15["EVT-E15: has_money refused; event and files stay untouched"]:::err
  del -->|"other error"| EVTE16["EVT-E16: Could not delete event"]:::err
  del -->|"ok"| cancel[["event_cancelled to everyone not no or requested; RSVPs, chat, photo rows go with it"]]:::sys
  cancel --> files[["Returns album paths; former host keeps permission to clean this deleted album"]]:::sys
  files --> imgs[["Deletes album files, cover and venue photos after success"]]:::sys
  imgs --> homeD(("Home"))

  EVTE17["EVT-E17: Test mode plus a wya.test host skips the money block"]:::undecided
  del -.->|"wya-dev only"| EVTE17

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## Platform differences

- **Directions:** web opens Google Maps in a new tab; iPhone offers Apple Maps plus Google Maps or Waze when installed (`Linking.canOpenURL`).
- **Layout:** at 1024 px and wider the poster sits in a left column and the tabs on the right (`useLayout().isWide`); phones keep one column with a sticky tab bar.
- **Bills for declined guests:** `private.is_going` counts every RSVP except `requested` (and anyone marked absent), so a guest who said Can't go still sees the Bills tab and is asked to claim. That is the 8.18 "bills for everyone" rule; see [bills.md](bills.md).
- **Confirmations** use `confirmAction` (`lib/alert.ts`), which works on both; `Alert.alert` is only used for the iPhone maps chooser.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| EVT-H1 | Host opens their event | Everything, including notes and the address | `rls_check.py` ("host sees guests with their notes", "can read their invite code") |
| EVT-H2 | Guest answers I'm in, Maybe, Can't go | Status saved; host told; access follows | `rls_check.py` ("can change their answer", "host is notified when a guest changes their RSVP") |
| EVT-H3 | Going guest checks in during the window | `checked_in_at` set once | `phase8/test_8_04_check_in.py` ("a Going guest checks in during the event", "checking in twice is fine") |
| EVT-H4 | Host removes a guest | Access gone; can't rejoin | `rls_check.py` ("host can remove a guest", "removed guest loses access to the event", "…can't rejoin with the invite link") |
| EVT-H5 | Host edits time, place or name | Saved; guests told | `atomic_create.py` ("the host's edit saves"); `rls_check.py` ("guests are notified when the time changes") |
| EVT-H6 | Host deletes an event with no money | Deleted; guests told | `rls_check.py` ("host can delete their event", "guests are notified when an event is cancelled"); `event_delete_money.py` ("an event with no money can be deleted") |
| EVT-E1 | Stranger or deleted event | "Event not found" | `rls_check.py` ("can't open the seed event by id") |
| EVT-E2 | Declined guest opens Photos | "Couldn't load the photos" (refused) | `rls_check.py` (declined checks); none for the album specifically |
| EVT-E3 | I'm in on a full event | "This event is full", Maybe still allowed | `test_8_01_invite_hardening.py` ("a full event refuses another…", "Maybe isn't…") |
| EVT-E4 | RSVP update fails another way | Message shown | none |
| EVT-E5 | Mute fails | "Could not save" | none (`test_8_08_agent_actions.py` covers the happy path) |
| EVT-E6 | Guest moves RSVP to another event or back to invited (API) | Refused | `rls_check.py` ("can't move their RSVP to another event", "can't set their status back to 'invited'") |
| EVT-E7 | Not Going calls `check_in` | 42501 | `test_8_04` ("guests don't…") |
| EVT-E8 | Check in outside the window | `check_in_closed` | `test_8_04` ("checking in 5 hours early is refused") |
| EVT-E9 | Guest tries to remove someone | 42501 | `rls_check.py` ("a guest can't remove anyone") |
| EVT-E10 | Non-host opens the edit page | "Event not found" | none for the screen; `rls_check.py` ("can't edit the host's event") |
| EVT-E11 | Photo upload fails on save | Nothing saved | none |
| EVT-E12 | `update_event` by a non-host | 42501, nothing changes | `atomic_create.py` ("only the host can edit") |
| EVT-E13 | Bad invite limit on save | Whole edit rolls back | `atomic_create.py` ("a failed edit changes nothing") |
| EVT-E14 | Delete with owed, reported or confirmed money | Screen refuses before touching files | none for the screen; database half in `event_delete_money.py` |
| EVT-E15 | Money appears between the count and the delete | Trigger refuses; event and files stay untouched (#231) | `event_delete_money.py` ("a refused delete preserves guest album files"; cleanup and permission checks) |
| EVT-E16 | Delete fails another way | "Could not delete event" | none |
| EVT-E17 | Test-mode host on `wya-dev` | Money block skipped | none for the exemption (`event_delete_money.py` runs on the local stack) |
