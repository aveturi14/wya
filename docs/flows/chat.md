# Chat

The event chat: who can read and post, text and image messages, slash commands, and the cards they post (poll, split, plan). Also the Chats tab and its unread counts. Bill cards and collection cards also show here; their flows are in [bills.md](bills.md) and [collections.md](collections.md).

Sources: `src/app/event/[id].tsx` (`canChat`, `isGoing`), `src/hooks/useEventChat.ts` (`send`, `runCommand`, `pickImage`, `fetchMessages`, `appendMessage`, `markRead`, the `chat:<id>` Realtime channel), `src/components/event/ChatTab.tsx`, `src/components/money/AskSheet.tsx`, `src/components/event/EventChat.tsx` (`ChatBubble`, `DRAWN_KINDS`), `src/components/event/SplitWhoSheet.tsx`, `src/components/chat/PollCard.tsx`, `SplitCard.tsx`, `SplitPeople.tsx`, `ReceiptCard.tsx`, `LiveIn.tsx`, `ChatPane.tsx`, `src/lib/commands.ts` (`COMMANDS`, `parseCommand`, `suggestCommands`), `src/lib/billText.ts`, `src/lib/payidPrompt.ts`, `src/app/(tabs)/chats.tsx` (D7), `src/hooks/useUnread.tsx`. Database: `can_chat` and the `chat_messages` policies (`20261010000200_access_control.sql`, `20261017000000_phase8_foundations.sql`), the column grant, kind, sender and body checks (`20261017000000_phase8_foundations.sql`), `chat_messages_image_path_own` (`20261012000100_chat_images.sql`), the `event-images` size limit (`20261208000200_image_bucket_limits.sql`), `hit_rate_limit` (`20261017000000_phase8_foundations.sql`), `create_poll`, `vote_poll`, `close_poll`, `get_poll_results` (`20261017000200_polls.sql`), `create_split` (`20261017001000_receipts.sql`), `create_split_core` (`20261019000100_wallet.sql`), `get_split` (`20261210074600_split_shows_confirmed.sql`), `cancel_split` (`20261017000300_splits.sql`), `dispute_payment` (`20261210071359_confirmed_payments_final.sql`), `require_payid` (`20261208000000_payid_required.sql`), `get_plan`, `add_plan_item`, `delay_plan_item`, `remove_plan_item` (`20261017000900_plans.sql`), `mark_chat_read` (`20261010000500_chats_and_activity.sql`), `get_my_chats` (`20261022000000_collection_links.sql`).

