# Create an event

Planning something from the + tab: two steps (the event basics, then the poster), then It’s live with the invite link ready to send. Fixed time or “Let guests pick a time” stays supported. Link limits and guest sharing are changed later in Edit.

Sources: `app/(tabs)/create.tsx` (`create`, `finish`, `fresh`), `components/create/ItsLive.tsx` (`loadCode`, `handOff`), `components/EventForm.tsx` (`handleSubmit`, `next`, `back`, `addSticker`, `pickImage`, `SlotEditor`), `components/InviteSettings.tsx` (Edit only), `components/OpenEventSlots.tsx` (`load`, `answer`, `lock`), `app/event/[id].tsx` (where the slots card shows), `lib/upload.ts`, `lib/eventPhotoUploads.ts`, `lib/eventPhotos.ts`, `app/(tabs)/_layout.tsx` (tabs stay mounted). Database: `create_event` (`20261207000400_atomic_create.sql`), `set_invite_limits` (`20261017000100_invite_hardening.sql`), `lock_event` (`20261210074040_serialize_event_time_lock.sql`), `add_slots`, `set_availability`, `get_slot_summary`, `notify_event_change` (`20261017000700_open_events.sql`), `create_event_invite` trigger (`20261010000200_access_control.sql`), `keep_deleted_event_ids_reserved` (`20261210071230_event_delete_before_files.sql`). Who can reach the + tab: anyone signed in (signed-out visitors are sent to Login by `app/_layout.tsx`, see [auth.md](auth.md)); there's no role on a new event until it exists, then the creator is its host.

