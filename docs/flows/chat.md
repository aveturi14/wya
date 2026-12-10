# Chat

The event chat: who can read and post, text and image messages, slash commands, and the cards they post (poll, split, plan). Bill cards and collection cards also show here; their flows are in [bills.md](bills.md) and [collections.md](collections.md).

Sources: `app/event/[id].tsx` (`handleSendMessage`, `runCommand`, `handlePickChatImage`, `sendSplit`, the `chat:<id>` Realtime channel), `components/event/EventChat.tsx`, `components/event/SplitWhoSheet.tsx`, `components/chat/PollCard.tsx`, `SplitCard.tsx`, `PlanCard.tsx`, `lib/commands.ts` (`parseCommand`, `suggestCommands`), `lib/billText.ts`, `app/(tabs)/chats.tsx`. Database: `can_chat` and the `chat_messages` policies and column grant (`20261010000200_access_control.sql`, `20261017000000_phase8_foundations.sql`), `create_poll`, `vote_poll`, `close_poll` (`20261017000200_polls.sql`), `create_split_core` (`20261019000100_wallet.sql`), `cancel_split` (`20261017000300_splits.sql`), `require_payid` (`20261208000000_payid_required.sql`), `post_plan`, `add_plan_item`, `delay_plan_item`, `remove_plan_item` (`20261017000900_plans.sql`), `remind_unanswered` (`20261017000600_nudges.sql`), `mark_chat_read` (`20261010000500_chats_and_activity.sql`).

