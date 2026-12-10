# Create an event

Planning something from the + tab: the phone gate, the three-step form, fixed time or "Find a time" (open events), invite link limits, and what happens on the event page until the host locks a time.

Sources: `app/(tabs)/create.tsx` (`create`), `components/PhoneGate.tsx`, `components/EventForm.tsx` (`handleSubmit`, `next`, `pickImage`, `setEndTime`), `components/InviteSettings.tsx`, `components/OpenEventSlots.tsx` (`answer`, `lock`), `lib/upload.ts`, `lib/eventPhotoUploads.ts`. Database: `create_event` (`20261207000400_atomic_create.sql`), `set_invite_limits` (`20261017000100_invite_hardening.sql`), `lock_event` (`20261210074040_serialize_event_time_lock.sql`), `add_slots`, `set_availability`, `get_slot_summary`, `notify_event_change` (`20261017000700_open_events.sql`). Collecting money without an event starts here too: see [collections.md](collections.md).

Legend: [README](README.md#how-to-read-these).

## 1. Filling in the form

```mermaid
flowchart TD
  %% src: app/(tabs)/create.tsx, PhoneGate when profile.phone is empty
  T(["+ tab"]) --> ph{"Profile has a phone?"}
  ph -->|"profile still loading"| form
  ph -->|"no: code-only guest account"| gate["Add your phone to host"]
  gate -->|"Save and continue"| pl{"8+ digits?"}
  pl -->|"no"| CRTE1["CRT-E1: Enter a phone number we can reach you on"]:::err
  pl -->|"yes"| save[["profiles update phone"]]:::sys
  save -->|"error"| CRTE2["CRT-E2: friendlyError"]:::err
  save -->|"ok"| form
  ph -->|"yes"| form

  %% src: components/EventForm.tsx, three steps when creating
  form["Step 1 poster: title, theme, poster line, stickers, cover"] -->|"Next"| s1{"Title filled?"}
  s1 -->|"no"| CRTE3["CRT-E3: Name it first"]:::err
  s1 -->|"yes"| step2["Step 2 where and when: venue, address, Fixed time or Find a time"]
  step2 -->|"Next"| s2{"Address filled?"}
  s2 -->|"no"| CRTE4["CRT-E4: Where is it? Guests only see it once they say they're coming"]:::err
  s2 -->|"yes"| step3["Step 3 who's coming: guest limit, link expiry, max uses, approval, guests can share"]
  step3 -->|"Back"| step2
  step2 -->|"Back"| form
  form -->|"Just collecting money?"| collect(("Collect money sheet: collections.md"))
  step3 -->|"Create event"| submit(("Submit: section 2"))

  %% src: EventForm pickImage, expo-image-picker
  form -->|"Cover photo"| pick["Image picker"]
  pick -->|"cancelled"| form
  pick -->|"picked"| form

  CRTE5["CRT-E5: The phone gate is in the app only; create_event doesn't need a phone, and the Profile sheet lets you clear it"]:::undecided
  gate -.-> CRTE5

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 2. Submitting

```mermaid
flowchart TD
  %% src: EventForm handleSubmit
  S(["Create event"]) --> c1{"Title and address?"}
  c1 -->|"no"| CRTE6["CRT-E6: Missing fields"]:::err
  c1 -->|"yes"| mode{"Fixed time or Find a time?"}
  mode -->|"fixed"| c2{"End time set and not after the start?"}
  c2 -->|"yes"| CRTE7["CRT-E7: Check the end time"]:::err
  c2 -->|"no end, or end after start"| up
  mode -->|"open"| c3{"At least 2 different times?"}
  c3 -->|"no"| CRTE8["CRT-E8: Add another time"]:::err
  c3 -->|"yes"| c4{"Earliest time in the future?"}
  c4 -->|"no"| CRTE9["CRT-E9: Check the times"]:::err
  c4 -->|"yes"| up

  up[["Upload cover and venue photos to event-images, own folder, max 5 MB"]]:::sys
  up -->|"fails, e.g. too big or offline"| CRTE10["CRT-E10: Photo upload failed; remove files uploaded by this attempt"]:::err
  up -->|"ok"| rpc[["create_event with a client-made id, link limits only if any set, slots if open"]]:::sys

  %% src: create_event, one transaction
  rpc --> dup{"Event with this id and host already exists?"}
  dup -->|"yes: a retry after a lost reply"| same(("Returns the same id, no second event"))
  dup -->|"no"| ins[["Insert event with deposit_mode none; columns not sent keep defaults"]]:::sys
  ins -->|"check fails, e.g. bad theme, sticker over 24 chars"| CRTE11["CRT-E11: Error, nothing saved"]:::err
  ins --> lim[["set_invite_limits if sent"]]:::sys
  lim -->|"uses outside 1 to 10,000"| CRTE11
  lim --> sl[["add_slots if open: up to 12, all in the future"]]:::sys
  sl -->|"past time or over 12"| CRTE11
  sl --> ok(("New id kept for next time; form resets; opens /event/id"))
  rpc -->|"someone else's id"| CRTE12["CRT-E12: refused, the id isn't theirs"]:::err

  CRTE11 -->|"definite database refusal"| CRTE13[["CRT-E13: Remove new uploads only; existing photos stay"]]:::sys
  CRTE13 -->|"cleanup is best effort"| retry(("Keep form and show original error; retry"))
  rpc -->|"lost reply or unknown outcome"| uncertain["Keep files: the event may already be saved; retry uses the same id"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Finding a time on an open event

```mermaid
flowchart TD
  %% src: components/OpenEventSlots.tsx, shown when kind is open and you're the host or have an RSVP
  P(["Event page, kind open: Time TBD"]) --> sum[["get_slot_summary: counts, ranks, who can make each"]]:::sys
  sum --> card["Find a time card, best so far marked"]
  card -->|"Guest or host taps a check, ? or x"| sa[["set_availability"]]:::sys
  sa -->|"not host or guest: requested or stranger"| CRTE14["CRT-E14: 42501 Only people on this plan can answer"]:::err
  sa -->|"already locked"| CRTE15["CRT-E15: not_open, The time is already locked in"]:::err
  sa -->|"slot not on this event, or bad answer"| CRTE16["CRT-E16: Those times aren't on this plan"]:::err
  sa -->|"ok, replaces your earlier answer"| card

  card -->|"Host: Lock it in, then confirm"| lk[["lock_event"]]:::sys
  lk -->|"not the host"| CRTE17["CRT-E17: 42501 Only the host can lock in the time"]:::err
  lk -->|"already fixed"| CRTE15
  lk -->|"slot not on this event"| CRTE16
  lk -->|"ok"| fixed[["Event becomes fixed at that time; event_locked to everyone not no or requested"]]:::sys
  fixed --> rsvp(("Guests see the time and answer I'm in, Maybe, Can't go"))

  CRTE19["CRT-E19: A guest who said Can't go still counts as a guest here, so they can still mark times"]:::undecided
  sa -.-> CRTE19
  lk -->|"slot has passed"| CRTE18["CRT-E18: That time has passed. Choose a future time."]:::err
  CRTE18 -->|"choose another time"| card

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## Platform differences

- **Date and time pickers:** the web uses `<input type="datetime-local">`; iPhone uses the native spinner, which stays open until **Done** (it fires on every wheel move); Android picks date, then time, one dialog each.
- **Images:** on the web the picker returns `blob:` URLs, so the file type comes from the asset's `mimeType` (`lib/upload.ts`), never the URL.
- **Editing an open event** keeps its times on the event page; the form's "Find a time" switch only shows when creating.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| CRT-H1 | Fixed-time event with the three steps | One event; host lands on it | `atomic_create.py` ("creates the event", "columns not sent keep their defaults") |
| CRT-H2 | Retry after a lost reply | Same event, not a second one | `atomic_create.py` ("a retry returns the same event") |
| CRT-H3 | Open event with 2+ future times | Event `kind open`, slots saved, date is the earliest | `phase8/test_8_07_open_events.py` ("host can create an open event", "the host adds three candidate times") |
| CRT-H4 | Guests answer, host locks the best time | Event fixed; everyone told | `test_8_07` ("the host locks the best time", "the event becomes fixed at that time", "everyone is told it's on") |
| CRT-E1 | Phone gate with a short number | Message | none |
| CRT-E2 | Phone save fails | Message | none |
| CRT-E3 | Next with no title | "Name it first" | none |
| CRT-E4 | Next with no address | "Where is it?" | none |
| CRT-E5 | Create without a phone (API, or phone cleared in Profile) | Allowed: the gate is app-only | none; known shortcut in `PhoneGate.tsx` |
| CRT-E6 | Submit with title or address missing | "Missing fields" | none |
| CRT-E7 | End time before the start | "Check the end time" | none |
| CRT-E8 | Open event with one time | "Add another time" | none |
| CRT-E9 | Open event with a past time | "Check the times"; database refuses too | `test_8_07` ("times in the past are refused") |
| CRT-E10 | Photo upload fails | Nothing created; earlier uploads from this attempt removed best effort | `app_logic.mjs` ("event photos: partial upload failure…") |
| CRT-E11 | A bad value inside `create_event` | Whole create rolls back | `atomic_create.py` ("a bad time fails the whole create", "…so does a bad invite limit"); `rls_check.py` (sticker and line limits) |
| CRT-E12 | Reusing someone else's event id | Refused | `atomic_create.py` ("someone else can't claim that id") |
| CRT-E13 | Create fails after photos uploaded | Definite database refusal or missing save RPC (`PGRST202`) removes new uploads best effort; unknown outcomes keep files (#232) | `app_logic.mjs` ("event photos: a refused save…", "…unknown save outcomes…", "…cleanup failure…") |
| CRT-E14 | Stranger or requester answers a time | 42501 | `test_8_07` ("strangers can't…") |
| CRT-E15 | Answer or lock after locking | `not_open` | `test_8_07` ("answers are closed once locked") |
| CRT-E16 | Answer a slot from another event | Refused | none |
| CRT-E17 | Guest tries to lock | 42501 | `test_8_07` ("guests can't…") |
| CRT-E18 | Host locks a slot that has passed | Refused; plan stays open, date unchanged, no notification (#230) | `test_8_07` ("a time that has passed cannot be locked"; local stack); `lock_event_concurrency.py` (expires while waiting for an edit) |
| CRT-E19 | Declined guest marks a time | Accepted (`is_event_guest` counts `no`) | none; check it's intended |
