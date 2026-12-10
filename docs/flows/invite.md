# Invite link

What happens when someone opens `https://wya.expo.app/invite/<code>`: signed out or in, already on the event, a bad or stopped link, and links that need the host's approval (status `requested`).

Sources: `app/invite/[code].tsx` (`InviteScreen`), `components/EmailCodeSignIn.tsx`, `app/event/[id].tsx` (`approveJoin`, `declineJoin`), `components/GuestList.tsx`, `components/InviteSettings.tsx`, `components/InvitePeople.tsx`. Database: `get_invite_preview` (`20261018000200_posters.sql`), `accept_invite`, `approve_join`, `decline_join`, `set_invite_limits`, `rsvp_join_guard` (`20261017000100_invite_hardening.sql`), `create_personal_invite`, `can_invite`, `get_invite_code` (`20261207000300_declined_and_phone.sql`), `notify_rsvp_change` (`20261017000800_agent_actions.sql`).

Legend: [README](README.md#how-to-read-these).

## 1. Opening the link

```mermaid
flowchart TD
  %% src: app/invite/[code].tsx load, rpc get_invite_preview (works signed out, never returns the address)
  O(["Opens /invite/code, any device, signed in or out"]) --> pv[["get_invite_preview code"]]:::sys
  pv -->|"network or PostgREST error"| INVE1["INV-E1: Couldn't open the invite. Try again"]:::err
  INVE1 -->|"Try again"| pv
  pv -->|"no row: wrong code or event deleted"| INVE2["INV-E2: This invite doesn't work. Ask the host for a new one"]:::err
  pv -->|"row"| st{"link_status"}

  %% src: get_invite_preview link_status cases
  st -->|"expired: past expires_at"| INVE3["INV-E3: This invite has expired"]:::err
  st -->|"used_up: uses reached max_uses, or one-person link taken by someone else"| INVE4["INV-E4: This invite is used up"]:::err
  st -->|"full: Going count reached max_guests and the viewer has no RSVP"| INVE5["INV-E5: This event is full"]:::err
  st -->|"open"| signed{"Signed in?"}

  %% src: [code].tsx, stopped links still offer sign-in for people already on the event
  INVE3 & INVE4 & INVE5 --> stopped{"Signed in?"}
  stopped -->|"no"| already["I'm already on it: sign in, returnTo this invite"]
  stopped -->|"yes"| accept
  INVE2 -->|"Go home"| home(("Home or Welcome"))

  signed -->|"no"| poster["Poster, host, going and maybe counts, the address shows once you're in"]
  poster -->|"Continue with email to RSVP, or to ask to join"| code["Emailed code form: see auth.md section 4"]
  poster -->|"I already have an account"| login["Login, returnTo this invite"]
  code -->|"session appears"| accept
  login -->|"signed in, back here"| accept
  already --> login

  signed -->|"yes"| accept[["accept_invite code"]]:::sys
  accept --> res{"Result"}
  res -->|"42501: removed, or the host declined their request"| INVE6["INV-E6: You can't join this event. Ask the host"]:::err
  res -->|"error with no code: never reached the database"| INVE1
  res -->|"P0001 invite_expired or invite_used_up, raced since the preview"| INVE7["INV-E7: This invite doesn't work, with the database's reason"]:::err
  res -->|"null: code vanished"| INVE2
  res -->|"event id"| mine[["Reads own rsvps row"]]:::sys
  mine -->|"status requested"| waiting["Waiting: host will let you know"]
  mine -->|"any other status"| event(("Event page"))
  waiting -->|"Go home"| home

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. What `accept_invite` does

```mermaid
flowchart TD
  %% src: 20261017000100_invite_hardening.sql accept_invite
  A(["accept_invite code, signed in"]) --> lock[["Locks the invite row FOR UPDATE: two people can't take the last use"]]:::sys
  lock --> kind{"Shared link, one-person link, or neither?"}
  kind -->|"neither"| nul(("Returns null"))
  kind -->|"found"| rem{"In event_removed_guests?"}
  rem -->|"yes"| e42501(("42501 You were removed"))
  rem -->|"no"| has{"Host, or already has an RSVP row?"}
  has -->|"yes"| same(("Returns the event id, nothing changes"))
  has -->|"no"| full{"Going count at max_guests?"}
  full -->|"yes"| INVE8(("INV-E8: P0001 invite_full, page shows This event is full"))
  full -->|"no"| which{"Which link?"}
  which -->|"one-person"| used{"used_by set to someone else?"}
  used -->|"yes"| up1(("P0001 invite_used_up"))
  used -->|"no"| claim[["Marks used_by and used_at"]]:::sys
  which -->|"shared"| exp{"Expired?"}
  exp -->|"yes"| e1(("P0001 invite_expired"))
  exp -->|"no"| max{"uses at max_uses?"}
  max -->|"yes"| up2(("P0001 invite_used_up"))
  max -->|"no"| inc[["uses + 1"]]:::sys
  inc --> appr{"requires_approval?"}
  appr -->|"yes"| req["Insert RSVP status requested"]
  appr -->|"no"| inv["Insert RSVP status invited"]
  claim --> inv
  req & inv --> trig[["Trigger notify_rsvp_change: host gets joined or join_requested in Activity"]]:::sys
  trig --> ret(("Returns the event id"))


  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Asking to join, and the host's answer

```mermaid
flowchart TD
  %% src: app/event/[id].tsx, rsvp status requested shows a waiting card instead of RsvpBar
  R(["Guest with status requested opens the event"]) --> card["Card: host will let you know"]
  R -.->|"reads blocked: is_event_guest, get_event_addresses, chat policies exclude requested"| hidden["No address, chat, photos, invite code or event changes"]
  R -->|"tries to change own status through the API"| INVE9["INV-E9: P0001 join_pending, The host hasn't let you in yet"]:::err

  %% src: components/GuestList.tsx Asking to join section; [id].tsx approveJoin, declineJoin
  H(["Host: Guests sheet, Asking to join"]) -->|"Let in"| ap[["approve_join"]]:::sys
  ap -->|"not the host"| INVE10["INV-E10: 42501 Only the host can let people in"]:::err
  ap -->|"row is no longer requested"| INVE11["INV-E11: That person isn't asking to join"]:::err
  ap -->|"ok"| okA[["Status becomes invited; guest gets join_approved in Activity"]]:::sys
  okA --> guest(("Guest sees the event and answers I'm in, Maybe, Can't go"))

  H -->|"Decline, then confirm"| dc[["decline_join"]]:::sys
  dc -->|"not the host"| INVE10
  dc -->|"row is no longer requested"| INVE11
  dc -->|"ok"| okD[["RSVP deleted; added to event_removed_guests"]]:::sys
  okD --> blocked(("The same link now gives INV-E6"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Sharing an invite

```mermaid
flowchart TD
  %% src: app/event/[id].tsx shareInvite, canInvite; get_invite_code, can_invite
  S(["Event page"]) --> code[["get_invite_code: host always; a guest only if allow_guest_invites and status is not requested or no"]]:::sys
  code -->|"null"| none["No share button, no link in Invite people"]
  code -->|"code"| btn["Share icon on the poster"]
  btn -->|"tap"| plat{"Platform"}
  plat -->|"iPhone"| share["System share sheet with the web link"]
  plat -->|"web with navigator.share"| wshare["Browser share sheet"]
  plat -->|"web without it"| prompt["window.prompt with the link to copy"]
  share & wshare -->|"cancelled: AbortError"| quiet(("Nothing shown"))
  share & wshare -->|"other failure"| INVE12["INV-E12: Share failed"]:::err

  %% src: components/InvitePeople.tsx, create_personal_invite
  S -->|"Invite people row: host, or guest who is invited, Going or Maybe with re-sharing on"| IP["Invite people sheet: past people, circles, WhatsApp, SMS"]
  IP -->|"one-person link"| pi[["create_personal_invite: 50 a day per person"]]:::sys
  pi -->|"can_invite false"| INVE13["INV-E13: 42501 You can't invite people to this event"]:::err
  pi -->|"rate limit"| INVE14["INV-E14: rate_limited"]:::err

  code -->|"INV-E15: invited and re-sharing on"| IP

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## Platform differences

- The link is always the web URL (`EXPO_PUBLIC_WEB_URL`), so it opens in a browser even on an iPhone with the app installed. Universal links need an Apple Developer account (not set up).
- Sharing: iPhone uses the system share sheet; the web uses `navigator.share` or a copy prompt.
- The pledge note on the poster ("Saying I'm in is a $X pledge") only appears on legacy pledge events; new events are created with `deposit_mode: 'none'`.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| INV-H1 | Signed-out visitor opens a good link | Poster, counts, no address | `rls_check.py` ("invite preview shows the event title", "…hides the address", "…counts guests without naming them") |
| INV-H2 | Signs in (code or password) and accepts | RSVP `invited`; lands on the event; host told | `rls_check.py` ("accepting the invite returns the event id", "host is notified when a guest joins"); manual `TWO_DEVICE_TEST.md` §2 |
| INV-H3 | Already a guest or the host reopens the link | Same event id, nothing changes | none directly (every test helper re-accepts, `phase8/_harness.py`) |
| INV-H4 | Approval link: request, host lets in | `requested` → `invited`; guest told | `phase8/test_8_01_invite_hardening.py` ("host approves", "…and can now read the event") |
| INV-E1 | Network failure on preview or accept | "Couldn't open the invite", Try again | none |
| INV-E2 | Wrong code or deleted event | "This invite doesn't work" | `rls_check.py` ("invalid invite code previews nothing", "an invalid code returns nothing") |
| INV-E3 | Expired link | Stopped-link screen; accept refused `invite_expired` | `test_8_01` ("an expired link is refused with invite_expired") |
| INV-E4 | Used-up link, or one-person link already used | Stopped-link screen; `invite_used_up` | `test_8_01` ("the second is refused with invite_used_up", "a personal link works only once") |
| INV-E5 | Link shows full | "This event is full" | none for the preview state |
| INV-E6 | Removed guest or declined requester opens the link | "You can't join this event" (doesn't say which) | `rls_check.py` ("removed guest can't rejoin with the invite link"); `test_8_01` ("a declined person can…") |
| INV-E7 | Link stops between preview and accept | Database reason shown | none |
| INV-E8 | Signed-in stranger opens a full link | Refused `invite_full` (fixed in #228); "This event is full" card, no RSVP row | `test_8_01` ("a full event refuses a newcomer's invite with invite_full", "someone already on a full event still gets in") |
| INV-E9 | Requester changes own status through the API | `join_pending` | none by hint; `test_8_01` ("a requested person can…" read checks) |
| INV-E10 | Non-host approves or declines | 42501 | `test_8_01` ("only the host can approve") |
| INV-E11 | Approve or decline someone no longer asking | "That person isn't asking to join" | none |
| INV-E12 | Share sheet fails | "Share failed" | none |
| INV-E13 | One-person link without the right to invite | 42501 | `rls_check.py` ("declined: no one-person invite") |
| INV-E14 | 51st one-person link in a day | `rate_limited` | none |
| INV-E15 | Invited (unanswered) guest with re-sharing on | Share icon and Invite people row both show (#236, approved) | `app_logic.mjs` ("invite sharing includes unanswered guests only when the host permits it"); `rls_check.py` ("unanswered invitee gets the share code") |
