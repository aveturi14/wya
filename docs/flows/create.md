# Create an event

Planning something from the + tab: the three-step form (phone optional), fixed time or "Find a time" (open events), invite link limits, and what happens on the event page until the host locks a time.

Sources: `app/(tabs)/create.tsx` (`create`), `components/EventForm.tsx` (`handleSubmit`, `next`, `back`, `addSticker`, `pickImage`, `setEndTime`, `SlotEditor`), `components/InviteSettings.tsx` (`parseLimit`, `expiresAtFor`), `components/OpenEventSlots.tsx` (`load`, `answer`, `lock`), `app/event/[id].tsx` (where the slots card shows), `lib/upload.ts`, `lib/eventPhotoUploads.ts`, `lib/eventPhotos.ts`, `app/(tabs)/_layout.tsx` (tabs stay mounted). Database: `create_event` (`20261207000400_atomic_create.sql`), `set_invite_limits` (`20261017000100_invite_hardening.sql`), `lock_event` (`20261210074040_serialize_event_time_lock.sql`), `add_slots`, `set_availability`, `get_slot_summary`, `notify_event_change` (`20261017000700_open_events.sql`), `create_event_invite` trigger (`20261010000200_access_control.sql`), `keep_deleted_event_ids_reserved` (`20261210071230_event_delete_before_files.sql`). Who can reach the + tab: anyone signed in (signed-out visitors are sent to Login by `app/_layout.tsx`, see [auth.md](auth.md)); there's no role on a new event until it exists, then the creator is its host. Collecting money without an event starts here too: see [collections.md](collections.md).