Legend: [README](README.md#how-to-read-these).

## 1. The two Create steps

```mermaid
flowchart TD
  %% src: app/(tabs)/create.tsx; signed-in people reach Create
  T(["+ tab"]) -->|"open"| basics["Step 1: name, date and time, address; phone is optional"]
  basics -->|"Let guests pick a time"| open["Open event: add candidate times"]
  open -->|"switch back"| basics
  basics -->|"More details"| details["Optional venue name, dress code, contacts, notes and venue photos"]
  details -->|"close or continue"| basics
  basics -->|"Next"| title{"Name and address filled?"}
  title -->|"no name"| CRT3["CRT-E3: Name it first"]:::err
  title -->|"no address"| CRT4["CRT-E4: Where is it?"]:::err
  title -->|"yes"| yours["Step 2: optional poster line, private plan, public invite note, look, stickers and cover photo"]
  yours -->|"Back a step"| basics
  yours -->|"Create"| save(("Save: section 2"))
  yours -->|"Create with required data missing"| CRT6["CRT-E6: Missing fields"]:::err
  yours -->|"photo upload fails"| CRT10["CRT-E10: Photo upload failed; nothing created"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

The new event starts tomorrow at 7 PM. The host can change access settings after creation in Edit; Create uses an open link with no guest limit by default. Creating without a phone remains allowed (CRT-E5). The optional field **Visible to anyone with the invite** appears in step 2 and in Edit. Clearing it hides the note on the invite.

## 2. Saving and sending the invite

```mermaid
flowchart TD
  %% src: app/(tabs)/create.tsx, components/create/ItsLive.tsx
  S(["Create event"]) --> busy{"Already saving?"}
  busy -->|"yes: second tap"| CRT25["CRT-E25: Spinner; second tap ignored"]:::err
  busy -->|"no"| rpc[["create_event: one transaction, stable event id on retry"]]:::sys
  rpc -->|"refused"| CRT13["CRT-E13: Error; remove only new uploads, keep the form"]:::err
  rpc -->|"network result unknown"| CRT26["CRT-E26: Keep form and uploads; retry uses same id"]:::err
  rpc -->|"saved"| live["It's live: full poster, event date and place; the ‘it's live!’ sticker pops in once (M7)"]
  live -->|"invite code loading"| loading["Share tiles remain reachable; tap gives a loading message"]
  loading -->|"code arrives"| ready["WhatsApp, Text and Copy link carry inviter, event title and URL"]
  loading -->|"lookup fails"| failed["Invite link didn't load; Try again"]:::err
  failed -->|"retry succeeds"| ready
  ready -->|"Copy link succeeds"| copied["Copied"]
  ready -->|"Copy or app hand-off fails"| shareErr["Could not copy it / Could not open it; try again"]:::err
  ready -->|"Pick from past events"| people(("Invite sheet: invite.md section 5"))
  live -->|"Go to the event"| event(("Event page as host"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

`get_invite_code` controls whether a share link is available. The link always opens in the browser, including on iPhone. Copy link copies a ready-to-send message; nothing is sent by wya. The created event remains visible until the host goes to the event; leaving the + tab resets Create for next time.

## 3. Finding a time on an open event

```mermaid
flowchart TD
  %% src: components/OpenEventSlots.tsx; app/event/[id].tsx shows it when kind is open and you're the host or have any RSVP row (yes, maybe, invited, no, requested); loads on focus, not live
  P(["Event page, kind open: Time TBD"]) --> sum[["get_slot_summary: counts, ranks, who can make each"]]:::sys
  sum -->|"call fails, e.g. offline"| CRTE29["CRT-E29: Card says it couldn't load, with Try again (fixed in #288)"]:::err
  sum -->|"requested: the summary returns nothing"| CRTE28["CRT-E28: Asking to join: card shows No times yet"]:::err
  sum --> card["Find a time card, best so far marked"]
  card -->|"Guest or host taps a check, ? or x"| sa[["set_availability"]]:::sys
  sa -->|"not host or guest: requested or stranger"| CRTE14["CRT-E14: 42501 Only people on this plan can answer"]:::err
  sa -->|"already locked"| CRTE15["CRT-E15: not_open, The time is already locked in"]:::err
  sa -->|"slot not on this event, or bad answer"| CRTE16["CRT-E16: Those times aren't on this plan"]:::err
  sa -->|"ok, replaces your earlier answer"| card

  card -->|"Host: Lock it in"| conf{"Lock in this time?"}
  conf -->|"cancel"| card
  conf -->|"Lock it in"| lk[["lock_event"]]:::sys
  lk -->|"not the host"| CRTE17["CRT-E17: 42501 Only the host can lock in the time"]:::err
  lk -->|"already fixed"| CRTE15
  lk -->|"slot not on this event"| CRTE16
  lk -->|"ok"| fixed[["Event becomes fixed at that time; event_locked to everyone not no or requested"]]:::sys
  fixed --> rsvp(("Host's page reloads as fixed; guests see the time on their next load and answer I'm in, Maybe, Can't go: event.md section 2"))

  sa -->|"declined guest marks a different time"| CRTE19["CRT-E19: Vote recorded; RSVP stays Can't go; address, photos and invite sharing stay blocked"]
  CRTE19 -->|"time may work; view results"| card
  lk -->|"slot has passed"| CRTE18["CRT-E18: That time has passed. Choose a future time."]:::err
  CRTE18 -->|"choose another time"| card

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 4. Leaving and returning

```mermaid
flowchart TD
  %% src: app/(tabs)/_layout.tsx keeps tab screens mounted; create.tsx resets after ItsLive
  F(["Halfway through Create"]) -->|"switch tabs and return"| same["Same step and values; CRT-H5"]
  F -->|"reload browser or close app"| blank["Form starts empty with a new event id"]
  live(["It's live after a successful save"]) -->|"stay on + tab"| live
  live -->|"Go to the event"| reset[["Reset form and event id"]]:::sys
  live -->|"leave + tab for another tab"| reset
  reset --> event["Event page as host"]
  event -->|"Invite people"| inv(("invite.md section 5"))
  event -->|"Find a time"| time(("section 3"))
  event -->|"Collect money"| col(("collections.md section 1"))
  event -->|"Edit or delete"| edit(("event.md section 4"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Date and time pickers:** the web uses `<input type="datetime-local">`; iPhone uses the native spinner, which stays open until **Done** (it fires on every wheel move); Android picks date, then time, one dialog each.
- **Images:** on the web the picker returns `blob:` URLs, so the file type comes from the asset's `mimeType` (`lib/upload.ts`), never the URL.
- **Editing an open event** keeps its times on the event page; the form's "Find a time" switch only shows when creating.
- **Candidate times:** the web shows one `datetime-local` field per time; iPhone opens one date-and-time spinner with **Done**; Android opens a date dialog, then a time dialog.
- **End time:** native pickers set only the time and roll it to the next day if needed; the web field takes any date and time, so only the Create check (CRT-E7) catches an end before the start.
- **Desktop (1024 px and wider):** the same three steps, under the floating top bar instead of above the bottom bar (`TabScreen`); nothing else changes.
- **Haptics** on Next, looks and Create are phones only.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| CRT-H1 | Fixed-time event with the two Create steps | One event; host lands on it | `atomic_create.py` ("creates the event", "columns not sent keep their defaults"); `tests/e2e/create.spec.ts` (fresh synthetic host creates, sees poster words/date, copies the invite, opens the event) |
| CRT-H7 | Add, change or clear the public invite note | Opens on the signed-out preview only when filled in; private event description stays separate | `EventForm.test.tsx`; `tests/e2e/create.spec.ts`; `rls_check.py` (host saves and clears the note) |
| CRT-H2 | Retry after a lost reply | Same event, not a second one | `atomic_create.py` ("a retry returns the same event") |
| CRT-H6 | It’s live share path | Poster, sticker, date and place; Copy link contains title and invite URL; event opens | `ItsLive.test.tsx` (H3, P3, hand-off and retry); `tests/e2e/create.spec.ts` (fresh synthetic host, copy/link and event) |
| CRT-H3 | Open event with 2+ future times | Event `kind open`, slots saved, date is the earliest | `phase8/test_8_07_open_events.py` ("host can create an open event", "the host adds three candidate times") |
| CRT-H4 | Guests answer, host locks the best time | Event fixed; everyone told | `test_8_07` ("the host locks the best time", "the event becomes fixed at that time", "everyone is told it's on") |
| CRT-E1 | Retired: mandatory phone validation | Gate removed (#237) | Not applicable |
| CRT-E2 | Retired: phone save during create | Gate removed (#237) | Not applicable |
| CRT-E3 | Next with no title | "Name it first" | none |
| CRT-E4 | Next with no address | "Where is it?" | none |
| CRT-E5 | Create without a phone, including after clearing it in Profile | Allowed in the app and API (#237) | `code_only_account.py` ("a code account without a phone can host"); app entry: `TWO_DEVICE_TEST.md` 6.1 |
| CRT-E6 | Submit with title or address missing | "Missing fields" | none |
| CRT-E7 | End time before the start | "Check the end time" | none |
| CRT-E8 | Open event with one time | "Add another time" | none |
| CRT-E9 | Open event with a past time | "Check the times"; database refuses too | `test_8_07` ("times in the past are refused") |
| CRT-E10 | Photo upload fails | Nothing created; earlier uploads from this attempt removed best effort | `app_logic.mjs` ("event photos: partial upload failure…") |
| CRT-E11 | A bad value inside `create_event` | Whole create rolls back | `atomic_create.py` ("a bad time fails the whole create", "…so does a bad invite limit"); `rls_check.py` (sticker and line limits) |
| CRT-E12 | Reusing someone else's event id | Refused | `atomic_create.py` ("someone else can't claim that id") |
| CRT-E13 | Create fails after photos uploaded | Definite database refusal or missing save RPC (`PGRST202`) removes new uploads best effort; unknown outcomes keep files (#232) | `app_logic.mjs` ("event photos: a refused save…", "…unknown save outcomes…", "…cleanup failure…") |
| CRT-E14 | Stranger or requester answers a time | 42501 | none for `set_availability`; `test_8_07` ("strangers can't see the times") covers the summary only |
| CRT-E15 | Answer or lock after locking | `not_open` | `test_8_07` ("answers are closed once locked") |
| CRT-E16 | Answer a slot from another event | Refused | `test_8_07` ("you can't answer for another event's times") |
| CRT-E17 | Guest tries to lock | 42501 | `test_8_07` ("guests can't…") |
| CRT-E18 | Host locks a slot that has passed | Refused; plan stays open, date unchanged, no notification (#230) | `test_8_07` ("a time that has passed cannot be locked"; local stack); `lock_event_concurrency.py` (expires while waiting for an edit) |
| CRT-E19 | Declined guest marks a time | Accepted (#235); RSVP stays no and address, photos and sharing stay blocked | `test_8_07` ("a declined guest can still mark a time" and declined-access checks) |
| CRT-H5 | Leave the + tab mid-form and come back | Same step and values; a web reload or closed app starts empty | none |
| CRT-E20 | Add a sticker with an empty field | Field closes, nothing added; at 2 stickers the add button hides | none |
| CRT-E21 | Guest limit or link uses out of range or not a whole number | Keystroke ignored, last valid value kept | none (database ranges: `atomic_create.py` "...so does a bad invite limit") |
| CRT-E22 | Two candidate times set the same | Counted once; "Add another time" if only one is left | none |
| CRT-E23 | Fixed start time in the past | Created with no warning; shows under Past | none |
| CRT-E24 | Find a time with link expiry "At the start" | Link expires at the earliest proposed time when creating (fixed in #289) | `EventForm.test.tsx` ("link expiry \"At the start\" expires at the earliest time, not a hidden start (CRT-E24, #276)"; "a fixed-time event with \"At the start\" still expires at its start (CRT-E24)") |
| CRT-E25 | Tap Create twice | Second tap ignored while saving; a call that still slips through gets the same id back | `atomic_create.py` ("a retry returns the same event") for the database side; app: none |
| CRT-E26 | Offline or lost reply at `create_event` | Error alert; form and uploaded files kept; retry with the same id | `app_logic.mjs` ("event photos: unknown save outcomes and post-save errors retain uploads") |
| CRT-E27 | Retry with the id of an event that was since deleted | "This event identifier is no longer available" | `event_delete_money.py` ("a deleted event identifier stays reserved through create_event") |
| CRT-E28 | Requester opens an open event | Find a time card shows "No times yet" | none |
| CRT-E29 | Slot summary fails to load | Card says it couldn't load, with Try again (fixed in #288) | `OpenEventSlots.test.tsx` ("a failed summary read says so with Try again, not \"No times yet\" (CRT-E29)", "Try again reloads the times (CRT-E29)") |
