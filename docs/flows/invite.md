# Invite link

What happens when someone opens `https://wya.expo.app/invite/<code>`: signed out or in, already on the event, a bad or stopped link, and links that need the host's approval (status `requested`). Also every way people are invited from inside the event: Share invite in the guest's ••• menu, the Invite people sheet (the host's one way in) (past people, circles, WhatsApp, Text, Link) and the link settings the host edits.

Sources: `src/app/invite/[code].tsx` (`InviteScreen`: `load`, `accept`, `goHome`), `src/components/invite/InviteView.tsx` and `SaveAnswerSheet.tsx` (its words on `src/components/EmailCodeSignIn.tsx`), `src/components/LinkParts.tsx` (the sender's line and the small event card), `src/app/invite/_layout.tsx` (plain stack, no header), `src/app/_layout.tsx` (lets signed-out visitors stay on `/invite`), `src/components/auth/useEmailCode.ts`, `src/app/event/[id].tsx` (`shareInvite`, `approveJoin`, `declineJoin`), `src/lib/inviteAccess.ts` (`canInvitePeople`), `src/lib/links.ts` (`webUrl`, `whatsappUrl`, `smsUrl`), `src/components/invite/DeclineSheet.tsx` and `Declined.tsx` (Can't go without an account), `src/components/GuestList.tsx` (Asking to join, no-account declines), `src/app/event/manage/[id].tsx` (the link settings), `src/components/event/HostTools.tsx` (`JoinRequests`), `src/components/InvitePeople.tsx` (`load`, `invite`, `saveCircle`, `handOff`, `pickCircle`), `src/app/event/edit/[id].tsx` (`save`). Database: `get_invite_preview` (`20261018000200_posters.sql`), `get_invite_preview_v3` (`20261227000000_link_preview_deposit_photo.sql`), `accept_invite` (`20261210000300_invite_full_event.sql`), `approve_join`, `decline_join`, `set_invite_limits`, `rsvp_join_guard`, `is_event_guest` (`20261017000100_invite_hardening.sql`), `create_event_invite` trigger and the `events` select policy (`20261010000200_access_control.sql`), `create_personal_invite`, `can_invite`, `get_invite_code`, `approve_action` (`20261207000300_declined_and_phone.sql`), `propose_action`, `mark_action_executed`, `get_recent_people`, `create_circle`, `add_circle_member`, `remove_circle_member`, `delete_circle`, `mute_host`, `notify_rsvp_change` (`20261017000800_agent_actions.sql`), `hit_rate_limit` (`20261017000000_phase8_foundations.sql`), `decline_invite`, `link_declines`, `get_guest_list` (`20261219120000_link_declines.sql`), `update_event` (`20261207000400_atomic_create.sql`).

Not here: `request_to_join`, `withdraw_request`, `approve_request` and `decline_request` belong to collection links (`/c/<code>`), drawn in [collections.md](collections.md). The emailed-code form itself is in [auth.md](auth.md) section 4. The invite never mentions the legacy pledge (`AGENTS.md`); "deposit" is a live collection due before the event.

Legend: [README](README.md#how-to-read-these).

## Who can reach what

| Role | Opens `/invite/<code>` | Shares the link (icon or Invite people) |
|---|---|---|
| Signed out | Host's name, title, date, venue name, Going and Maybe counts, a live deposit, approval status and optional public invite note. Never the address. Can say Can't go (optional name and note) without an account; nothing more unlocks | n/a |
| Signed-in stranger (no RSVP row) | Joins at once: `invited`, or `requested` on an approval link | no |
| Code-only guest (no password) | Same as any signed-in person: the session from the emailed code is enough | as their RSVP allows |
| Host | Goes straight to the event (even if the preview says full) | always |
| Going, Maybe, Invited (not answered) | Goes straight to the event | only while "Let guests share the invite link" is on |
| Declined (`no`) | Goes straight to the event, as declined | never |
| Requested | The waiting page: "Hannah will let you know" | never |
| Removed, or declined by the host while asking | "You can't join this event" | never |

## 1. Opening the link

```mermaid
flowchart TD
  %% src: src/app/_layout.tsx inInviteGroup lets signed-out visitors stay; src/app/invite/[code].tsx load, rpc get_invite_preview_v3, then v2, then v1 while each is missing (works signed out and omits private fields)
  O(["Opens /invite/code, any device, signed in or out"]) -->|"load preview"| pv[["get_invite_preview_v3 code"]]:::sys
  pv -->|"v3 is missing"| v2[["get_invite_preview_v2 code; no deposit"]]:::sys
  v2 -->|"row, no row or error: as for v3"| st
  v2 -->|"v2 is missing"| legacy[["get_invite_preview code; no public note, no deposit"]]:::sys
  legacy -->|"row"| st
  legacy -->|"no row"| INVE2
  legacy -->|"error"| INVE1
  pv -->|"network or PostgREST error"| INVE1["INV-E1: Couldn't open the invite. Try again"]:::err
  INVE1 -->|"Try again"| pv
  pv -->|"no row: wrong code or event deleted"| INVE2["INV-E2: This invite doesn't work. Ask the host for a new one"]:::err
  pv -->|"row"| st{"link_status"}

  %% src: get_invite_preview link_status cases
  st -->|"expired: past expires_at"| INVE3["INV-E3: This invite has expired"]:::err
  st -->|"used_up: uses reached max_uses, or one-person link taken by someone else"| INVE4["INV-E4: This invite is used up"]:::err
  st -->|"full: Going count reached max_guests and the viewer has no RSVP"| INVE5["INV-E5: This event is full"]:::err
  st -->|"open"| signed{"Signed in?"}

  %% src: [code].tsx; signed-in membership is read before the stopped-link screen or any use of the link
  signed -->|"yes"| mine[["Reads own RSVP and, if absent, whether they host"]]:::sys
  mine -->|"requested"| waiting["Waiting: has your request, host will let you know; no answer saved"]
  mine -->|"member, answered or host"| event(("Event page: see event.md"))
  mine -->|"invited, unanswered"| poster
  mine -->|"not a member; stopped link"| stoppedCard["INV-E3, E4 or E5: who invited you, the small event card and why"]:::err
  stoppedCard -->|"Go home"| home
  %% Signed-out visitors on stopped links may sign in only to check existing membership.
  INVE3 & INVE4 & INVE5 --> stopped{"Signed in?"}
  stopped -->|"no"| already["INV-H7: I'm already on it: sign in, returnTo this invite"]
  stopped -->|"yes"| mine
  INVE2 -->|"Go home"| home(("Home, or Welcome when signed out"))

  signed -->|"no, open link"| poster["Who invited you, the plan (photo or card with date, venue, counts, deposit), the host's note, approval note and three answers"]
  poster -->|"choose an answer"| held["Chosen answer held; no RSVP or link use yet"]
  %% src: [code].tsx onAnswer; src/components/invite/DeclineSheet.tsx send, rpc decline_invite (signed out allowed)
  poster -->|"Can't go, not on the event: signed out, or signed in on an approval link"| letKnow["G5: Let the host know? Optional name and note; no email, no code"]
  letKnow -->|"close"| poster
  letKnow -->|"Send"| decline[["decline_invite code, name, note: writes a link_declines row, returns nothing; the host gets an Activity item (system.md SYS-H19)"]]:::sys
  decline -->|"refused: invite_invalid, already_member, rate_limited (10 per link per 10 min), decline_cap, too_long"| INVE32["INV-E32: The reason shows in the sheet; nothing recorded"]:::err
  INVE32 -->|"edit or close"| letKnow
  decline -->|"ok, light haptic"| passed["INV-H13: G6 Host knows you can't make it; host's list shows it, marked no account"]
  passed -->|"I'm in after all"| held
  passed -->|"Make your own event"| register["Register, returnTo Create"]
  held -->|"cancel"| poster
  held -->|"Email me a code"| code["Name and email, then eight boxes; the eighth digit signs in, Try again after a dropped connection: see auth.md section 4"]
  poster -->|"I already have an account"| login["Login, returnTo this invite"]
  code -->|"session appears"| membership{"Already on event?"}
  login -->|"signed in, back here; answer still held if chosen"| membership
  already -->|"sign in"| login
  membership -->|"yes, requested"| waiting
  membership -->|"host"| event
  membership -->|"guest with a held answer"| save["Save held answer on own RSVP, then event"]
  membership -->|"no, no held answer"| poster
  membership -->|"no, held answer"| accept[["accept_invite code"]]:::sys
  poster -->|"signed-in member taps an answer"| save
  poster -->|"signed-in stranger taps an answer"| accept
  accept --> res{"Result"}
  res -->|"42501 on an open link: removed, or the host declined their request"| INVE6["INV-E6: You can't join this event. Ask the host"]:::err
  res -->|"42501 or P0001 on a stopped link"| INVE16["INV-E16: The stopped card stays: expired, used up or full, not the real reason"]:::err
  res -->|"error with no code: never reached the database"| INVE1
  res -->|"P0001 invite_expired or invite_used_up, raced since the preview"| INVE7["INV-E7: This invite doesn't work, with the database's reason"]:::err
  res -->|"null: code vanished"| INVE2
  res -->|"event id"| joined[["Reads own RSVP"]]:::sys
  joined -->|"status requested"| waiting
  joined -->|"otherwise"| save
  save -->|"saved yes"| arrived(("Event page with one-time welcome celebration and address"))
  save -->|"saved maybe or no"| event
  save -->|"offline error"| INVE1
  waiting -->|"Go home"| home
  INVE16 -->|"Go home"| home
  INVE6 -->|"Go home"| home

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. What `accept_invite` does

```mermaid
flowchart TD
  %% src: 20261210000300_invite_full_event.sql accept_invite
  A(["accept_invite code"]) --> auth{"Signed in?"}
  auth -->|"no"| e28000(("28000 Not authenticated: the screen never calls it signed out"))
  auth -->|"yes"| lock[["Locks the invite row FOR UPDATE: two people can't take the last use"]]:::sys
  lock --> kind{"Shared link, one-person link, or neither?"}
  kind -->|"neither"| nul(("Returns null"))
  kind -->|"found"| rem{"In event_removed_guests?"}
  rem -->|"yes"| e42501(("42501 You were removed"))
  rem -->|"no"| has{"Host, or already has an RSVP row?"}
  has -->|"yes: INV-H3, INV-H5, INV-H6"| same(("Returns the event id, nothing changes, no use counted"))
  has -->|"no"| side{"Demo account and real event, or the other way round?"}
  side -->|"yes"| INVE34(("INV-E34: P0001 not_for_account"))
  side -->|"no"| full{"Going count at max_guests?"}
  full -->|"yes"| INVE8(("INV-E8: P0001 invite_full, page shows This event is full"))
  full -->|"no"| which{"Which link?"}
  which -->|"one-person"| used{"used_by set to someone else?"}
  used -->|"yes"| up1(("P0001 invite_used_up"))
  used -->|"no, or it's me: INV-H12"| claim[["Marks used_by and used_at"]]:::sys
  which -->|"shared"| exp{"Expired?"}
  exp -->|"yes"| e1(("P0001 invite_expired"))
  exp -->|"no"| max{"uses at max_uses?"}
  max -->|"yes"| up2(("P0001 invite_used_up"))
  max -->|"no"| inc[["uses + 1"]]:::sys
  inc --> appr{"requires_approval?"}
  appr -->|"yes"| req["Insert RSVP status requested"]
  appr -->|"no"| inv["Insert RSVP status invited"]
  claim -->|"one-person links never need approval"| inv
  req & inv --> trig[["Trigger notify_rsvp_change: host gets joined or join_requested in Activity"]]:::sys
  trig --> ret(("Returns the event id"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Asking to join, and the host's answer

```mermaid
flowchart TD
  %% src: events select policy uses private.is_event_guest, which excludes requested; [id].tsx reads their own RSVP and shows the waiting page
  R(["Guest with status requested opens /event/id from Home, Activity or a typed link"]) --> INVE28["INV-E28: Waiting to be let in. The host will let you know. Go home"]
  R -.->|"reads blocked: is_event_guest, get_event_addresses, chat policies, can_view_photos, can_invite exclude requested"| hidden["No event row, address, chat, photos, invite code or event change notes"]
  R -->|"reopens the invite link"| INVH5["INV-H5: Waiting screen again, see section 1"]
  R -->|"tries to change own status through the API"| INVE9["INV-E9: P0001 join_pending, The host hasn't let you in yet"]:::err
  R -->|"wants to take the request back"| INVE29["INV-E29: No button and no function: the request stays until the host answers"]:::err

  %% src: HostTools JoinRequests (a card each, three at most); src/components/GuestList.tsx Asked to join, under the All filter
  H(["Host: a request card on the event, or Who's coming, Asked to join"]) -->|"Let in"| ap[["approve_join"]]:::sys
  ap -->|"not the host"| INVE10["INV-E10: 42501 Only the host can let people in"]:::err
  ap -->|"row is no longer requested"| INVE11["INV-E11: Could not let them in: That person isn't asking to join"]:::err
  ap -->|"ok"| okA[["Status becomes invited; guest gets join_approved in Activity"]]:::sys
  okA -->|"haptic, list reloads"| guest(("INV-H4: Guest can open the event and answer I'm in, Maybe, Can't go"))

  H -->|"Decline, then confirm"| dc[["decline_join"]]:::sys
  H -->|"Decline, then cancel"| H
  dc -->|"not the host"| INVE10
  dc -->|"row is no longer requested"| INVE11
  dc -->|"ok: guest isn't told"| okD[["RSVP deleted; added to event_removed_guests"]]:::sys
  okD --> blocked(("The same link now gives INV-E6"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Sharing the link

```mermaid
flowchart TD
  %% src: src/app/event/[id].tsx shareInvite; get_invite_code, can_invite; src/lib/inviteAccess.ts canInvitePeople mirrors it
  S(["Event page"]) --> code[["get_invite_code: host always; a guest only if allow_guest_invites and status is not requested or no"]]:::sys
  code -->|"null"| none["No Share invite, no Invite people, no Link button"]
  code -->|"code"| btn["Guests: Share invite in •••. The host has no share button: Invite (section 5)"]
  code -->|"INV-E15: invited and re-sharing on"| IP
  btn -->|"tap"| plat{"Platform"}
  plat -->|"iPhone"| share["System share sheet: host invited you to title on date, web link (no date while an open event has no time set, #514)"]
  plat -->|"web with navigator.share"| wshare["Browser share sheet"]
  plat -->|"web without it"| prompt["window.prompt with the link to copy"]
  share & wshare -->|"cancelled: AbortError"| quiet(("Nothing shown"))
  share & wshare -->|"other failure"| INVE12["INV-E12: Share failed"]:::err

  %% src: [id].tsx canInvite gates the Invite people row and the sheet; HostTools Invite opens it for the host
  S -->|"Invite people row, or host's Invite tool"| IP["Invite people sheet: see section 5"]

  %% src: create_personal_invite has no caller in app/ or components/
  API(["API only: create_personal_invite"]) --> pi[["50 a day per person; one-person code"]]:::sys
  pi -->|"can_invite false"| INVE13["INV-E13: 42501 You can't invite people to this event"]:::err
  pi -->|"51st in a day"| INVE14["INV-E14: P0001 rate_limited"]:::err
  pi -->|"ok"| INVE30["INV-E30: No screen makes one-person links any more; old ones still work in accept_invite"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 5. Invite people: past people, circles, WhatsApp, Text

```mermaid
flowchart TD
  %% src: src/components/InvitePeople.tsx load on open: get_recent_people 60, circles, circle_members; drops anyone already on the event
  IP(["Invite people sheet opens"]) --> ld[["get_recent_people: people from past events you hosted or went to; your circles"]]:::sys
  ld -->|"nobody left"| INVE25["INV-E25: Once you've been to events with people, they'll show up here. Invite button disabled"]:::err
  ld -->|"people"| list["Ticks for each person; circle chips on top"]
  list -->|"tap a circle chip: adds members not already on the event"| list
  list -->|"tick one or more, Invite them"| inv[["invite_people, one transaction"]]:::sys
  inv -->|"refused: not 1 to 50 people"| INVE17["INV-E17: Could not invite, with the message"]:::err
  inv -->|"may no longer invite, e.g. re-sharing turned off since the page loaded"| INVE18["INV-E18: Could not invite"]:::err
  inv -->|"51st invite today: the whole call rolls back"| INVE20["INV-E20: Could not invite: You're doing that a lot"]:::err
  inv -->|"ok"| each{"For each person"}
  each -->|"already on, removed, muted you, or never shared an event"| INVE19["INV-E19: Skipped with a reason, not counted in the 50 a day; a mute shows as can't be invited right now"]:::err
  each -->|"otherwise"| ins[["RSVP invited; direct_invite note in their Activity; host's joined note is suppressed"]]:::sys
  ins & INVE19 --> done(("INV-H8: N people invited alert, with any skips; sheet closes"))

  %% src: InvitePeople saveCircle, shown once 2 or more are ticked
  list -->|"2 or more ticked, type a name, Save"| cc[["create_circle, then add_circle_member for each"]]:::sys
  cc -->|"name over 40 characters"| INVE24["INV-E24: Could not save"]:::err
  cc -->|"a member can't be added"| INVE31["INV-E31: Skipped silently, no message"]:::err
  cc -->|"ok"| INVH10(("INV-H10: Circle chip appears; ticks stay"))

  %% src: InvitePeople and ItsLive; src/lib/inviteHandOff.ts (useInviteHandOff)
  list -->|"WhatsApp, Text or Copy link"| sh[["get_invite_code: inviter, title and /invite/code"]]:::sys
  sh -->|"no code"| INVE22["INV-E22: Could not share"]:::err
  sh -->|"ok"| open{"Opens wa.me or sms with the message, or copies it"}
  open -->|"works"| INVH9(("INV-H9: Person picks the chat and sends it themselves"))
  open -->|"fails"| INVE23["INV-E23: Could not open it (Is WhatsApp installed? or no messages app), or Could not copy it"]:::err
  list -->|"Link, when a code exists"| lnk(("The same link as section 4"))

  API(["API only: propose_action, approve_action (older builds)"]) -->|"expired or already handled"| INVE21["INV-E21: P0001 expired or already_handled"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. Host: the link's settings

```mermaid
flowchart TD
  %% src: src/app/event/manage/[id].tsx; each change saves on its own
  E(["Host: Manage, Who can get in"]) --> form["Guest limit, Invite link expires, Link uses, Approve new people, Guests can share the link: each row shows its value"]
  form -->|"limit or uses: a number sheet with N joined so far"| sheet["Sheet with Save"]
  sheet -->|"outside 1 to 500, or 1 to 10,000 for uses"| INVE26["INV-E26: Save is off, with the range"]:::err
  form -->|"expiry: never, at the start, in 7 days"| up
  form -->|"a switch"| up
  sheet -->|"Save"| up[["events update (limit, guest sharing) or set_invite_limits (expiry, uses, approval)"]]:::sys
  form -->|"everything open and guest sharing off"| hint["Note: anyone you send the link to can still forward it"]
  up -->|"error"| rb["Could not save: event.md EVT-E42"]:::err
  up -->|"ok"| INVH11(("INV-H11: New limits apply to the next person who opens the link"))
  INVH11 -.->|"turned approval on"| apprOn["Only people who join after this wait; existing guests keep their status"]
  INVH11 -.->|"turned guest sharing off"| shareOff["Guests lose Share invite and Invite people at their next load"]
  INVH11 -.->|"guest limit below today's Going count"| INVE27["INV-E27: Nobody is removed; preview says full; new joiners get invite_full; Maybe still allowed"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- The link is always the web URL (`EXPO_PUBLIC_WEB_URL`), so it opens in a browser even on an iPhone with the app installed. Universal links need an Apple Developer account (not set up). Without the variable, `webUrl` and `shareInvite` fall back to the app's own scheme.
- Sharing: iPhone uses the system share sheet; the web uses `navigator.share` or a copy prompt.
- **Desktop (1024 px and wider):** guests who may share get Share invite in the top bar's •••; the host uses Invite, then Link.
- **Text hand-off:** `smsUrl` uses `sms:&body=` on iPhone and `sms:?body=` everywhere else. On a desktop browser what happens depends on the browser; wya only shows INV-E23 if opening throws.
- The emailed-code form and the Login screen are the same on both; see [auth.md](auth.md).

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| INV-H1 | Signed-out visitor opens a good link | Who invited you and the plan; each row hides when empty; an open event shows no date; the deposit before the answers; never the address | `InviteView.test.tsx`; `auth/invite.test.tsx` (v3, v2, v1); `tests/e2e/signed-out.spec.ts`; `rls_check.py` (v1, v2 and v3, note visibility and private fields) |
| INV-H2 | Chooses an answer, then signs in (code or password) | Link used only after choice; own RSVP gets answer; event opens | `tests/components/invite/InviteAnswerFlow.test.tsx`; `tests/e2e/invite.spec.ts`; `rls_check.py` ("accepting the invite returns the event id") |
| INV-H3 | Already a guest or the host reopens the link | Same event id, nothing changes | `tests/e2e/everyday.spec.ts` (INV-H3) |
| INV-H4 | Approval link: request, host lets in | `requested` → `invited`; guest told | `phase8/test_8_01_invite_hardening.py` ("host approves", "…and they become 'invited'", "…and can now read the event"); `tests/e2e/host.spec.ts` ("the host lets in someone who asked to join") |
| INV-H5 | Requested person reopens the link | Waiting screen again; no second use counted | `tests/e2e/everyday.spec.ts` (INV-H5) |
| INV-H6 | Declined guest (`no`) reopens the link, even a stopped one | Event page as declined | `tests/e2e/everyday.spec.ts` (INV-H6) |
| INV-H7 | Signed out on a stopped link, already on the event, signs in | Back to the invite, then the event | `tests/e2e/everyday.spec.ts` (INV-H7) |
| INV-H8 | Invite people: tick past people, Invite | `invited` rows, `direct_invite` notes, skips listed | `test_8_08_agent_actions.py` ("approving invites the people you know", "Gary now has an invite", "…and an Activity item") |
| INV-H9 | WhatsApp, Text or Copy link hand-off | App opens with the message, or it is copied | `InvitePeople.test.tsx`, `ItsLive.test.tsx` |
| INV-H10 | Save ticked people as a circle | Circle chip appears | `test_8_08` ("host makes a circle", "…adds Gary") |
| INV-H11 | Host changes link settings in Manage | Saved one at a time | `Manage.test.tsx`; `tests/e2e/host.spec.ts` (guest limit); `atomic_create.py` ("the host's edit saves"); `test_8_01` ("host can limit an invite link to one use") |
| INV-H12 | One-person link reopened by the person who claimed it | Open, not used up | `test_8_01` ("the person it's for can use it"); none for reopening |
| INV-H13 | Can't go without joining (signed out, or signed in on an approval link) | "Let the host know?" sheet, then G6; `decline_invite` writes a `link_declines` row the host sees in Who's coming (italics, "no account", "Someone" without a name); no `accept_invite`, no request, no email step. On approval links too: the host is told (owner decision, 2026-12-20, #351) | `tests/components/invite/InviteAnswerFlow.test.tsx`; `tests/components/event/GuestList.test.tsx`; `rls_check.py` ("Can't go without an account" section); `tests/e2e/invite.spec.ts` ("Can't go without an account") |
| INV-E1 | Network failure on preview or accept | "Couldn't open the invite", Try again; held answer retries | `tests/components/event/InviteScreen.test.tsx` |
| INV-E2 | Wrong code or deleted event | "This invite doesn't work" | `rls_check.py` ("invalid invite code previews nothing") |
| INV-E3 | Expired link | Stopped-link screen; accept refused `invite_expired` | `test_8_01` ("an expired link is refused with invite_expired") |
| INV-E4 | Used-up link, or one-person link already used | Stopped-link screen; `invite_used_up` | `test_8_01` ("the second is refused with invite_used_up", "a personal link works only once") |
| INV-E5 | Link shows full | "This event is full" | none for the preview state |
| INV-E6 | Removed guest or declined requester opens the link | "You can't join this event" (doesn't say which) | `rls_check.py` ("removed guest can't rejoin with the invite link"); `test_8_01` ("a declined person can't ask again") |
| INV-E7 | Link stops between preview and accept | Database reason shown | none |
| INV-E8 | Signed-in stranger opens a full link | Refused `invite_full` (fixed in #228); "This event is full" card, no RSVP row | `test_8_01` ("a full event refuses a newcomer's invite with invite_full", "…who gets no RSVP row", "someone already on a full event still gets in") |
| INV-E9 | Requester changes own status through the API | `join_pending` | none by hint; `test_8_01` ("a requested person can't read the event" and the read checks) |
| INV-E10 | Non-host approves or declines | 42501 | `test_8_01` ("only the host can approve") |
| INV-E11 | Approve or decline someone no longer asking | "That person isn't asking to join" | none |
| INV-E12 | Share sheet fails | "Share failed" | none |
| INV-E13 | One-person link without the right to invite (API only now) | 42501 | `rls_check.py` ("declined: no one-person invite"); `test_8_01` ("strangers can't make personal links") |
| INV-E14 | 51st one-person link in a day (API only now) | `rate_limited` | none |
| INV-E15 | Invited (unanswered) guest with re-sharing on | Share invite and Invite people both show (#236, approved) | `app_logic.mjs` ("invite sharing includes unanswered guests only when the host permits it"); `rls_check.py` ("unanswered invitee gets the share code") |
| INV-E16 | Signed-in removed or refused person on a stopped link | The link's own card (expired, used up, full), not "You can't join" | none |
| INV-E17 | `invite_people` refused | "Could not invite" with the message | `rls_check.py` ("logged-out visitors can't call invite_people", "inviting more than 50 people is refused") |
| INV-E18 | Direct invite when the person may no longer invite | "Could not invite" (part of INV-E17) | `rls_check.py` ("a guest can't invite while the host has switched guest invites off") |
| INV-E19 | Ticked person already on, removed, muted, or not connected | Skipped with a reason in the alert, not counted in the daily limit | `test_8_08` ("…and skips people you don't (not_connected)", "someone removed from the event isn't invited back", "a muted invite is skipped as 'unavailable' (the mute stays private)"); `rls_check.py` ("someone added mid-call is skipped as already on, even at the daily limit") |
| INV-E20 | 51st direct invite in a day | Whole batch refused, nobody invited | none |
| INV-E21 | Proposal expired or approved twice (API only) | Refused | `test_8_08` ("an expired proposal can't be approved", "it can't run twice", "a cancelled proposal can't be approved") |
| INV-E22 | WhatsApp or Text without the right to share | "Could not share" | none |
| INV-E23 | WhatsApp, the messages app or the clipboard fails | "Could not open it" or "Could not copy it" | `InvitePeople.test.tsx`, `ItsLive.test.tsx` |
| INV-E24 | Circle name over 40 characters | "Could not save" | none |
| INV-E25 | No past people to show | Empty text; Invite disabled until someone is ticked | none |
| INV-E26 | Limit or uses out of range | Save is off and the range is shown | `tests/components/event/Manage.test.tsx` |
| INV-E27 | Guest limit lowered below today's Going | Nobody removed; new joiners refused | none |
| INV-E28 | Requested person opens the event page | "Waiting to be let in", with no event details (#399) | `EventPage.test.tsx` ("someone waiting to be let in…"), `money-bills.spec.ts`; `test_8_01` ("a requested person can't read the event", "…or its address", "…or post in its chat") |
| INV-E29 | Requested person wants to take the request back | No way to; waits for the host | none (gap) |
| INV-E30 | One-person links have no screen | Only reachable through the API | none |
| INV-E32 | No-account decline refused: wrong or stopped link, a signed-in caller already on the event (`already_member`), 11th in 10 minutes on one link, more declines than the link has places (its max uses, 1 for a one-person link, else 50), name over 60 or note over 280 | The database's reason in the sheet; nothing recorded | `rls_check.py` ("the cap holds", "the rate limit holds", "an expired link takes no decline", "a wrong code is refused", "someone on the event can't decline through the link"); `InviteAnswerFlow.test.tsx` ("a refusal…") |
| INV-E33 | Someone who said no without an account later says I'm in | Their no-account row stays on the host's list beside their real answer (the two can't be linked) | none (known gap) |
| INV-E31 | A circle member can't be added | Skipped with no message | `test_8_08` ("…but not a stranger") for the refusal; none for the screen |
| INV-E34 | A demo account (#150) and a real event, or the other way round, by link or directly | "This isn't open to your account"; no RSVP, request or debt is made | `rls_check.py` ("Demo accounts") |