Legend: [README](README.md#how-to-read-these). The `@wya` assistant (8.10) is out of scope; its `bot` messages are only drawn as a wya bubble.

## 1. Opening the chat and sending

```mermaid
flowchart TD
  %% src: src/app/(tabs)/chats.tsx lists get_my_chats; tapping opens /event/id?tab=chat
  C(["Chats tab, or the Chat tab on an event"]) --> can{"Host, or RSVP yes or maybe?"}
  can -->|"no: invited, declined, requested"| lock["CHAT-E24: Chat is for people who are coming. Say I'm in or Maybe"]
  can -->|"yes"| load[["Loads the newest 1,000 messages with sender profiles; mark_chat_read; subscribes to chat, poll votes, plan, bill claims"]]:::sys
  load --> list["Messages, Today or a date, your bubbles in ink, outlined cards; live arrivals fade in"]
  load -->|"error"| CHATE52["CHAT-E52: Couldn't load this chat, with Try again; messages already shown stay"]:::err
  list -->|"live connection back after a drop"| load
  list -->|"new message from someone else, live"| append[["Fetch that message; mark_chat_read again"]]:::sys
  append --> list

  list -->|"types text and Send"| cmd{"Starts with / ?"}
  cmd -->|"no"| ins[["chat_messages insert kind text"]]:::sys
  ins -->|"ok"| echo["Own bubble appears when Realtime echoes the insert"]
  echo --> list
  ins -.->|"live connection down"| CHATE29["CHAT-E29: Own message shows once the connection is back. A double tap on Send posts once"]:::err
  ins -->|"refused, e.g. status changed to Can't go meanwhile, or offline"| CHATE1["CHAT-E1: Could not send; the draft stays in the box to try again"]:::err
  CHATE1 -->|"Send again"| ins
  ins -->|"a blocked word"| CHATE51["CHAT-E51: Refused with blocked_word; the draft stays"]:::err
  ins -->|"over 30 a minute on this event, or over 4,000 characters"| CHATE40["CHAT-E40: Could not send, with the reason; the draft stays"]:::err
  cmd -->|"yes"| slash(("Slash command: section 2"))

  %% src: src/hooks/useEventChat.ts pickImage
  list -->|"+, disabled while an image is sending"| plus["CHAT-H16: Photo or Poll (Poll puts /poll in the box)"]
  plus -->|"Photo"| pick["Photo library"]
  pick -->|"cancelled"| list
  pick -->|"picked"| shr[["Shrink to 2560 px JPEG, upload to event-images chat/my-id/"]]:::sys
  shr -->|"upload fails: offline, over 5 MB"| CHATE2["CHAT-E2: Could not send image"]:::err
  shr -->|"ok"| insI[["chat_messages insert kind image"]]:::sys
  insI -->|"refused"| rmI[["Removes the uploaded file"]]:::sys
  rmI --> CHATE2
  insI -->|"ok"| list
  list -->|"tap an image"| lb["Full-screen viewer, swipe between chat images"]

  %% src: EventChat ChatBubble; DRAWN_KINDS
  list -->|"a kind this version doesn't know"| CHATE30["CHAT-E30: Update wya to see this message"]:::err

  CHATE3["CHAT-E3: Inserting a card kind, another user's id, or data or created_at through the API"]:::err
  ins -.->|"API only"| CHATE3
  CHATE31["CHAT-E31: Image path in someone else's chat folder, an outside URL, or an empty message"]:::err
  insI -.->|"API only"| CHATE31

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Slash commands

`suggestCommands` lists matches above the box while you type `/word` with no space; tapping a suggestion puts `/name ` in the box. The Send button is disabled while a command is running. `/remind`, `/here` and `/plan` were removed (#318, decision 17): the host reminds with the Remind tile ([event.md](event.md) section 5).

```mermaid
flowchart TD
  %% src: src/lib/commands.ts parseCommand; src/hooks/useEventChat.ts runCommand
  S(["Text starting with /"]) --> known{"A command wya knows?"}
  known -->|"no, e.g. /pol"| CHATE4["CHAT-E4: There's no /x. Did you mean ...? or Type /help"]:::err
  known -->|"help"| help["CHAT-H13: Alert listing poll, split and bill"]
  known -->|"poll"| pp{"2 to 6 options, question up to 120, options up to 60?"}
  pp -->|"no"| CHATE5["CHAT-E5: Almost, with the rule broken"]:::err
  pp -->|"yes"| cp[["create_poll, 10 per event per hour"]]:::sys
  cp -->|"not host, yes or maybe; or rate limit"| CHATE6["CHAT-E6: Could not start the poll"]:::err
  cp -->|"ok"| pcard(("Poll card posted: section 3"))

  known -->|"split with an amount"| sp{"Amount 0.01 to 10,000 and note up to 80?"}
  sp -->|"no"| CHATE5
  sp -->|"yes"| who["Ask for money opens filled in: Split evenly, everyone going ticked, payer can't be unticked"]
  who -->|"not going and not host"| CHATE27["CHAT-E27: Say you're in to add a bill here"]:::err
  who -->|"closes the sheet"| S
  who -->|"Ask N people, 2+ in the split"| cs[["create_split"]]:::sys
  cs -->|"payer has no PayID"| CHATE7["CHAT-E7: payid_required, offers to add a PayID in You"]:::err
  cs -->|"payer not Going, or someone picked isn't Going"| CHATE8["CHAT-E8: Only people going can split a bill"]:::err
  cs -->|"shares don't add up, negative, or 20 per event per hour"| CHATE9["CHAT-E9: Could not split the bill"]:::err
  cs -->|"ok"| scard(("Split card posted; each person gets split_owed in Activity: section 4"))
  known -->|"split alone"| bills(("CHAT-H14: Ask for money opens, After: a bill: bills.md"))
  plus(["Chat + menu: Ask for money, host or going"]) -->|"tap"| sheet(("Ask for money: collections.md, bills.md"))

  known -->|"bill alone"| bills
  known -->|"bill with lines"| bt{"At least one line with a price?"}
  bt -->|"no"| CHATE10["CHAT-E10: Almost, add each thing with its price"]:::err
  bt -->|"yes"| cb[["Ask for money shows the typed lines; Check the bill: create_bill"]]:::sys
  cb -->|"error"| CHATE11["CHAT-E11: Couldn't start the bill"]:::err
  cb -->|"ok"| receipt(("Opens /receipt/id as a draft: bills.md"))

  CHATE36["CHAT-E36: custom shares by someone not Going, refused (fixed in #457)"]:::err
  cs -.->|"API only"| CHATE36

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Poll card

The app only starts single-choice polls (`p_multi` false); a multi-choice poll can only be made through the API and draws checkboxes.

```mermaid
flowchart TD
  %% src: src/components/chat/PollCard.tsx; vote_poll, close_poll, get_poll_results
  P(["Poll card"]) --> res[["get_poll_results; until it answers, the options show 0 votes"]]:::sys
  res -->|"tap an option"| vp[["vote_poll: single choice replaces your vote"]]:::sys
  res -->|"tap your own pick again"| unv[["vote_poll with no options: CHAT-H10 vote taken back"]]:::sys
  unv --> live
  vp -->|"closed"| CHATE14["CHAT-E14: poll_closed"]:::err
  vp -->|"no longer allowed to chat"| CHATE15["CHAT-E15: Poll not found"]:::err
  vp -->|"two options on a single-choice poll, or not an option"| CHATE16["CHAT-E16: Could not vote"]:::err
  vp -->|"ok"| live[["Everyone's card reloads through Realtime poll_votes"]]:::sys
  res -->|"Close: shown to whoever started it, or the host"| conf{"Close this poll?"}
  conf -->|"cancel"| res
  conf -->|"Close poll"| cl[["close_poll"]]:::sys
  cl -->|"someone else"| CHATE17["CHAT-E17: 42501 Only the person who started the poll, or the host"]:::err
  cl -->|"ok"| closed(("Closed chip, winner marked; options disabled; message UPDATE reloads every card"))

  CHATE35["CHAT-E35: Starter who has since declined can still close it through the API"]:::err
  cl -.->|"API only"| CHATE35

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Split card

```mermaid
flowchart TD
  %% src: src/components/chat/SplitCard.tsx, get_split (payer and debtors only)
  K(["Split card"]) --> me{"Who am I on it?"}
  me -->|"I owe, status owed or disputed, not cancelled"| pay["Pay name amount"]
  pay --> paypage(("CHAT-H11: Pay page: dues.md"))
  me -->|"I owe, marked paid or let off"| owesView["My row shows Awaiting confirmation (until confirmed, then Marked paid) or Let off; no button"]
  me -->|"payer"| payer["People and their status"]
  payer -->|"Didn't get it: on a row marked paid and not yet confirmed"| dp[["dispute_payment"]]:::sys
  dp -->|"not paid yet, confirmed already, or not the payer"| CHATE18["CHAT-E18: Could not update"]:::err
  dp -->|"ok"| owed(("They owe it again and are told"))
  payer -->|"Cancel split, then confirm"| cx[["cancel_split"]]:::sys
  cx -->|"not the payer"| CHATE19["CHAT-E19: 42501 Only the person who paid can cancel"]:::err
  cx -->|"ok"| waived(("Owed and disputed shares waived; paid ones stay; card says cancelled"))
  me -->|"in the chat but not in the split"| CHATE32["CHAT-E32: Headline only: You're not in this one"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 5. Plan card (gone)

The app no longer draws the plan card (#326, decision 17). A `plan` message posted before that shows "Update wya to see this message" (CHAT-E30). The plan functions are still in the database; nothing in the app calls `get_plan` or the item writes.

## 6. Chats tab and unread counts

```mermaid
flowchart TD
  %% src: src/app/(tabs)/chats.tsx load; get_my_chats
  T(["Chats tab, on focus or pull to refresh"]) --> gm[["get_my_chats: events I host or said yes or maybe to, not collection pages"]]:::sys
  gm -->|"loading"| spin["Spinner"]
  gm -->|"error"| CHATE23["CHAT-E23: Couldn't load your chats, with Try again (fixed in #288)"]:::err
  gm -->|"no rows"| CHATE22["CHAT-E22: No chats yet. Each event you host, or say Going or Maybe to, gets a group chat"]:::err
  gm -->|"rows, newest message first"| rows["CHAT-H8: Thumbnail, title, You or first name: last message or card preview (skipping what you hid or reported), time, unread badge up to 9+"]
  rows -->|"type in Search chats"| find["CHAT-H17: Rows filtered by event name; No chats match"]
  rows -->|"never written in"| quiet["No messages yet. Say hi!"]
  rows -->|"tap, phone"| open(("Event chat: section 1"))
  quiet -->|"tap, phone"| open

  %% src: chats.tsx selectedId; src/components/chat/ChatPane.tsx
  rows -->|"laptop width"| none["CHAT-H18: List on the left, Pick a chat on the right; nothing is marked read"]
  none -->|"click a row"| pane["Chat beside the list with title, date, going count, Open event; the row is highlighted"]
  pane -->|"click another row"| pane
  pane -->|"half-typed message"| kept["CHAT-H19: Each chat keeps its own draft"]
  pane -->|"Open event"| ev(("Event page: event.md"))
  pane -->|"no longer allowed: invited, declined, requested"| locked["CHAT-E24: lock screen, or the row is gone on the next load"]:::err
  pane -->|"page hidden behind another"| quietPane[["Realtime unsubscribed until you come back"]]:::sys
  pane -->|"event can't load"| CHATE39["CHAT-E39: Couldn't load this chat, with Try again; or Event not found"]:::err

  %% src: src/hooks/useUnread.tsx; Realtime INSERTs on notifications and chat_messages
  B(["Any screen, signed in"]) --> badge[["useUnread: total unread from get_my_chats, unread Activity count"]]:::sys
  badge -->|"new chat message or notification arrives"| badge
  pane & open -->|"loads or receives messages"| mr[["mark_chat_read: CHAT-H9 badge and row count clear"]]:::sys
  mr --> badge

  %% src: get_my_chats and can_chat have no end date
  rows -->|"event in the past"| CHATE26["CHAT-E26: Still listed and still open for the host and Going or Maybe"]:::err
  rows -.->|"answer changes to Can't go, or removed"| gone["Row disappears on next load"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 7. Who can use the chat

`can_chat` is the host or an RSVP of `yes` or `maybe`. It has no time limit and doesn't look at `attended`, so a Going guest marked absent can still chat. A code-only guest account (no password) is the same as any signed-in user here.

```mermaid
flowchart TD
  %% src: src/app/event/[id].tsx canChat; private.can_chat; chat_messages select and insert policies; event_blocks (20270103000100)
  R(["Opens an event's Chat tab"]) --> who{"Who am I?"}
  who -->|"signed out"| out(("Login, then back: auth.md"))
  who -->|"stranger"| stranger(("Event not found: event.md; the API returns no messages and refuses posts: CHAT-E25"))
  who -->|"host"| full["Reads, posts, all commands; closes any poll"]
  who -->|"Going"| going["Reads, posts, all commands"]
  who -->|"Maybe"| maybe["Reads, posts, commands; the sheet says to say you're in: CHAT-E27"]
  who -->|"invited, not answered"| locked["Lock screen: CHAT-E24"]
  who -->|"Can't go"| locked
  who -->|"asking to join"| lockedR["Lock screen with the same copy, though they can't answer yet: CHAT-E24"]
  locked -->|"answers I'm in or Maybe"| going
  going & maybe -->|"host removes them from chat"| CHATE46["CHAT-E46: reads and writes nothing; told who did it; their messages stay"]:::err
  full & going & maybe --> cards["Cards: poll, split, collection, older bill cards: section 8"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 8. Bill and collection cards in the chat

New bills don't post a card (they live on the event's Money page); bill cards from before that move still draw. `ReceiptCard` reuses `ReceiptSummary`, the same summary the Money page shows.

```mermaid
flowchart TD
  %% src: src/components/chat/ReceiptCard.tsx ReceiptSummary; getReceipt
  RC(["Older bill card"]) --> gr[["get_receipt"]]:::sys
  gr -->|"null: not on the bill any more, or an error"| CHATE38["CHAT-E38: Headline only, no button"]:::err
  gr -->|"cancelled"| cx["Cancelled chip"]
  gr -->|"draft, payer"| dr["Draft, only you can see it: Check the lines and send"]
  gr -->|"claiming"| cl{"Me?"}
  cl -->|"payer"| clp["Open the bill, or Lock the split when nothing blocks"]
  cl -->|"haven't ticked"| clt["Pick what you had"]
  cl -->|"ticked, not confirmed"| clc["Confirm amount"]
  cl -->|"confirmed"| cld["Progress line only"]
  gr -->|"locked"| lk["Each share with Paid or Owes; Pay name amount if I owe"]
  dr & clp & clt & clc & cld & lk -->|"tap"| rp(("CHAT-H12: Receipt page: bills.md"))
  lk -->|"Pay"| pay(("Pay page: dues.md"))

  %% src: EventChat renders CollectCard for kind collect
  CC(["Collection card"]) --> col(("CHAT-H15: collections.md"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 9. Report and hide: the database (#561)

```mermaid
flowchart TD
  %% src: 20270103000000_report_and_hide.sql
  R(["report_item: a message, photo or person on an event"]) --> see{"Can I see it there?"}
  see -->|"no, or no such thing"| CHATE41["CHAT-E41: cant_report"]:::err
  see -->|"it's me or mine"| CHATE42["CHAT-E42: own_item"]:::err
  see -->|"yes, again"| CHATE43["CHAT-E43: already_reported"]:::err
  see -->|"yes, over 20 in an hour"| CHATE44["CHAT-E44: rate_limited"]:::err
  see -->|"yes"| saved[["CHAT-H20: Saved for the wya team only, with a copy of the text or photo path; outlives the event and accounts"]]:::sys
  saved --> mine["get_my_reports: my own, for this event"]

  H(["hide_person"]) --> share{"Do we share an event?"}
  share -->|"no, or it's me"| CHATE45["CHAT-E45: cant_hide"]:::err
  share -->|"yes"| hidden[["CHAT-H21: On my list only; they can't tell. Every event. unhide_person undoes it"]]:::sys
  hidden & saved --> list["Messages and photos stay readable; Chats skips them for the latest line and unread count"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 10. Report, hide and remove: the screens (#565)

```mermaid
flowchart TD
  %% src: src/hooks/useSafety.ts; src/components/safety/; EventChat, AlbumTab, PhotoViewer, GuestSheet
  D(["••• on someone else's message, photo or name"]) --> menu{"What?"}
  menu -->|"Report"| pick["CHAT-H22: pick a type, add a note, Send report"]
  pick -->|"fails"| CHATE47["CHAT-E47: why, what was picked stays, Try again"]:::err
  pick -->|"message or photo"| cov["Done; a line or tile stays where it was, with Show (then Hide)"]
  pick -->|"person"| offer["CHAT-H23: Done, or Hide them for me"]
  menu -->|"Hide, then confirm"| hid["CHAT-H24: their messages and photos are covered in every event, with Show; Hidden on the list"]
  offer --> hid
  hid --> you["CHAT-H25: You, Hidden people: Stop hiding, no question"]
  menu -->|"host: Remove from chat or photos, then confirm"| rm["CHAT-H26: they see Off for you; the host can let them back, no question"]
  hid & rm -->|"fails"| CHATE48["CHAT-E48: Couldn't hide or remove them; nothing changed"]:::err
  rm -->|"they were typing when it happened"| CHATE49["CHAT-E49: Could not send; the chat then says it is off"]:::err

  S(["Send"]) -->|"blocked_word"| CHATE50["CHAT-E50: Not sent, under the chat; the words stay in the box"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Keyboard:** on iPhone the chat uses `KeyboardAvoidingView` with padding and scrolls to the end when the keyboard opens; the web input starts one line tall and grows.
- **Images:** iPhone reads the file with `expo-file-system`; the web uses `fetch` on the `blob:` URL (`src/lib/upload.ts`). Both shrink to 2560 px first.
- **Desktop (`isWide`):** on the event page the chat is the right column, picked in the top bar; phones open it as a full page over the event. The Chats tab shows the list and the open chat side by side (D7: section 6); phones open the event's chat.
- **Alerts** for commands use `showAlert` and `confirmAction`, which work on both.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| CHAT-H1 | Going or Maybe guest reads and posts text | Message appears for everyone, live | `rls_check.py` ("can read the event chat"); manual `TWO_DEVICE_TEST.md` §3 |
| CHAT-H2 | Image message | Uploaded, shown, opens full screen | `rls_check.py` ("a Going guest can send an image-only message") for the database; none for the app |
| CHAT-H3 | `/poll`, vote, close | Card, counts, closed | `phase8/test_8_02_polls.py` ("a Going guest can start a poll", "the host can close a poll", "no votes after closing") |
| CHAT-H4 | `/split 120 Dinner` with some people | Card; debts for the others; payer absorbs the odd cent | e2e `money.spec.ts`; `AskSheet.test.tsx`; `phase8/test_8_03_splits.py` ("a Going guest splits a $100 bill", "Gary splits $20 of beers with Jo only") |
| CHAT-H5 | Plan add, delay, remove (no longer in the app, #326) | Database functions only | `phase8/test_8_09_plans.py` |
| CHAT-H6 | Host taps the Remind tile | Invited and Maybe guests nudged | `phase8/test_8_06_nudges.py` ("the host's /remind reaches the unanswered guest"); `EventPage.test.tsx` |
| CHAT-H7 | Command parsing | Right command, or a clear error | `supabase/tests/app_logic.mjs` ("commands: split, poll, and not a command", "commands: empty and bad input") |
| CHAT-H8 | Chats tab lists my chats with last message and unread count (ink on pink) | Newest first; tap opens the chat | `rls_check.py` ("guest's chat list includes the seed event", "the chat list previews an image as 📷 Photo"); `Chats.test.tsx` |
| CHAT-H9 | Opening the chat marks it read | Row count and tab badge clear | `rls_check.py` ("marking a chat read clears its unread count") |
| CHAT-H10 | Tap your own poll pick again | Vote taken back | `tests/e2e/everyday.spec.ts` (CHAT-H10) |
| CHAT-H11 | Debtor taps Pay on a split card | Pay page for that debt | `tests/e2e/everyday.spec.ts` (CHAT-H11) |
| CHAT-H12 | Older bill card in the chat | Status and one action; opens the receipt page | none |
| CHAT-H13 | `/help` | Alert listing the commands | `EventPage.test.tsx` |
| CHAT-H14 | `/split` or `/bill` with nothing after | Ask for money opens on "After: a bill" | `EventPage.test.tsx` |
| CHAT-H15 | Collection card in the chat | Card from collections.md | `test_s1_1_collections.py` ("a collect card is posted in the chat") |
| CHAT-H16 | + in the composer | Photo library, or `/poll` in the box | `EventChat.test.tsx` ("+ offers a photo or a poll") |
| CHAT-H17 | Search chats | Filtered by event name; "No chats match" | `Chats.test.tsx` ("search narrows the list by event name") |
| CHAT-H18 | Chats at laptop width: pick, switch, Open event, access | Chat beside the list; same access as the event page | `ChatPane.test.tsx`; `tests/e2e/chats.spec.ts` |
| CHAT-H19 | Switch chats with a half-typed message | Each chat keeps its own | `ChatPane.test.tsx` ("each chat keeps its own half-typed message"); `chats.spec.ts` |
| CHAT-E1 | Text insert refused or offline | "Could not send" alert; the draft stays (fixed in #222) | none: app screen, checked by hand in #222 |
| CHAT-E2 | Image upload or insert fails | "Could not send image"; orphan file removed | none |
| CHAT-E3 | Card kind, other user's id, or `data` through the API | Refused | `phase8/test_8_00_foundations.py` ("clients can't insert a message with no sender", "clients can't post as someone else"); `test_s1_1_collections.py` ("clients can't post a collect card") |
| CHAT-E4 | Unknown command, including the removed `/remind`, `/here` and `/plan` | Suggestion or /help | `app_logic.mjs` (parser); `EventPage.test.tsx` |
| CHAT-E5 | Poll or split text breaks a rule | "Almost…" | `app_logic.mjs` |
| CHAT-E6 | Poll by someone who can't chat, or over 10 an hour | Refused | `test_8_02` ("someone who can't…", "strangers can't…") |
| CHAT-E7 | Split without a PayID | Offer to add one | `test_8_03` ("a payer without a PayID can't split") |
| CHAT-E8 | Split including someone not Going | Refused | `test_8_03` ("people who aren't Going can't be added to a split", "strangers can't split a bill on the event") |
| CHAT-E9 | Shares don't add up, negative, or over 20 an hour | Refused | `test_8_03` ("custom shares that don't add up are refused", "a negative share is refused…") |
| CHAT-E10 | `/bill` with no priced line | "Almost…" | `app_logic.mjs` ("bill text: empty, and a part with no amount") |
| CHAT-E11 | `create_bill` fails | "Couldn't start the bill" | `atomic_create.py` ("a bad line leaves no empty draft") |
| CHAT-E13 | Second Remind within 12 h | "Already reminded" | `test_8_06` ("a second /remind within 12 h is refused"); `EventPage.test.tsx` |
| CHAT-E14 | Vote on a closed poll | `poll_closed` | `test_8_02` ("no votes after closing"); `PollPlan.test.tsx` ("CHAT-E14: a vote on a closed poll shows the database message as is"; offline vote: friendly message, #294) |
| CHAT-E15 | Vote after losing chat access | "Poll not found" | `test_8_02` ("someone who can't chat can't vote") |
| CHAT-E16 | Two choices on a single-choice poll | Refused | `test_8_02` ("two choices on a single-choice poll are refused") |
| CHAT-E17 | Someone else closes a poll | 42501 | `test_8_02` ("strangers can't close a poll"); `PollPlan.test.tsx` ("CHAT-E17: closing a poll you did not start shows the database message as is"; offline close: friendly message, #294) |
| CHAT-E18 | Dispute a share not yet marked paid | Refused | `test_8_03` ("only the person owed can dispute it", "Gary can't dispute a confirmed split payment") |
| CHAT-E19 | Non-payer cancels a split | 42501 | `test_8_03` ("only the payer can cancel a split") |
| CHAT-E20 | Plan item breaks a limit (API only) | Refused | `test_8_09` ("a plan stops at 8 items") |
| CHAT-E21 | Remove someone else's plan item as a guest (API only) | 42501 | `test_8_09` ("you can't remove someone else's item") |
| CHAT-E22 | Chats tab with no chats | "No chats yet" | `Chats.test.tsx` |
| CHAT-E23 | `get_my_chats` fails | "Couldn't load your chats" with Try again (fixed in #288) | `Chats.test.tsx` ("a failed read says so with Try again, not \"No chats yet\" (CHAT-E23)", "Try again reloads the chats (CHAT-E23)") |
| CHAT-E24 | Invited, declined or asking to join opens the chat | Lock screen; not in the Chats tab | `rls_check.py` ("can't read the chat before answering Going/Maybe", "an invited (unanswered) guest doesn't get the chat"); none for declined or asking to join |
| CHAT-E25 | Stranger or signed-out visitor | No messages, posts refused, no chat list | `rls_check.py` ("sees no chat messages", "can't post in the seed event's chat", "logged-out visitor can't list chats") |
| CHAT-E26 | Chat after the event | Still listed and open | none |
| CHAT-E27 | Maybe guest, or Going guest marked absent, types `/split 30` | The sheet says "Say you're in to add a bill here." (fixed in #324) | `AskSheet.test.tsx` |
| CHAT-E29 | Realtime down, or double tap on Send | Messages show once the connection is back; one message posted | `chat-browser.spec.ts`, `useEventChat.test.tsx` |
| CHAT-E30 | Message kind the app doesn't know, or an old plan message | "Update wya to see this message" | `EventChat.test.tsx` |
| CHAT-E31 | Image path not in your own folder, outside URL, or empty message | Refused | `rls_check.py` ("nobody can upload into someone else's chat folder", "a message can't point at someone else's image", "a message can't point at an outside URL", "an empty message is refused") |
| CHAT-E32 | Chat member not in a split | Headline and "You're not in this one" | none (`test_8_03` "strangers can't see the split" checks a stranger only) |
| CHAT-E35 | Close a poll after losing chat access | Still allowed through the API (possible bug) | none |
| CHAT-E36 | `create_split` with custom shares, through the API, by someone who isn't Going | Refused: only the host and Going guests post a split (fixed in #457) | `test_8_03_splits.py` ("a guest whose answer is … can't post a split with custom shares") |
| CHAT-E37 | Remind with nobody unanswered | "0 people got a nudge"; the slot is used | none |
| CHAT-E38 | Older bill card that can't load | Headline only | none |
| CHAT-E39 | The desktop pane's event can't load | "Couldn't load this chat" with Try again | `ChatPane.test.tsx` |
| CHAT-E40 | A 31st message in a minute on one event, or one over 4,000 characters (the box stops there) | "Could not send" with the reason; the draft stays | `fair_use_limits.sql`; `useEventChat.test.tsx` |
| CHAT-H20 | Report a message, photo or person | Saved once; only the team reads it | `rls_check.py` ("a guest can report a message", "you see your own reports there") |
| CHAT-H21 | Hide a person, and undo it | My list only; Chats skips them | `rls_check.py` ("the Chats list skips a hidden person's messages", "you see who you hid") |
| CHAT-E41 | Report something you can't see, or that doesn't exist | `cant_report` | `rls_check.py` ("a stranger can't report a message they can't see") |
| CHAT-E42 | Report yourself or your own item | `own_item` | `rls_check.py` ("you can't report your own message") |
| CHAT-E43 | Report the same thing twice | `already_reported` | `rls_check.py` ("...only once") |
| CHAT-E44 | More than 20 reports in an hour | `rate_limited` | `rls_check.py` ("reports are limited to 20 an hour") |
| CHAT-E45 | Hide yourself, or someone you share no event with | `cant_hide` | `rls_check.py` ("you can't hide someone you share nothing with") |
| CHAT-E46 | The host removes someone from chat (#562) | No messages, polls or plan changes, and their bills post no card. Everything else stays. One note says who did it. The host can let them back | `rls_check.py` ("removed from chat: reads no messages", "…can't send one", "…they see what they owe", "the host can let them back into chat") |
| CHAT-H22 | Report a message or photo from its ••• | Sent; covered with Show and Hide | `Safety.test.tsx`; `tests/e2e/chats.spec.ts` |
| CHAT-H23 | Report a person from the guest list | Sent; offered to hide them | `Safety.test.tsx` |
| CHAT-H24 | Hide a person | Asks first; covered in chat, album and list | `Safety.test.tsx`; `chats.spec.ts` |
| CHAT-H25 | Hidden people under You | Stop hiding, no question | `account.test.tsx`; `chats.spec.ts` |
| CHAT-H26 | The host removes someone from chat or photos, and lets them back | Asks first, not on the way back; they see "Off for you" | `Safety.test.tsx` |
| CHAT-E47 | A report fails | The reason; type and note kept | `Safety.test.tsx` |
| CHAT-E48 | Hide or remove fails | "Nothing changed" | `Safety.test.tsx` (hide, offline) |
| CHAT-E49 | Removed while the chat is open | Their next send fails and the chat then says it's off; not live | none |
| CHAT-E50 | A word the filter refuses | A line under the chat; the text stays | `useEventChat.test.tsx` |
| CHAT-E51 | A message or caption with a word on the short blocked list (#563): slurs and sexual-abuse terms, whole words, any case. Not bills, event names or wya's cards | Refused with `blocked_word`; the draft stays | `rls_check.py` ("Blocked words in chat") |
| CHAT-E52 | The messages fail to load | "Couldn't load this chat" with Try again; messages already shown stay | `chat-browser.spec.ts`, `EventChat.test.tsx` |
