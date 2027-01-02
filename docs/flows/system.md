# What happens on its own

Everything wya does without the person tapping: the triggers that write Activity items and who gets each one, the email queue, the scheduled jobs, the live updates on open pages, rate limits, the reserved ids of deleted events, and what deleting an account removes.

Sources (database, newest definition of each): `notify_rsvp_change` (`20261017000800_agent_actions.sql`), `notify_link_decline` (`20261222000100_notify_link_decline.sql`), `notify_event_change` (`20270104000100_answered_for.sql`), `rsvp_answers_date`, `remind_new_date` (`20270104000200_remind_new_date.sql`), `approve_join`, `decline_join` (`20261017000100_invite_hardening.sql`), `remove_guest` (`20261010000300_guest_list.sql`), `lock_event` (`20261210074040_serialize_event_time_lock.sql`), `approve_action` (`20261207000300_declined_and_phone.sql`), `process_nudges`, `remind_unanswered` (`20261017000600_nudges.sql`), `notify_photo_added` (`20261012000000_album.sql`), `notify_obligation_change`, `notify_collection`, `process_collection_deadlines`, `check_collection_funding` (`20261021000000_collections.sql`), `confirm_received` (`20261207000000_payid_confirmation.sql`), `make_collection_guest` (`20261210000200_collection_full_event.sql`), `send_receipt`, `confirm_receipt_share`, `bill_people` (`20261019000000_bills_everyone_album_anytime.sql`), `unlock_receipt` (`20261017001000_receipts.sql`), the notifications type list (`20261022000000_collection_links.sql`), the email queue (`20261209000400_email_queue.sql`), the email timer (`20261231000100_email_timer.sql`), `hit_rate_limit` and the rate-limit cleanup job (`20261017000000_phase8_foundations.sql`), the reserved ids (`20261210071230_event_delete_before_files.sql`), `delete_my_account` (`20261210000100_delete_waiting_requests.sql`), the Realtime publication (each table's own migration). App: `src/hooks/useUnread.tsx`, `src/hooks/useAlbum.ts`, `src/lib/collections.ts` (`useCollection`), `src/app/event/[id].tsx`, `src/app/receipt/[id].tsx`, `src/app/c/[code].tsx`, `src/lib/realtime.ts`, `supabase/functions/delete-account/index.ts`, `supabase/functions/send-emails/handler.ts`. Report emails and skipped test domains: `20270103000400_report_emails.sql`, which also has the newest `call_send_emails` and `email_health`. The newest `claim_emails`: `20270104000000_date_change_notes.sql`; the newest `email_due`: `20270104000100_answered_for.sql`.

Legend: [README](README.md#how-to-read-these). What each item says and where tapping it goes is in `src/lib/notifications.ts` and [home.md](home.md) section 6. Pledge jobs and items (`process_pledge_deadlines`, `pledge_*`, `excuse_*`, `maybe_*`, `excuse_prompt`, `debt_waived` on pledges) are out of scope: pledges are off (`private.pledge_config`), though the `wya-pledge-deadlines` job is still scheduled. The wallet's `wallet_paid` is out of scope too.

**Rule for every item below:** notifications are written only by `security definer` functions and triggers. People can read only their own rows and can change only `read_at` (`rls_check.py`).

## 1. Guests and event changes

```mermaid
flowchart TD
  %% src: notify_rsvp_change, trigger on_rsvp_notify: after insert or update of status on rsvps
  R(["An rsvps row is added or its status changes"]) --> me{"Is the person the host, or the event gone?"}
  me -->|"yes"| SYSE1["SYS-E1: Nothing: the host isn't told about themselves"]:::err
  me -->|"no"| op{"Added or changed?"}
  op -->|"added by a direct invite: wya.direct_invite is on"| SYSE2["SYS-E2: The host isn't told; only the invited person gets direct_invite"]:::err
  op -->|"added as requested"| jr[["SYS-H2: join_requested to the host"]]:::sys
  op -->|"added any other way: invite link, collection share"| jo[["SYS-H1: joined to the host"]]:::sys
  op -->|"changed to yes, maybe or no"| rs[["SYS-H3: rsvp to the host, with the answer"]]:::sys
  op -->|"changed to invited: the host let them in"| SYSE3["SYS-E3: No rsvp item; approve_join sends join_approved to the person"]:::err
  %% src: make_collection_guest inserts invited, then updates to yes
  jo -->|"taking a share in an event collection"| SYSE4["SYS-E4: The host gets two items: joined, then going"]:::err

  %% src: notify_link_decline, trigger on_link_decline_notify: after insert on link_declines
  L(["Can't go without an account: a link_declines row is added"]) --> ld[["SYS-H19: rsvp to the host, status no, no actor, with the name if one was given; never emailed"]]:::sys

  %% src: decline_join, remove_guest
  D(["Host declines a request, or removes a guest"]) --> SYSE5["SYS-E5: Nothing tells the person"]:::err

  %% src: notify_event_change, triggers on_event_update_notify and on_event_delete_notify (before delete)
  E(["Host edits or deletes an event"]) --> what{"What changed?"}
  what -->|"time of a fixed event, place, or name"| upd[["SYS-H4: event_updated, listing time, place or name; a new start carries the new and old date"]]:::sys
  what -->|"anything else, or an open event's earliest time"| SYSE6["SYS-E6: Nothing sent"]:::err
  what -->|"deleted"| can[["SYS-H5: event_cancelled; the row keeps the title and loses the event id"]]:::sys
  L(["Host locks an open event's time: lock_event"]) --> lk[["SYS-H6: event_locked with the start time; the date change itself sends nothing"]]:::sys
  upd & can & lk --> who{"Recipients: every rsvps row"}
  who -->|"invited, maybe, yes"| told(("Told"))
  who -->|"no, and the start moved"| told
  who -->|"no otherwise, or requested"| SYSE7["SYS-E7: Left out"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 2. Reminders and photos

```mermaid
flowchart TD
  %% src: process_nudges, cron wya-nudges every 15 minutes
  J(["wya-nudges, every 15 minutes"]) --> due{"An invited rsvps row, never nudged, event starts within 24 hours?"}
  due -->|"yes"| rr[["SYS-H7: rsvp_reminder from the host, once; nudged_at set"]]:::sys
  due -->|"Maybe, Going, declined, or already nudged"| SYSE8["SYS-E8: Nothing"]:::err
  %% src: process_nudges skips open events
  due -->|"open event, no time set"| SYSE9["SYS-E9: Nothing until the host locks a time (fixed in #308)"]:::err

  %% src: remind_unanswered, from /remind or approve_action send_reminder
  M(["Host uses /remind"]) --> host{"Am I the host?"}
  host -->|"no"| SYSE10["SYS-E10: Only the host can send reminders"]:::err
  host -->|"yes"| rl[["hit_rate_limit: once per event per 12 hours"]]:::sys
  rl -->|"second time"| SYSE11["SYS-E11: rate_limited: You're doing that a lot"]:::err
  rl -->|"ok"| rem[["SYS-H8: rsvp_reminder to everyone invited or Maybe"]]:::sys

  %% src: notify_photo_added, trigger on_photo_added
  P(["A photo is added"]) --> rec[["SYS-H9: The host and everyone Going, not the uploader"]]:::sys
  rec -->|"already has an unread photos_added for this event"| bump["Same row: count up, uploader added, moved to now"]
  rec -->|"none unread"| new["New photos_added row"]
  P -->|"Maybe, invited, declined"| SYSE12["SYS-E12: Not told"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 3. Debts and bills

```mermaid
flowchart TD
  %% src: notify_obligation_change, trigger on_obligation_notify: after insert or update of status on obligations
  O(["A debt is created or its status changes"]) --> k{"What happened?"}
  k -->|"split debt created"| so[["SYS-H10: split_owed to the debtor"]]:::sys
  k -->|"collection share created"| SYSE13["SYS-E13: Nothing: joining was the person's own tap"]:::err
  k -->|"debtor reports paying a split"| pc[["SYS-H11: payment_claimed to the person owed"]]:::sys
  k -->|"member reports paying a collection"| cpd[["collect_paid to the organiser"]]:::sys
  k -->|"person owed says not received"| pd[["payment_disputed to the debtor"]]:::sys
  k -->|"waived"| dw[["debt_waived to the debtor"]]:::sys
  %% src: confirm_received sets confirmed_at without changing status
  k -->|"person owed confirms a split payment"| SYSE14["SYS-E14: Nothing tells the debtor; collections send collect_confirmed"]:::err

  %% src: send_receipt, bill_people = host plus rsvps not requested and not marked absent
  B(["Payer sends a bill"]) --> rtc[["SYS-H12: receipt_to_claim to the host and every guest who hasn't said Can't go, not the payer"]]:::sys
  rtc -->|"declined guests"| SYSE15["SYS-E15: Not told, and the bill is hidden from them (BILL-E29)"]:::err
  %% src: confirm_receipt_share, ready_notified_at
  C(["Last person confirms their share"]) --> ready[["receipt_ready to the payer, once per round"]]:::sys
  %% src: unlock_receipt
  U(["Payer reopens a locked bill"]) --> reo[["SYS-E16: split_owed items for its debts deleted; receipt_reopened to people who ticked something"]]:::sys

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 4. Collections

```mermaid
flowchart TD
  %% src: notify_collection never sends to the actor; data.title is the event's title
  S(["Organiser starts a collection"]) --> sa{"On an event, or standalone?"}
  sa -->|"event"| st[["SYS-H13: collect_started to the host and every guest except no and requested"]]:::sys
  sa -->|"standalone: hidden event"| SYSE17["SYS-E17: Nobody to tell"]:::err

  F(["Confirmed money reaches the target, or falls back under it"]) --> fu{"check_collection_funding"}
  fu -->|"reached"| fd[["collect_funded to members and organiser"]]:::sys
  fu -->|"a confirmed share is undone"| uf[["collect_unfunded to the organiser"]]:::sys
  G(["Organiser taps Go ahead anyway"]) --> gs[["collect_funded, fewer people, to members"]]:::sys
  BK(["Organiser marks it booked"]) --> bk[["collect_booked to members"]]:::sys
  CA(["Organiser cancels"]) --> cc[["collect_cancelled to everyone with a share"]]:::sys
  LV(["Member leaves after paying"]) --> rq[["collect_refund_requested to the organiser"]]:::sys
  RF(["Organiser marks a refund sent"]) --> rf[["collect_refunded to that member"]]:::sys
  CF(["Organiser confirms a payment"]) --> cf[["collect_confirmed to that member"]]:::sys
  RQ(["Someone asks through the link"]) --> rr[["collect_requested to the organiser"]]:::sys
  AN(["Organiser lets them in, or says no"]) --> ad[["collect_approved or collect_declined to that person"]]:::sys

  %% src: process_collection_deadlines, cron wya-collection-deadlines every 15 minutes
  J(["wya-collection-deadlines, every 15 minutes"]) --> r1{"Open, deadline within 24 hours, my share unpaid or not received?"}
  r1 -->|"yes"| rem[["SYS-H14: collect_reminder, slot 24h, then 2h; once per slot per person"]]:::sys
  J --> r2{"A reported payment waiting over 12 hours for Got it?"}
  r2 -->|"yes"| rc[["collect_reminder, slot confirm, to the organiser; once per waiting share, one row per collection per run"]]:::sys
  J --> r3{"Still open at the deadline?"}
  r3 -->|"yes"| ex[["SYS-E18: Expired: unpaid shares closed, paid ones owed back; collect_expired to everyone with refunds_due"]]:::sys

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 5. The email queue

```mermaid
flowchart TD
  %% src: trigger notifications_enqueue_email, private.enqueue_email, private.email_type
  N(["A notification row is added"]) --> ty{"An email type? rsvp_reminder, event_updated, event_cancelled, split_owed, payment_disputed, payment_claimed, collect_paid, collect_reminder, collect_refund_refused"}
  ty -->|"no"| SYSE19["SYS-E19: No email"]:::err
  ty -->|"yes"| opt{"email_reminders on? On by default"}
  opt -->|"off"| SYSE20["SYS-E20: Not queued"]:::err
  opt -->|"on"| q[["SYS-H15: One outbox row per notification"]]:::sys
  %% src: trigger reports_enqueue_email (20270103000400_report_emails.sql)
  R(["A report is made"]) --> rq[["SYS-H21: One outbox row per report, for the wya team: no opt-out, cap or age limit"]]:::sys

  %% src: claim_emails, service role only
  %% src: private.call_send_emails, cron wya-send-emails every 10 minutes
  T(["wya-send-emails, every 10 minutes"]) --> set{"Both Vault entries set, and an email waiting?"}
  set -->|"no"| quiet(("No request"))
  set -->|"yes: POST with the secret"| F
  %% src: supabase/functions/send-emails/handler.ts
  F(["send-emails"]) --> srv{"The timer's secret?"}
  srv -->|"no"| SYSE21
  srv -->|"yes"| on{"Switched on, with the Gmail credential and the app's address?"}
  on -->|"no"| SYSE22["SYS-E22: Sending is off: nothing claimed or sent; no credential yet, #100 and #154"]:::undecided
  on -->|"yes"| C
  C(["claim_emails"]) --> who{"Called by the service role?"}
  who -->|"signed in or signed out"| SYSE21["SYS-E21: Refused"]:::err
  who -->|"yes"| skip[["Skip rows no longer due: older than 3 days, opted out since, RSVP answered, debt reported, confirmed, settled or cancelled, event change not time or place, for someone who can't go, who has answered the new date, or followed by a newer date"]]:::sys
  skip --> res[["SYS-E31: Skip reminders to reserved test domains"]]:::sys
  res --> cap[["Hand out up to the limit: 3 per person per hour, 5 tries, a claimed row comes back after 10 minutes"]]:::sys
  cap --> out["Address, type, event title, other person's name, ids for the link, a move's two dates; no amount, address or receipt"]
  cap --> team["A report: kind, type, serious, whether the host is reported, report id; sent to the Gmail it sends from"]
  team --> send
  out --> send{"send-emails sends it in plain text, with a link to the page Activity opens; home if cancelled or an id is missing"}
  send -->|"ok: mark_email"| sent(("Marked sent"))
  send -->|"fails: mark_email with a fixed code"| retry["Tried again after 10 minutes, up to 5 times"]
  send -->|"stops before the mark"| again["Handed out again after 10 minutes, so it can arrive twice"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 6. Scheduled jobs and rate limits

```mermaid
flowchart TD
  %% src: cron.schedule calls in the migrations; pg_cron enabled in 20261011000000_pledges.sql
  CR(["pg_cron"]) --> j1[["wya-nudges, every 15 minutes: process_nudges"]]:::sys
  CR --> j2[["wya-collection-deadlines, every 15 minutes: process_collection_deadlines"]]:::sys
  CR --> j5[["wya-send-emails, every 10 minutes: call_send_emails (section 5)"]]:::sys
  CR --> j3[["wya-rate-limit-cleanup, 03:17 daily: drop counters older than 2 days"]]:::sys
  CR --> j4["wya-pledge-deadlines: pledges are off, out of scope"]
  j1 & j2 -->|"called early or twice, e.g. by tests"| SYSE23["SYS-E23: Only what's due happens; nothing is sent twice"]:::err

  %% src: private.hit_rate_limit, fixed windows in private.rate_limits
  A(["An action with a limit"]) --> win[["Count this person's or this event's tries in the current window"]]:::sys
  win -->|"over the limit"| SYSE24["SYS-E24: You're doing that a lot. Try again a bit later. hint rate_limited"]:::err
  win -->|"under"| ok(("Goes ahead"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

Limits in force (newest definition of each caller):

| Key | Limit | Where |
|---|---|---|
| `remind:<event>` | 1 per 12 hours | `remind_unanswered` (/remind) |
| `remind_date:<event>` | 1 per 12 hours | `remind_new_date` |
| `personal_invite:<person>` | 50 per day | `create_personal_invite` |
| `direct_invite:<person>` | 50 per day | `approve_action` (inviting past people) |
| `poll:<event>` | 10 per hour | `create_poll` |
| `plan_card:<event>` | 10 per hour | `post_plan` |
| `split:<event>` | 20 per hour | `create_split_core` |
| `receipt:<event>` | 20 per hour | `create_receipt` |
| `scan:<person>`, `scan:all` | 10 per hour, 500 per day for everyone | `begin_receipt_scan` |
| `collect:<event>` | 10 per hour | `create_collection` |
| `collect_standalone:<person>` | 10 per hour | `create_standalone_collection` |
| `collect_request:<person>` | 30 per hour | `request_to_join` |
| `code:<inbox>`, `code:all` | 5 per hour, 500 per day for everyone | `take_code_slot` (emailed sign-in codes) |

The wallet's `topup`, `cashout` and `wallet_method` limits are out of scope.

## 7. Live updates on open pages

```mermaid
flowchart TD
  %% src: every subscription uses freshChannel; tables are in the supabase_realtime publication
  U(["Signed in, anywhere"]) --> un[["unread: new notifications for me, new chat messages I can see"]]:::sys
  un --> badges["SYS-H16: Tab badges recount"]
  EV(["Event page open"]) --> c1[["collections on this event, any change"]]:::sys
  c1 --> ccard["Collect card reloads"]
  EV -->|"Chat tab, people who can chat"| c2[["chat_messages added or changed; poll_votes; plan_items; receipt_claims; receipt_confirmations"]]:::sys
  c2 --> chat["New message appended; cards change in place; poll, plan and bill cards reload"]
  EV -->|"Money tab"| c3[["receipts, receipt_claims, receipt_confirmations"]]:::sys
  c3 --> bills["Bills list reloads"]
  AL(["Event's Photos tab"]) --> c4[["photos added: reload at most every 1.5 s; photos deleted: drop by id"]]:::sys
  RC(["A bill open, past draft"]) --> c5[["receipt_claims, receipt_confirmations, receipt_items, the receipt row"]]:::sys
  CO(["A collection open"]) --> c6[["the collection, its shares, its link requests"]]:::sys
  LK(["Collection link page, waiting to be let in"]) --> c7[["my request on that collection"]]:::sys
  c7 --> lp["Organiser's answer shows without a reload"]

  %% src: Realtime DELETE events can't be filtered and carry only the primary key
  c2 & c3 & c4 & c5 -->|"a delete anywhere in the table"| SYSE25["SYS-E25: Unfiltered: reload, or drop by id; RLS still limits what arrives"]:::err
  %% src: events and rsvps are not in the publication
  U -->|"an event or RSVP changes"| SYSE26["SYS-E26: Not live: Home, the guest list and the event refresh on focus"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 8. Deleted events and deleted accounts

```mermaid
flowchart TD
  %% src: trigger events_reserve_deleted_id, after delete on events
  D(["An event is deleted: delete_event, a direct delete, or an account cascade"]) --> res[["SYS-H17: Its id is kept in private.deleted_event_albums with the former host"]]:::sys
  res --> clean["Former host may still list and delete that album's files"]
  I(["A new event, or an id change, uses a kept id"]) --> SYSE27["SYS-E27: This event identifier is no longer available. Create a new event."]:::err

  %% src: delete-account Edge Function, then delete_my_account
  A(["Delete account: the delete-account function"]) --> rd[["Read my photo, chat image, receipt and avatar paths first"]]:::sys
  rd -->|"a read fails"| SYSE28["SYS-E28: Something went wrong. Try again; nothing deleted"]:::err
  rd --> chk{"delete_my_account checks"}
  chk -->|"hosting an upcoming event"| SYSE29["SYS-E29: Refused: has_upcoming_events, has_open_collections, refunds_due or has_debts"]:::err
  chk -->|"open or funded collection, refunds owed, or money I owe"| SYSE29
  chk -->|"clear"| wipe[["SYS-H18: Debts owed to me waived, except collection shares; my messages, photos, upcoming RSVPs, waiting requests, circles, mutes, reads and reminders gone; profile becomes Deleted user; sign-in removed"]]:::sys
  wipe --> notif[["Notifications to me, and ones I caused in other people's Activity, deleted"]]:::sys
  wipe --> keep["Kept: past RSVPs, payment history, debts others rely on, reserved event ids"]
  wipe --> files[["Service role removes my files, only inside my own folder"]]:::sys
  files -->|"a remove fails"| SYSE30["SYS-E30: Logged; the files stay, no retry"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## Notification types in use

| Type | Written by | Goes to | Left out |
|---|---|---|---|
| `joined` | `notify_rsvp_change` (rsvps added) | Host | The host's own row; direct invites |
| `join_requested` | `notify_rsvp_change` (added as requested) | Host | |
| `join_approved` | `approve_join` | The person let in | |
| `rsvp` | `notify_rsvp_change` (status to yes, maybe or no); `notify_link_decline` (Can't go without an account) | Host | Changes to invited or requested; the decline's note |
| `direct_invite` | `approve_action` (invite people) | Each person invited | Already on, removed, muted the inviter, never shared an event |
| `event_updated` | `notify_event_change` (time of a fixed event, place, name); `remind_new_date` (the same note again, only to who hasn't answered the new date) | Every rsvps row; `no` only when the start moves, in Activity only | `requested`, the host |
| `event_cancelled` | `notify_event_change` (before delete) | Every rsvps row | `no`, `requested` |
| `event_locked` | `lock_event` | Every rsvps row | `no`, `requested` |
| `rsvp_reminder` | `process_nudges` (invited, within 24 h); `remind_unanswered` (invited and Maybe) | Those guests | Going, declined, requested |
| `photos_added` | `notify_photo_added` | Host and Going | The uploader; Maybe, invited, declined |
| `split_owed` | `notify_obligation_change` (split debt created) | Debtor | |
| `payment_claimed` | `notify_obligation_change` (status to paid, split) | Person owed | |
| `payment_disputed` | `notify_obligation_change` (status to disputed) | Debtor | |
| `debt_waived` | `notify_obligation_change` (status to waived) | Debtor | |
| `receipt_to_claim` | `send_receipt` | `bill_people`: host and guests not requested, marked absent or out | The payer |
| `receipt_ready` | `confirm_receipt_share` | Payer, once per round | |
| `receipt_reopened` | `unlock_receipt` | People who ticked something | The payer |
| `collect_started` | `create_collection` | Host and guests not `no` or `requested` | The organiser; standalone collections |
| `collect_paid` | `notify_obligation_change` (collection share to paid) | Organiser | |
| `collect_confirmed` | `confirm_received` | Member | |
| `collect_funded` | `check_collection_funding`, `go_ahead_anyway` | Members (and the organiser when it fills) | The actor |
| `collect_unfunded` | `check_collection_funding` | Organiser | |
| `collect_booked` | `mark_booked` | Members | The organiser |
| `collect_cancelled` | `cancel_collection` | Everyone with a share | The organiser |
| `collect_refund_requested` | `leave_collection` | Organiser | |
| `collect_refunded` | `mark_refunded` | Member | |
| `collect_refund_refused` | `refuse_refund` | Member | |
| `event_blocked` | `set_event_block` (removed, not let back) | The person removed from chat or photos | A repeat of the same removal; no email |
| `collect_requested` | `request_to_join` | Organiser | |
| `collect_approved`, `collect_declined` | `approve_request`, `decline_request` | The person who asked | |
| `collect_reminder` | `process_collection_deadlines` | Unpaid members (24h, 2h); organiser (confirm) | |
| `collect_expired` | `process_collection_deadlines` | Everyone with a share, and the organiser | |

Every row skips the person who caused it where the function says so (`notify_collection`, `notify_photo_added`, `notify_rsvp_change`).

## Platform differences

None: everything here runs in the database, an Edge Function or Realtime. The app's subscriptions are the same on the web and on iPhone.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| SYS-H1 | Guest joins | Host gets `joined` | `rls_check.py` ("host is notified when a guest joins") |
| SYS-H2 | Someone asks to join | Host gets `join_requested` | `test_8_01_invite_hardening.py` ("the host is told someone asked to join") |
| SYS-H3 | Guest answers | Host gets `rsvp` | `rls_check.py` ("host is notified when a guest changes their RSVP") |
| SYS-H4 | Host changes the time | Guests get `event_updated` with the new start and the old one (the one they answered for, if it moved more than once); people who can't go too. The email gives both in the host's time zone, one email for several moves | `rls_check.py` ("guests are notified when the time changes", "someone who can't go is told the new date, and only that"); `email_queue.py` ("two moves send one email…"); `unit_sendEmails.mjs`, `unit_notifications.mjs`, `Activity.test.tsx` |
| SYS-H5 | Host deletes the event | Guests get `event_cancelled`, event id cleared | `rls_check.py` ("guests are notified when an event is cancelled") |
| SYS-H6 | Host locks an open event | `event_locked` to guests | `test_8_07_open_events.py` ("everyone is told it's on"); `lock_event_concurrency.py` (a refused lock notifies nobody) |
| SYS-H7 | Invited guest, event within 24 hours | One `rsvp_reminder` | `test_8_06_nudges.py` ("running it again doesn't remind twice") |
| SYS-H8 | Host uses /remind | Invited and Maybe reminded | `test_8_06_nudges.py` ("the host's /remind reaches the unanswered guest") |
| SYS-H9 | Photo added | One bundled `photos_added` for host and Going | `rls_check.py` ("the host gets one bundled notification that counts all 30") |
| SYS-H10 | Split debt created | `split_owed` to the debtor | `test_8_03_splits.py` ("Jo is told in Activity"); `test_8_18_receipts.py` ("Jo is told she owes") |
| SYS-H11 | Split payment reported | `payment_claimed` to the person owed | `email_queue.py` ("Jo's report gives the payer one task to confirm", via the queue) |
| SYS-H12 | Bill sent | `receipt_to_claim` to everyone but the payer and anyone who said Can't go | `test_8_18_receipts.py` ("Hannah and Jo are asked to pick what they had") |
| SYS-H13 | Collection started on an event | `collect_started` | `test_s1_1_collections.py` ("Gary is told a collection started") |
| SYS-H14 | Collection deadline near, share unpaid | One `collect_reminder` | `test_s1_1_collections.py` ("…but people who haven't paid get a reminder") |
| SYS-H15 | Email-worthy item | One outbox row; claimed once | `email_queue.py` ("Jo gets one 'you owe' email", "running the job again sends nothing more", "'you owe' carries the event and the debt"); `unit_sendEmails.mjs` ("every emailed type links where Activity goes") |
| SYS-H16 | New item or message | Badges recount | none |
| SYS-H17 | Event deleted | Id kept | `event_delete_money.py` ("a deleted event identifier stays reserved on direct insert") |
| SYS-H18 | Account deleted | Personal data gone, history kept | `delete_account.py` ("deletes the account", "the friend still has the payment history") |
| SYS-H19 | Can't go without an account | The host gets one item, `Name can't make it to title` (Someone with no name); nobody else does | `rls_check.py` ("the host gets exactly one Activity item per decline, with no actor") |
| SYS-H20 | The email timer, set up, with an email waiting | One request to `send-emails` with its secret; none otherwise | `email_timer.py` ("with a waiting email it queues exactly one request", "with nothing waiting it makes none"); `unit_sendEmails.mjs` ("only the timer secret…") |
| SYS-H21 | A report is made | One email to the wya team, without the words, note, pictures or names | `email_queue.py` ("one report queues one email", "running the job again sends no second one", "the hourly cap doesn't hold reports back"); `unit_sendEmails.mjs` ("a report goes to the team's own inbox…") |
| SYS-E1 | Host's own RSVP row | Nothing | none |
| SYS-E2 | Direct invite | Host not told `joined` | none |
| SYS-E3 | Host lets someone in | `join_approved`, no `rsvp` | none |
| SYS-E4 | Taking a share in an event collection | Host gets `joined` then `rsvp` | none |
| SYS-E5 | Request declined or guest removed | Nothing tells the person | none |
| SYS-E6 | Edit of other fields, or an open event's earliest time | Nothing | none |
| SYS-E7 | Declined or requested when the event changes | Left out | none |
| SYS-E8 | Maybe, Going or already nudged | No automatic reminder | `test_8_06_nudges.py` ("Going guests aren't reminded") |
| SYS-E9 | Open event near its earliest candidate | No reminder until the host locks a time (fixed in #308) | `test_8_06_nudges.py` ("an open event sends no reminder while its time isn't set") |
| SYS-E10 | Guest uses /remind | Refused | `test_8_06_nudges.py` ("guests can't /remind") |
| SYS-E11 | Second /remind within 12 hours | `rate_limited` | `test_8_06_nudges.py` ("a second /remind within 12 h is refused (rate_limited)") |
| SYS-E12 | Maybe or invited when photos are added | Not told | `rls_check.py` ("guests who aren't going aren't notified") |
| SYS-E13 | Collection share created | No item | none |
| SYS-E14 | Split payment confirmed | Debtor not told | none |
| SYS-E15 | Bill sent on an event with declined or unanswered guests | Unanswered guests are told. Declined guests aren't, and can't see the bill or claim from it (#518) | `test_8_18_receipts.py` ("a declined guest isn't asked to claim the bill", "…and sees it nowhere: Home, Money or its page") |
| SYS-E16 | Bill reopened | Old `split_owed` items deleted, `receipt_reopened` sent | none |
| SYS-E17 | Standalone collection started | Nobody told | none |
| SYS-E18 | Collection still open at its deadline | Expired, everyone told | `test_s1_1_collections.py` ("…and everyone is told") |
| SYS-E19 | Item type with no email | Not queued | none |
| SYS-E20 | Reminders off | Not queued | `email_queue.py` ("nothing is queued for someone who opted out") |
| SYS-E21 | Anyone but the service role claims or marks emails | Refused | `email_queue.py` ("a signed-in person can't claim emails", "a signed-out visitor can't either", "nor mark one as sent") |
| SYS-E22 | Sending while off (the default) | Nothing claimed or sent | `unit_sendEmails.mjs` ("off unless the switch and every setting are there"); the credential is still to come (#100, #154) |
| SYS-E23 | Job run early or twice | Only what's due, once | `test_8_06_nudges.py` ("running it again doesn't remind twice"); `test_s1_1_collections.py` ("running it again changes nothing") |
| SYS-E24 | Over a rate limit | `rate_limited` | `test_8_06_nudges.py` (remind); `code_limits.sql` (sign-in codes) |
| SYS-E25 | Delete arrives on an open page | Reload or drop by id | none |
| SYS-E26 | Event or RSVP changes while a page is open | Seen on next focus | none |
| SYS-E27 | Reusing a deleted event's id | Refused | `event_delete_money.py` ("…stays reserved through create_event", "…on identifier updates") |
| SYS-E28 | delete-account can't read the file paths | Nothing deleted | none |
| SYS-E29 | Account deletion with upcoming events, open collections, refunds due or debts | Refused with the hint | `delete_account.py` ("refused while they owe money", "refused while hosting an upcoming event"); none for open collections or refunds due |
| SYS-E30 | File removal fails after deletion | Logged, files stay | none |
| SYS-E31 | Reminder to a reserved test domain | Marked skipped, never sent | `email_queue.py` ("reminders to reserved test domains are never handed out") |