Legend: [README](README.md#how-to-read-these).

## 1. Filling in the form

```mermaid
flowchart TD
  %% src: app/(tabs)/create.tsx; no phone required (#237)
  T(["+ tab: phone optional, CRT-E5"]) -->|"open"| form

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

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 2. Submitting

```mermaid
flowchart TD
  %% src: EventForm handleSubmit
  S(["Create event, or Create in the header"]) --> busy{"Already saving?"}
  %% src: Button loading disables both buttons once saving is set
  busy -->|"yes: second tap"| CRTE25["CRT-E25: Buttons show a spinner and ignore the tap"]
  busy -->|"no"| c1{"Title and address?"}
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
  rpc -->|"lost reply, offline or unknown outcome"| uncertain["CRT-E26: Error alert; form and files kept, the event may already be saved; retry uses the same id"]:::err
  uncertain -->|"tap Create again"| rpc
  %% src: keep_deleted_event_ids_reserved, before insert on events
  dup -->|"no, but this id belonged to a deleted event"| CRTE27["CRT-E27: This event identifier is no longer available. Create a new event."]:::err
  CRTE27 -->|"definite refusal"| CRTE13

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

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

## 4. Step 1 in detail: the poster

```mermaid
flowchart TD
  %% src: EventForm, show('poster'); the poster preview redraws on every change
  P(["Step 1: poster"]) --> look["Seven looks, a random one picked; the page glow follows it"]
  look -->|"tap a look"| look
  P -->|"add a sticker +"| draft["Sticker field, up to 24 characters"]
  draft -->|"Add or return with text"| added["Sticker on the poster; add a sticker + hides at 2"]
  draft -->|"Add with an empty field"| CRTE20["CRT-E20: Field closes, nothing added"]
  added -->|"tap a sticker chip"| removed["Sticker removed"]

  %% src: EventForm pickImage(false), expo-image-picker, one image
  P -->|"Add a photo or Change photo"| pick["Image picker"]
  pick -->|"cancelled"| P
  pick -->|"picked"| cover["Cover on the poster; uploaded only when you create"]
  cover -->|"Use the look"| look
  P -->|"Serif line, up to 40 characters; plan text, optional"| P
  P -->|"Next"| s1{"Title filled, ignoring spaces?"}
  s1 -->|"no"| CRTE3["CRT-E3: Name it first"]:::err
  s1 -->|"yes"| step2(("Step 2: section 5"))
  %% src: app/(tabs)/create.tsx aside, only on step 1
  P -->|"Just collecting money?"| collect(("Collect money sheet; created opens /collect/id: collections.md section 1"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 5. Step 2 in detail: where and when

```mermaid
flowchart TD
  %% src: EventForm, show('where'); the Fixed time / Find a time switch only when creating
  W(["Step 2: when and where"]) --> mode{"Fixed time or Find a time?"}
  mode -->|"Fixed time: default tomorrow 7 PM"| start["Starts: date and time"]
  start -->|"Web: clear the field"| keep["Ignored, keeps the last time"]
  start -->|"pick a time in the past"| CRTE23["CRT-E23: Allowed, no check in the app or database; lands under Past"]:::err
  start -->|"Add an end time"| endt{"Platform"}
  endt -->|"iPhone or Android: time only"| roll["End set on the start day, moved to the next day if not after the start"]
  endt -->|"Web: full date and time"| webend["Any end; checked on Create, CRT-E7"]
  roll -->|"start moved later afterwards"| CRTE7(("End may now be before the start: CRT-E7 on Create"))
  roll -->|"x Remove end time"| start

  %% src: SlotEditor, 2 to 12 candidate times
  mode -->|"Find a time"| slots["Two times: tomorrow 7 PM and the day after"]
  slots -->|"Add a time: the day after the last one"| more{"12 times?"}
  more -->|"no"| slots
  more -->|"yes"| full["Add a time hidden"]
  slots -->|"x on a time, only shown with 3 or more"| slots
  slots -->|"two times set the same"| CRTE22(("Counted once on Create: CRT-E8 if that leaves one"))
  mode -->|"switch back"| start

  W -->|"Venue name, optional; Address"| W
  W -->|"More details"| moreD["Dress code, notes, contact numbers, venue photos"]
  moreD -->|"add venue photos: several at once"| vp["Thumbnails; x removes one"]
  W -->|"Next"| s2{"Address filled, ignoring spaces?"}
  s2 -->|"no"| CRTE4["CRT-E4: Where is it?"]:::err
  s2 -->|"yes"| step3(("Step 3: section 6"))
  W -->|"Back"| step1(("Step 1, everything kept"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. Step 3 in detail: who can get in

```mermaid
flowchart TD
  %% src: components/InviteSettings.tsx, used on step 3 of create (no uses line when creating)
  C(["Step 3: make it count"]) --> lim["Guest limit, empty means no limit"]
  lim -->|"type 0, over 500, letters or a decimal"| CRTE21["CRT-E21: Keystroke ignored, field keeps the last valid value"]
  C -->|"Invite link expires: Never, At the start, In 7 days"| exp{"Which?"}
  exp -->|"At the start, fixed time"| atStart["Expires at the start time"]
  exp -->|"At the start, Find a time"| CRTE24["CRT-E24: Expires at the earliest proposed time (fixed in #289, create only)"]:::err
  exp -->|"In 7 days"| week["Counted from when you tap Create"]
  C -->|"Link uses, empty means unlimited"| uses["Over 10,000 or not whole: ignored like CRT-E21"]
  C -->|"Approve people who join"| appr["New people wait: invite.md section 3"]
  C -->|"Let guests share the invite link, on by default"| share["Off: only the host can invite"]
  share -->|"off, no approval, no uses limit, never expires"| warn["Note: anyone you send the link to can still forward it"]
  C -->|"any limit set"| sent[["p_link sent to create_event, then set_invite_limits"]]:::sys
  C -->|"no limits set"| none[["p_link null; the link has no limits"]]:::sys
  C -->|"Create event"| submit(("Submit: section 2"))
  C -->|"Back"| step2(("Step 2, everything kept"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 7. Leaving mid-form, and after creating

```mermaid
flowchart TD
  %% src: app/(tabs)/_layout.tsx keeps tab screens mounted; create.tsx formKey and eventId
  F(["Halfway through the form"]) -->|"switch to another tab, then back"| CRTH5["CRT-H5: Same step, everything kept, same event id"]
  F -->|"Web: reload or close the tab; iPhone: app closed"| lost["Form starts empty with a new id"]
  F -->|"step 1 has no back button on the + tab"| F

  OK(["Created"]) --> reset[["New id; the form remounts empty at step 1"]]:::sys
  reset --> page["Event page as host: section 3 if Find a time"]
  page -->|"Invite people"| inv(("invite.md section 4"))
  page -->|"Collect money"| col(("collections.md section 1"))
  page -->|"Chat: /poll or another command"| poll(("chat.md sections 2 and 3"))
  page -->|"Edit or delete"| edit(("event.md section 4"))
  page -->|"Photos tab: add photos straight away"| pho(("photos.md section 2"))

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
| CRT-H1 | Fixed-time event with the three steps | One event; host lands on it | `atomic_create.py` ("creates the event", "columns not sent keep their defaults"); `tests/e2e/host.spec.ts` (the three steps on the web) |
| CRT-H2 | Retry after a lost reply | Same event, not a second one | `atomic_create.py` ("a retry returns the same event") |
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