Legend: [README](README.md#how-to-read-these). The `@wya` assistant (8.10) is out of scope.

## 1. Opening the chat and sending

```mermaid
flowchart TD
  %% src: app/(tabs)/chats.tsx lists get_my_chats; tapping opens /event/id?tab=chat
  C(["Chats tab, or the Chat tab on an event"]) --> can{"Host, or RSVP yes or maybe?"}
  can -->|"no: invited, declined, requested"| lock["Chat is for people who are coming. Say I'm in or Maybe"]
  can -->|"yes"| load[["Loads messages with sender profiles; mark_chat_read; subscribes to chat, poll votes, plan, bill claims"]]:::sys
  load --> list["Messages, day breaks, cards"]
  list -->|"new message from someone else, live"| list

  list -->|"types text and Send"| cmd{"Starts with / ?"}
  cmd -->|"no"| ins[["chat_messages insert kind text"]]:::sys
  ins -->|"ok"| list
  ins -->|"refused, e.g. status changed to Can't go meanwhile, or offline"| CHATE1["CHAT-E1: Could not send; the draft stays in the box to try again"]:::err
  CHATE1 -->|"Send again"| ins
  cmd -->|"yes"| slash(("Slash command: section 2"))

  %% src: [id].tsx handlePickChatImage
  list -->|"image button"| pick["Photo library"]
  pick -->|"cancelled"| list
  pick -->|"picked"| shr[["Shrink to 2560 px JPEG, upload to event-images chat/my-id/"]]:::sys
  shr -->|"upload fails"| CHATE2["CHAT-E2: Could not send image"]:::err
  shr -->|"ok"| insI[["chat_messages insert kind image"]]:::sys
  insI -->|"refused"| rmI[["Removes the uploaded file"]]:::sys
  rmI --> CHATE2
  insI -->|"ok"| list
  list -->|"tap an image"| lb["Full-screen viewer, swipe between chat images"]

  CHATE3["CHAT-E3: Inserting a card kind, another user's id, or data or created_at through the API"]:::err
  ins -.->|"API only"| CHATE3

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Slash commands

`suggestCommands` lists matches above the box while you type `/word` with no space; host-only commands are hidden from guests.

```mermaid
flowchart TD
  %% src: lib/commands.ts parseCommand; [id].tsx runCommand
  S(["Text starting with /"]) --> known{"A command this person can use?"}
  known -->|"no, e.g. /pol, or /remind as a guest"| CHATE4["CHAT-E4: There's no /x. Did you mean ...? or Type /help"]:::err
  known -->|"help"| help["Alert listing commands for host or guest"]
  known -->|"poll"| pp{"2 to 6 options, question up to 120, options up to 60?"}
  pp -->|"no"| CHATE5["CHAT-E5: Almost, with the rule broken"]:::err
  pp -->|"yes"| cp[["create_poll, 10 per event per hour"]]:::sys
  cp -->|"not host, yes or maybe; or rate limit"| CHATE6["CHAT-E6: Could not start the poll"]:::err
  cp -->|"ok"| pcard(("Poll card posted: section 3"))

  known -->|"split with an amount"| sp{"Amount 0.01 to 10,000 and note up to 80?"}
  sp -->|"no"| CHATE5
  sp -->|"yes"| who["Split with: everyone Going is ticked, payer can't be unticked"]
  who -->|"Split, 2+ people"| cs[["create_split"]]:::sys
  cs -->|"payer has no PayID"| CHATE7["CHAT-E7: payid_required, offers to add a PayID in You"]:::err
  cs -->|"payer not Going, or someone picked isn't Going"| CHATE8["CHAT-E8: Only people going can split a bill"]:::err
  cs -->|"shares don't add up, negative, or 20 per event per hour"| CHATE9["CHAT-E9: Could not split the bill"]:::err
  cs -->|"ok"| scard(("Split card posted; each person gets split_owed in Activity: section 4"))
  known -->|"split alone"| bills(("Opens the Bills tab: bills.md"))

  known -->|"bill alone"| bills
  known -->|"bill with lines"| bt{"At least one line with a price?"}
  bt -->|"no"| CHATE10["CHAT-E10: Almost, add each thing with its price"]:::err
  bt -->|"yes"| cb[["create_bill: draft with the typed lines"]]:::sys
  cb -->|"error"| CHATE11["CHAT-E11: Couldn't start the bill"]:::err
  cb -->|"ok"| receipt(("Opens /receipt/id as a draft: bills.md"))

  known -->|"plan"| pl[["post_plan, 10 per event per hour"]]:::sys
  pl -->|"error"| CHATE12["CHAT-E12: Could not show the plan"]:::err
  pl -->|"ok"| plcard(("Plan card posted: section 5"))
  known -->|"here"| here(("check_in: event.md section 3"))
  known -->|"remind, host only"| rm[["remind_unanswered: invited and maybe guests get rsvp_reminder"]]:::sys
  rm -->|"second time within 12 hours"| CHATE13["CHAT-E13: Already reminded. Once every 12 hours"]:::err
  rm -->|"ok"| rmok(("Reminder sent: N people got a nudge"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Poll card

```mermaid
flowchart TD
  %% src: components/chat/PollCard.tsx; vote_poll, close_poll
  P(["Poll card"]) -->|"tap an option"| vp[["vote_poll: single choice replaces your vote"]]:::sys
  vp -->|"closed"| CHATE14["CHAT-E14: poll_closed"]:::err
  vp -->|"no longer allowed to chat"| CHATE15["CHAT-E15: Poll not found"]:::err
  vp -->|"two options on a single-choice poll, or not an option"| CHATE16["CHAT-E16: Could not vote"]:::err
  vp -->|"ok"| live[["Everyone's card reloads through Realtime poll_votes"]]:::sys
  P -->|"Close: whoever started it, or the host"| cl[["close_poll"]]:::sys
  cl -->|"someone else"| CHATE17["CHAT-E17: 42501 Only the person who started the poll, or the host"]:::err
  cl -->|"ok"| closed(("Closed chip, winner marked; no more votes"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Split card

```mermaid
flowchart TD
  %% src: components/chat/SplitCard.tsx, get_split
  K(["Split card"]) --> me{"Who am I on it?"}
  me -->|"I owe, status owed or disputed"| pay["Pay button"]
  pay --> paypage(("Pay page: dues.md"))
  me -->|"payer"| payer["People and their status"]
  payer -->|"Didn't get it, on someone who said they paid"| dp[["dispute_payment"]]:::sys
  dp -->|"not paid yet, or not the payer"| CHATE18["CHAT-E18: Could not update"]:::err
  dp -->|"ok"| owed(("They owe it again and are told"))
  payer -->|"Cancel split, then confirm"| cx[["cancel_split"]]:::sys
  cx -->|"not the payer"| CHATE19["CHAT-E19: 42501 Only the person who paid can cancel"]:::err
  cx -->|"ok"| waived(("Owed and disputed shares waived; paid ones stay; card says cancelled"))
  me -->|"not in the split"| view["Read only"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 5. Plan card

```mermaid
flowchart TD
  %% src: components/chat/PlanCard.tsx, get_plan
  L(["Plan card: what happens when"]) -->|"Add: name and minutes"| ad[["add_plan_item"]]:::sys
  ad -->|"name over 60, minutes outside 5 to 720, or 8 items already"| CHATE20["CHAT-E20: Could not update the plan"]:::err
  ad -->|"ok"| reload[["Everyone's plan cards reload through Realtime plan_items"]]:::sys
  L -->|"Running late: delay an item"| dl[["delay_plan_item"]]:::sys
  dl -->|"would make it under 5 min or over 12 h"| CHATE20
  dl -->|"ok"| reload
  L -->|"Remove, then confirm"| rmv[["remove_plan_item"]]:::sys
  rmv -->|"not whoever added it or the host"| CHATE21["CHAT-E21: 42501 Only whoever added it, or the host"]:::err
  rmv -->|"ok"| reload
  reload --> conflict(("Items run back to back; a fixed-time item that overlaps is flagged"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Keyboard:** on iPhone the chat uses `KeyboardAvoidingView` with padding and scrolls to the end when the keyboard opens; the web input is a single line.
- **Images:** iPhone reads the file with `expo-file-system`; the web uses `fetch` on the `blob:` URL (`lib/upload.ts`). Both shrink to 2560 px first.
- **Alerts** for commands use `showAlert`, which works on both.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| CHAT-H1 | Going or Maybe guest reads and posts text | Message appears for everyone, live | `rls_check.py` ("can read the event chat"); manual `TWO_DEVICE_TEST.md` §3 |
| CHAT-H2 | Image message | Uploaded, shown, opens full screen | none |
| CHAT-H3 | `/poll`, vote, close | Card, counts, closed | `phase8/test_8_02_polls.py` ("a Going guest can start a poll", "the host can close a poll", "no votes after closing") |
| CHAT-H4 | `/split 120 Dinner` with some people | Card; debts for the others; payer absorbs the odd cent | `phase8/test_8_03_splits.py` ("a Going guest splits a $100 bill", "Gary splits $20 of beers with Jo only") |
| CHAT-H5 | `/plan`, add, delay, remove | Plan updates for everyone | `phase8/test_8_09_plans.py` ("a Going guest adds dinner", "dinner runs 45 minutes over") |
| CHAT-H6 | `/remind` as host | Invited and Maybe guests nudged | `phase8/test_8_06_nudges.py` |
| CHAT-H7 | Command parsing | Right command, or a clear error | `supabase/tests/app_logic.mjs` ("commands: split, poll, and not a command", "commands: empty and bad input") |
| CHAT-E1 | Text insert refused or offline | "Could not send" alert; the draft stays (fixed in #222) | none: app screen, checked by hand in #222 |
| CHAT-E2 | Image upload or insert fails | "Could not send image"; orphan file removed | none |
| CHAT-E3 | Card kind, other user's id, or `data` through the API | Refused | `phase8/test_8_00_foundations.py`; `test_s1_1_collections.py` ("clients can't post a collect card") |
| CHAT-E4 | Unknown command, or host-only as guest | Suggestion or /help | `app_logic.mjs` (parser) |
| CHAT-E5 | Poll or split text breaks a rule | "Almost…" | `app_logic.mjs` |
| CHAT-E6 | Poll by someone who can't chat, or over 10 an hour | Refused | `test_8_02` ("someone who can't…", "strangers can't…") |
| CHAT-E7 | Split without a PayID | Offer to add one | `test_8_03` ("a payer without a PayID can't split") |
| CHAT-E8 | Split including someone not Going | Refused | `test_8_03` ("people who aren't Going can't be added to a split", "strangers can't split a bill on the event") |
| CHAT-E9 | Shares don't add up, negative, or over 20 an hour | Refused | `test_8_03` ("custom shares that don't add up are refused", "a negative share is refused…") |
| CHAT-E10 | `/bill` with no priced line | "Almost…" | `app_logic.mjs` ("bill text: empty, and a part with no amount") |
| CHAT-E11 | `create_bill` fails | "Couldn't start the bill" | `atomic_create.py` ("a bad line leaves no empty draft") |
| CHAT-E12 | `/plan` refused | Message | none |
| CHAT-E13 | Second `/remind` within 12 h | "Already reminded" | `test_8_06` ("a second /remind within 12 h is refused") |
| CHAT-E14 | Vote on a closed poll | `poll_closed` | `test_8_02` ("no votes after closing") |
| CHAT-E15 | Vote after losing chat access | "Poll not found" | `test_8_02` ("strangers can't…") |
| CHAT-E16 | Two choices on a single-choice poll | Refused | `test_8_02` ("two choices on a single-choice poll are refused") |
| CHAT-E17 | Someone else closes a poll | 42501 | none |
| CHAT-E18 | Dispute a share not yet marked paid | Refused | `test_8_03` ("only the person owed can dispute it") |
| CHAT-E19 | Non-payer cancels a split | 42501 | `test_8_03` ("only the payer can cancel a split") |
| CHAT-E20 | Plan item breaks a limit | Refused | `test_8_09` ("a plan stops at 8 items") |
| CHAT-E21 | Remove someone else's plan item as a guest | 42501 | `test_8_09` ("you can't…") |
