# Roles and permissions

Who can do what, everywhere in wya. Every cell comes from the migrations (row-level security policies, column grants, the `private.*` helpers and each security-definer function's own checks), then compared with the screens, `docs/ACCESS_MATRIX.md` and the tests. Where they disagree, the "Disagreements" section says so; nothing here has been fixed.

Sources: the latest definition of each function in `supabase/migrations/` (newest file wins). Helpers: `is_event_host`, `can_chat` (`20261010000200_access_control.sql`), `is_event_guest`, `shares_event_with`, `rsvp_join_guard`, `rsvp_capacity` (`20261017000100_invite_hardening.sql`), `can_view_photos`, `can_invite`, `get_event_addresses`, profile column grant (`20261207000300_declined_and_phone.sql`), `can_add_photos`, `is_going`, `bill_people` (`20261019000000_bills_everyone_album_anytime.sql`), `can_see_receipt`, `receipt_for_payer` (`20261017001000_receipts.sql`), `can_see_collection`, `has_collection_request`, `is_collection_organiser` (`20261022000000_collection_links.sql`), `add_collect_share`, `make_collection_guest` (`20261210000200_collection_full_event.sql`), `obligation_for` (`20261011000000_pledges.sql`), `block_event_delete_with_money`, `event_delete_block` (`20270101000300_keep_dispute_history.sql`). Events column grant: `20261012000200_address_gating.sql` plus later `grant select (…)` lines. Screens: `src/app/event/[id].tsx` (`isHost`, `isGoing`, `onBills`, `canChat`), `src/lib/inviteAccess.ts`, `src/components/album/AlbumTab.tsx`, `src/app/collect/[id].tsx`, `src/app/(tabs)/home.tsx`.

Legend: [README](README.md#how-to-read-these). The state diagrams below are `stateDiagram-v2`: each box is a state, each arrow is labelled "who: function or trigger". Out of scope (AGENTS.md): the wallet, pledges and no-show fines, the assistant, push and live location. Where pledge code still guards something, it's named once and not drawn.

## 1. Who's who

RSVP statuses in the database are `invited`, `requested`, `yes`, `maybe` and `no` (`rsvps_status_check`, `20261017000100_invite_hardening.sql`). The app calls them Invited, Asked to join, I'm in / Going, Maybe and Can't go.

| Role | How you get it | What the database calls it |
|---|---|---|
| Signed-out visitor | No session; has an invite link `/invite/<code>` or a collection link `/c/<code>` | `anon`: no table rights at all (`20261208000100_anon_no_tables.sql`), only the link previews, `get_invite_preview`, `get_invite_preview_v2`, `get_invite_preview_v3` (adds a live deposit's amount and due date) and `get_collection_preview` (adds the event's photo), plus `decline_invite` |
| Signed-in stranger | Signed in, no RSVP row, not host | `authenticated`, every helper returns false |
| Host | Created the event | `events.host_id = auth.uid()`, `private.is_event_host` |
| Going guest | RSVP `yes` | `can_chat`, `is_event_guest`, `can_add_photos` (until 30 days after), `is_going` |
| Maybe guest | RSVP `maybe` | `can_chat`, `is_event_guest`, `is_going`; no photo uploads |
| Unanswered guest (pending) | RSVP `invited`: accepted a link, was let in by the host, or invited directly | `is_event_guest`, `is_going`; no chat, no uploads |
| Declined guest | RSVP `no` | `is_event_guest` and `is_going` still true; `can_view_photos`, `can_invite` and `get_event_addresses` exclude `no` |
| Requester | RSVP `requested` (accepted a link that needs approval) | Excluded from every helper: not a guest |
| Removed guest | Host ran `remove_guest`, or `decline_join` on their request | RSVP row deleted, row in `event_removed_guests` (blocks `accept_invite`) |
| Marked absent | Host ticked them as not there (`record_attendance`), `attended = false` | Drops out of `is_going`, `bill_people`, `can_add_photos` and split eligibility |
| Collection organiser | Started a collection (`create_collection` needs the host; standalone needs nobody) | `collections.organiser_id`, `collection_for_organiser`; recipient on every share |
| Collection member | Has a share (`obligations.kind = 'collect'`) | State from the share: in, says paid, confirmed, disputed, refund asked, refunded |
| Collection requester | Tapped I'm in on `/c/<code>` and isn't an event guest | `collection_requests.status`: requested, approved, declined, withdrawn |
| Event guest, not in the collection | Any `is_event_guest` on a collection's event (includes Unanswered and Declined) | Sees the collection; `can_join` |
| Bill payer | Started a receipt bill or a split | `receipts.payer_id`, `split_bills.payer_id`, `receipt_for_payer` |
| Person on a bill | `is_going`: host or any guest not `requested`, not marked absent and not declined, unless they paid a bill there | `bill_people`; sees bills once sent |
| Debtor | `obligations.guest_id` | `obligation_for(…, 'guest')` |
| Person being paid | `obligations.host_id` (the payer for splits and bills, the organiser for collections) | `obligation_for(…, 'host')` |
| Code-only account | Signed in with an emailed code, no password (#96) | Same `authenticated` role; no rule in the database tells it apart from a password account |

## 2. Lifecycles

### 2.1 RSVP

```mermaid
stateDiagram-v2
  %% src: accept_invite (20261210000300_invite_full_event.sql); approve_join, decline_join, rsvp_join_guard, rsvp_capacity (20261017000100); remove_guest (20261010000300); approve_action (20261207000300); make_collection_guest, decline_invite (20261230000200); "Users can update own RSVPs" policy + update (status, additional_details) grant (20261010000200)
  state "No RSVP" as none
  state "Asked to join (requested)" as requested
  state "Invited (unanswered)" as invited
  state "Going (yes)" as yes
  state "Maybe" as maybe
  state "Can't go (no)" as no
  state "Removed (row deleted, on removed list)" as removed

  [*] --> none
  none --> invited : person, accept_invite on a link without approval or a one-person link
  none --> requested : person, accept_invite on a link that needs approval
  none --> invited : anyone who can invite, approve_action invite_people
  none --> yes : collection organiser, approve_request or the person's own join, via make_collection_guest
  requested --> invited : host, approve_join
  requested --> removed : host, decline_join
  requested --> yes : host only, approve_request on their own collection via make_collection_guest (ROLE-D2)
  invited --> yes : guest, update rsvps (rsvp_capacity refuses when full)
  invited --> maybe : guest, update rsvps
  invited --> no : guest, update rsvps
  yes --> maybe : guest, update rsvps
  yes --> no : guest, update rsvps
  maybe --> yes : guest, update rsvps (capacity checked)
  maybe --> no : guest, update rsvps
  no --> yes : guest, update rsvps (capacity checked)
  no --> maybe : guest, update rsvps
  invited --> yes : collection organiser or the guest joining, make_collection_guest
  no --> yes : the guest joining a collection, make_collection_guest
  maybe --> yes : the guest joining a collection, make_collection_guest
  invited --> removed : host, remove_guest
  yes --> removed : host, remove_guest
  maybe --> removed : host, remove_guest
  no --> removed : host, remove_guest
  invited --> [*] : the guest, delete_my_account (upcoming events only)
  yes --> [*] : the guest, delete_my_account (upcoming events only)
  removed --> removed : accept_invite refuses, 42501
```

- Nobody can go back to `invited`: the update policy's check allows only `yes`, `no`, `maybe` (`rls_check.py` "can't set their status back to 'invited'").
- A requester can't change their own status (`rsvp_join_guard`, hint `join_pending`) and can't delete their row (delete revoked), so there is no way to take back a request or leave an event.
- `maybe` can also turn into `no` at the pledge cutoff (`process_pledge_deadlines`), but only on pledge events, which are off.

### 2.2 Event

```mermaid
stateDiagram-v2
  %% src: create_event, update_event (security invoker, 20261207000400); lock_event (20261210074040); add_slots (20261017000700); delete_event (20261210071230); block_event_delete_with_money (20270101000300); can_add_photos; check_in; record_attendance
  state "Open: Time TBD (kind open)" as open
  state "Fixed (kind fixed)" as fixed
  state "Under way and past (date reached, derived)" as past
  state "Delete refused: has_money" as blocked
  state "Deleted" as deleted

  [*] --> open : host, create_event with candidate times
  [*] --> fixed : host, create_event with a date
  open --> open : host, add_slots or update_event, guests set_availability
  open --> fixed : host, lock_event on a future candidate
  fixed --> fixed : host, update_event (notify_event_change tells guests)
  fixed --> past : time passes
  past --> past : guests check_in (2h before to end), host record_attendance (start to 7 days), photos until 30 days
  open --> deleted : host, delete_event or direct delete, no money on it and never disputed
  fixed --> deleted : host, delete_event or direct delete, no money on it and never disputed
  past --> deleted : host, delete_event or direct delete, no money on it and never disputed
  fixed --> blocked : host deletes while a debt is owed, excuse pending, paid or disputed, or was ever disputed
  past --> blocked : host deletes while a debt is open or paid, or was ever disputed
  open --> blocked : host deletes while a debt is open or paid, or was ever disputed
  blocked --> fixed : nothing changes
  deleted --> [*]
```

- The money block (`events_block_delete_with_money`) has one exemption: wallet test mode on and a `@wya.test` host (only switched on in `wya-dev`).
- Standalone collections have a hidden event (`kind = 'collection'`) that nobody but the organiser can read; it isn't drawn here.
- "Past" isn't stored. Each function compares `now()` with `events.date`.

### 2.3 Collection

```mermaid
stateDiagram-v2
  %% src: create_collection, create_standalone_collection (20261022000000); check_collection_funding, go_ahead_anyway, mark_booked, cancel_collection, extend_deadline, process_collection_deadlines (20261021000000)
  state "Open" as open
  state "Funded" as funded
  state "Booked" as booked
  state "Cancelled" as cancelled
  state "Expired" as expired

  [*] --> open : host, create_collection, or anyone, create_standalone_collection
  open --> open : organiser, extend_deadline
  open --> funded : system, check_collection_funding when enough payments are confirmed
  open --> funded : organiser, go_ahead_anyway (at least one confirmed)
  funded --> open : system, check_collection_funding after a refund ask, leave or dispute (not after go ahead anyway)
  funded --> booked : organiser, mark_booked
  open --> cancelled : organiser, cancel_collection
  funded --> cancelled : organiser, cancel_collection
  open --> expired : cron every 15 minutes, process_collection_deadlines at the deadline
  booked --> [*]
  cancelled --> [*]
  expired --> [*]
```

Cancelling or expiring runs `close_collection_shares`: unpaid shares are deleted, paid ones get a refund request. A share with payment history (a disputed one) is kept as waived, detached from the collection.

### 2.4 Collection share and request

```mermaid
stateDiagram-v2
  %% src: request_to_join (20261209000000); approve_request, decline_request, withdraw_request, join_collection (20261022000000); add_collect_share (20261210000200); claim_paid, confirm_received (20261207000000); dispute_payment (20261210071359); leave_collection, mark_refunded, close_collection_shares (20261021000000)
  state "Request waiting" as req
  state "Request declined" as declined
  state "Request withdrawn" as withdrawn
  state "In, owes (owed)" as owed
  state "Says paid (paid, unconfirmed)" as says
  state "Confirmed (final)" as confirmed
  state "Disputed" as disputed
  state "Refund asked" as refundask
  state "Refunded" as refunded
  state "Share deleted (never reported)" as gone
  state "Kept as history (waived)" as kept

  [*] --> req : signed-in stranger, request_to_join from the link
  [*] --> owed : event guest, join_collection or request_to_join (straight in)
  req --> owed : organiser, approve_request (makes them Going if the event isn't full)
  req --> declined : organiser, decline_request
  req --> withdrawn : requester, withdraw_request
  withdrawn --> req : requester, request_to_join again
  declined --> declined : request_to_join refuses, hint declined
  owed --> says : member, claim_paid
  disputed --> says : member, claim_paid
  says --> confirmed : organiser, confirm_received
  says --> disputed : organiser, dispute_payment
  owed --> gone : member, leave_collection, or system, close_collection_shares
  disputed --> kept : member, leave_collection, or system, close_collection_shares
  says --> refundask : member, leave_collection, or cancel or expiry
  confirmed --> refundask : member, leave_collection, or cancel or expiry
  refundask --> refunded : organiser, mark_refunded
  refundask --> confirmed : organiser, refuse_refund (kept as refused, can still be refunded)
  refundask --> disputed : organiser, dispute_payment, if never confirmed
  confirmed --> confirmed : dispute_payment refuses, payment_confirmed
```

### 2.5 Bill (receipt)

```mermaid
stateDiagram-v2
  %% src: create_receipt (20261019000100), create_bill (20261207000400), save_receipt_draft, edit_receipt_item, lock_receipt, unlock_receipt, cancel_receipt (20261017001000), send_receipt (20261019000000), require_payid trigger (20261208000000), set_receipt_claims (20261019000200), confirm_receipt_share
  state "Draft (payer only)" as draft
  state "Claiming (sent)" as claiming
  state "Locked (debts made)" as locked
  state "Cancelled" as cancelled

  [*] --> draft : anyone on the bills, create_receipt or create_bill
  draft --> draft : payer, save_receipt_draft, edit_receipt_item, begin_receipt_scan
  draft --> claiming : payer, send_receipt (needs a PayID, lines must add up)
  claiming --> claiming : people on the bill, set_receipt_claims and confirm_receipt_share, payer edit_receipt_item
  claiming --> locked : payer, lock_receipt once nothing blocks (create_split_core makes the debts)
  locked --> claiming : payer, unlock_receipt while every debt is still owed (debts removed)
  draft --> cancelled : payer, cancel_receipt
  claiming --> cancelled : payer, cancel_receipt
  locked --> cancelled : payer, cancel_receipt (cancel_split waives open debts, paid ones stay)
  cancelled --> [*]
```

### 2.6 Debt (obligation) for splits and bills

```mermaid
stateDiagram-v2
  %% src: create_split_core (20261019000100), claim_paid, confirm_received (20261207000000), dispute_payment (20261210071359), waive_obligation (20261210074535), cancel_split (20261017000300), submit_excuse (20261021000000), resolve_excuse (20261011000000), log_obligation_event (20261209000300), delete_my_account (20261210000100)
  state "Owed" as owed
  state "Reported (paid, unconfirmed)" as reported
  state "Confirmed (paid, final)" as confirmed
  state "Disputed" as disputed
  state "Excuse waiting (legacy)" as excuse
  state "Waived" as waived

  [*] --> owed : payer, create_split or lock_receipt
  owed --> reported : debtor, claim_paid (history row reported)
  disputed --> reported : debtor, claim_paid
  reported --> confirmed : person being paid, confirm_received (history row confirmed)
  reported --> disputed : person being paid, dispute_payment (history row disputed)
  owed --> excuse : debtor, submit_excuse
  disputed --> excuse : debtor, submit_excuse
  excuse --> waived : person being paid, resolve_excuse yes
  excuse --> owed : person being paid, resolve_excuse no
  owed --> waived : person being paid, waive_obligation, or payer, cancel_split, or their delete_my_account
  disputed --> waived : person being paid, waive_obligation, or payer, cancel_split
  owed --> [*] : payer, unlock_receipt deletes the debts while all are owed
  confirmed --> confirmed : dispute_payment and waive_obligation refuse
```

Collection shares follow 2.4 instead: `waive_obligation` and `submit_excuse` refuse them.

## 3. Permission matrices

Cells: **yes**, **no**, or a condition. The enforcing place follows in brackets. "Screen" notes where the app hides or shows something differently from the database.

### 3.1 Events

Columns: **Out** signed out, **Str** signed-in stranger, **Host**, **Yes** Going, **Maybe**, **Inv** unanswered, **No** declined, **Req** asked to join, **Rem** removed.

| Action | Out | Str | Host | Yes | Maybe | Inv | No | Req | Rem | Enforced by |
|---|---|---|---|---|---|---|---|---|---|---|
| Invite preview (title, date, host, counts, never the address) | yes | yes | yes | yes | yes | yes | yes | yes | yes | `get_invite_preview`, `_v2`, `_v3` (anon granted) |
| Live deposit on the invite (amount and due date only) | yes | yes | yes | yes | yes | yes | yes | yes | yes | `get_invite_preview_v3`: link `open`; the host's own collection for this event, not standalone, open, before its deadline, not full |
| See the event row | no | no | yes | yes | yes | yes | yes | no | no | policy "Events viewable by host and guests" (`is_event_guest` excludes `requested`) |
| See the address | no | no | yes | yes | yes | yes, except pledge events | no | no | no | `events.address` not in column grant; `get_event_addresses` |
| See coordinates | no | no | no | no | no | no | no | no | no | `latitude`, `longitude` not in column grant (ROLE-D10, fixed) |
| See contact numbers | no | no | yes | yes | yes | yes, except pledge events | no | no | no | `contact_numbers` not in column grant; `get_event_contacts`, same people as the address (ROLE-D11, fixed) |
| See who's going (names, photos) | no | no | yes, every status | yes or maybe rows | same | same | same | no | no | `get_guest_list` |
| See RSVP notes, attendance, reliability | no | no | everyone's | own row only | own | own | own | own row | no | `get_guest_list` columns host-only; rsvps policy "self or host"; `get_reliability` |
| See host's track record | no | if they share an event | yes | yes | yes | yes | yes | no | no | `get_host_record` (`shares_event_with`) |
| Answer RSVP | no | no | n/a | yes | yes | yes | yes | no, `join_pending` | no | policy "Users can update own RSVPs", grant on `status`, `additional_details`; `rsvp_join_guard`; `rsvp_capacity` |
| Check in | no | no | no | 2h before to the end | no | no | no | no | no | `check_in` |
| Read chat | no | no | yes | yes | yes | no | no | no | no | policy "Chat viewable…" (`can_chat`); `get_my_chats` |
| Write text or image | no | no | yes | yes | yes | no | no | no | no | insert policy + column grant (`kind` text or image, no `data`) |
| Post a card: poll, plan | no | no | yes | yes | yes | no | no | no | no | `create_poll`, `post_plan`, `add_plan_item` (`can_chat`) |
| Post a card: equal split | no | no | yes | yes, not absent | no | no | no | no | no | `create_split_core` eligible list |
| Post a card: split with custom shares | no | no | yes | yes, not absent | no | no | no | no | no | `create_split` (host or Going). Screen: Ask for money only for `isGoing` or the host |
| Post a collect card | no | no | yes | yes, not absent | no | no | no | no | no | `create_collection` |
| Vote in a poll / close it | no | no | vote, close any | vote, close own | same | no | no | no | no | `vote_poll` (`can_chat`), `close_poll` (starter or host) |
| See the plan | no | no | yes | yes | yes | yes | yes | no | no | `get_plan`, policy "Event people see the plan" (`is_event_guest`) (ROLE-D13) |
| Change or remove plan items | no | no | any | add, delay; remove own | same | no | no | no | no | `add_plan_item`, `delay_plan_item` (`can_chat`), `remove_plan_item` (owner or host) |
| See photos | no | no | yes | yes | yes | yes | no | no | no | `can_view_photos`; storage "Album: viewers can read"; `get_album` |
| Add photos | no | no | until 30 days after | until 30 days after, not absent | no | no | no | no | no | `can_add_photos`; storage "Album: add to your own folder"; `add_photo` |
| Delete photos | no | no | anyone's | own | own | own | own (files kept) | no | no | `delete_photo`; storage "Album: owner or host can delete" |
| Get or share the invite link, one-person links, direct invites | no | no | yes | if host allows | if host allows | if host allows | no | no | no | `can_invite` (`get_invite_code`, `create_personal_invite`, `approve_action`). Screen: `canInvitePeople` matches |
| Change the link's limits and approval | no | no | yes | no | no | no | no | no | no | `set_invite_limits` |
| Let in or decline requests, remove people | no | no | yes | no | no | no | no | no | no | `approve_join`, `decline_join`, `remove_guest` |
| Remind unanswered guests | no | no | yes | no | no | no | no | no | no | `remind_unanswered` |
| Edit the event | no | no | yes | no | no | no | no | no | no | policy "Hosts can update events"; `update_event` (invoker). Screen: edit page shows "Event not found" to others |
| Delete the event | no | no | yes, unless money on it or ever disputed | no | no | no | no | no | no | `delete_event`; policy "Hosts can delete events"; `events_block_delete_with_money` |
| Add candidate times, lock the time | no | no | yes, future times only | no | no | no | no | no | no | `add_slots`, `lock_event` |
| Mark candidate times | no | no | yes | yes | yes | yes | yes, RSVP unchanged | no | no | `set_availability` (`is_event_guest`) |
| Mark who came | no | no | start to 7 days after | no | no | no | no | no | no | `record_attendance` |
| See another person's profile (name, photo) | no | no | guests and requesters | people sharing an event | same | same | same | own only | no | policy "Profiles viewable by self and people sharing an event" (`shares_event_with`) |
| See another person's phone number | no | no | no | no | no | no | no | no | no | profile column grant (no `phone`); own through `get_my_phone` |

### 3.2 Bills and splits

Columns: **Payer**, **On** a person on the bill (`is_going`: host or any guest who isn't `requested`, absent or declined, so Going, Maybe and Unanswered; #518), **Absent** a guest marked absent, **Req** requester, **Str** stranger, **Out** signed out.

| Action | Payer | On | Absent | Req | Str | Out | Enforced by |
|---|---|---|---|---|---|---|---|
| Start a bill | yes (is on the bill) | yes | no | no | no | no | `create_receipt` (`is_going`) |
| Upload the receipt photo | own folder | own folder | no | no | no | no | storage "Receipts: add to your own folder" (`is_going`) |
| See a draft bill's lines | yes | no | no | no | no | no | `can_see_receipt` (draft: payer only) |
| See a draft bill's photo | yes (the uploader) | no | no | no | no | no | storage "Receipts: uploader and people going can read" |
| Edit, scan, send a draft | yes (send needs a PayID) | no | no | no | no | no | `receipt_for_payer`; `require_payid` trigger |
| See a sent bill (lines, people, shares) | yes | yes (ROLE-D4) | no | no | no | no | `can_see_receipt`; `get_receipt` |
| Tick what you had, confirm your share | yes | yes, while claiming | no | no | no | no | `set_receipt_claims`, `confirm_receipt_share` |
| Edit lines while claiming | yes | no | no | no | no | no | `edit_receipt_item` |
| Lock, reopen, cancel | yes (reopen only while every debt is owed) | no | no | no | no | no | `lock_receipt`, `unlock_receipt`, `cancel_receipt` |
| See a split | yes | only if they owe on it | same | no | no | no | policy "Payers and participants see splits"; `get_split` |
| Cancel a split | yes | no | no | no | no | no | `cancel_split` |

### 3.3 Debts (splits, bills, collections)

| Action | Debtor | Person being paid | Others on the same split | Event host who isn't on it | Anyone else | Enforced by |
|---|---|---|---|---|---|---|
| See the debt | yes | yes | their share's status only | no | no | policy "Guest and host see their obligations"; `get_split`; `get_my_dues` |
| See the recipient's PayID | while owed or disputed | own | no | no | no | `get_payment_instructions` (`obligation_for` guest) |
| Report "I've paid" | while owed or disputed | no | no | no | no | `claim_paid` |
| Confirm, or "Not received" | no | while reported, unconfirmed | no | no | no | `confirm_received`, `dispute_payment` |
| Let someone off | no | while owed, excuse pending or disputed; not collections | no | no | no | `waive_obligation` |
| Send or decide an excuse (legacy) | send | decide | no | no | no | `submit_excuse`, `resolve_excuse` |
| Payment history | yes | yes | no | no | no | policy "Guest and host see their payment history"; written only by `obligation_event_log` |
| Write a debt or its history directly | no | no | no | no | no | insert, update, delete revoked on `obligations` and `obligation_events` |

### 3.4 Collections

Columns: **Out** signed out with the link, **Str** signed-in stranger (no request), **Org** organiser, **Guest** event guest not in it (any non-requested RSVP), **Host** event host who isn't the organiser, **Mem** member (any share state), **Wait** request waiting, **Dec** request declined or withdrawn.

| Action | Out | Str | Org | Guest | Host | Mem | Wait | Dec | Enforced by |
|---|---|---|---|---|---|---|---|---|---|
| Link preview (title, amount, organiser, counts) | yes | yes | yes | yes | yes | yes | yes | yes | `get_collection_preview` (off links show only title and organiser) |
| Event photo on the link preview | yes | yes | yes | yes | yes | yes | yes | yes | `get_collection_preview` `event_image` (null if standalone, absent if the link is off; nothing else about the event) |
| Start one on an event | no | no | n/a | Going, not absent | yes | n/a | no | no | `create_collection` (needs a PayID, one live per event) |
| Start a standalone one | no | yes | n/a | yes | yes | yes | yes | yes | `create_standalone_collection` (PayID, 10 an hour) |
| Open the collection page (people, states, counts) | no | no | yes | event collections only | no (ROLE-D16) | yes | own request and totals only (ROLE-D17) | own request and totals only (ROLE-D17) | `can_see_collection`, `get_collection`; policy "Organisers and guests see collections" |
| Join straight away | no | no | no, `is_organiser` | while open, before the deadline, not full | no | already in | no | no | `join_collection`, `request_to_join` (event guest branch), `add_collect_share` |
| Ask to join | no | yes, while open | no | joins instead | asks (has no RSVP) | no | already waiting | withdrawn: yes; declined: no | `request_to_join` |
| Withdraw a request | no | no | no | no | no | no | yes | no | `withdraw_request` |
| Let in or decline requests | no | no | yes | no | no | no | no | no | `approve_request`, `decline_request` (`collection_for_organiser`) |
| Report I've paid | no | no | no | no | no | own share | no | no | `claim_paid` |
| Confirm, "Not received", refuse a refund, mark refunded | no | no | yes | no | no | no | no | no | `confirm_received`, `dispute_payment`, `refuse_refund`, `mark_refunded` |
| Leave | no | no | no | no | no | yes (unpaid share closed, paid share asks for a refund) | no | no | `leave_collection` |
| Book, go ahead anyway, extend, cancel, change the link | no | no | yes | no | no | no | no | no | `mark_booked`, `go_ahead_anyway`, `extend_deadline`, `cancel_collection`, `set_collection_link` |
| See the link code | no | no | yes | no | no | no | no | no | `get_collection` (`link_code` organiser only) |
| Report the link | no | yes | yes | yes | yes | yes | yes | yes | `report_collection` |
| Become a guest of the event | no | no | n/a | becomes Going on joining | n/a | yes, unless removed or the event is full | becomes Going when approved; only by the host if they're `requested`, or not on an event that needs approval (ROLE-D2) | no | `make_collection_guest` |
| Insert or edit collections, requests directly | no | no | no | no | no | no | no | no | insert, update, delete revoked |

### 3.5 Your own account

| Action | Password account | Code-only account | Others | Enforced by |
|---|---|---|---|---|
| Edit your name and photo | yes | yes | no | policy "Users can update own profile"; avatar storage folder policies |
| Read your own phone | yes | yes (optional) | never | `get_my_phone` |
| Set or remove your PayID | yes; remove refused while owed money or collecting | same | no | `set_payid`, `remove_payid` |
| Read notifications, mark read | own | own | no | notifications policies; update grant on `read_at` only |
| Export your data | yes | yes | no | `export_my_data` |
| Delete your account | yes, once no upcoming hosted events, open collections, refunds due or unsettled debts | same | no | `delete_my_account` (through the `delete-account` Edge Function) |
| Email reminders on or off | yes | yes | no | `set_email_reminders` |

## 4. Disagreements

Read from the code, not run. Each is a possible bug or an outdated document; reproduce before changing anything. "Decide" means it needs the owner's answer.

| ID | Where they disagree | What happens | Files |
|---|---|---|---|
| ROLE-D1 | Screen vs database (fixed, #458) | Someone asking to join can't read the event row, so Home dropped the event. It now shows "Asked to join" without event details, and the event page says "Waiting to be let in" (#399). | `src/hooks/useMyEvents.ts`, policy in `20261010000200_access_control.sql` |
| ROLE-D2 | Database vs host approval (fixed, #498) | An organiser who isn't the host could let in a person the host hadn't: still waiting, or never asked on an event that needs approval. That made them Going. That approval is now refused ("The host needs to let them in first") and the request and RSVP stay as they were. The host's own approval still works. | `20261230000200_host_decides_who_joins.sql` |
| ROLE-D3 | Screen vs database | Fixed (#457): `create_split` with custom shares accepted Maybe, Unanswered and Declined guests as the payer. It now takes only the host and Going guests, like the app. Itemised bills stay open to every guest who hasn't declined (#518). | `20261229000000_split_poster_going.sql` (`create_split`) |
| ROLE-D4 | ACCESS_MATRIX vs code | ACCESS_MATRIX says people see a receipt's photo and lines "Going, once the bill is shared". The code shows them to everyone on the bills: Maybe, Unanswered and Declined too (8.18 "bills for everyone"). The matrix looks out of date. Since #518 Declined isn't on the bills. | `docs/ACCESS_MATRIX.md` Money table, `20261019000000_bills_everyone_album_anytime.sql` |
| ROLE-D5 | ACCESS_MATRIX vs storage policy (fixed, #473) | Anyone on the event's bills could read a draft bill's photo. Now others read it only while the bill is being claimed or is locked. | `20261229000400_draft_receipt_photos.sql` |
| ROLE-D6 | ACCESS_MATRIX vs code (fixed, #470) | Leaving, cancelling and expiry deleted a disputed share and its history. A share with history is now kept as waived, detached from the collection (`former_collection_id`). Deleting the event still removes it. | `20261229000200_keep_payment_history.sql` |
| ROLE-D7 | ACCESS_MATRIX vs code | ACCESS_MATRIX has a "Withdrawn: took back a request, or left" column for events, but nothing lets anyone withdraw an event request or leave an event: rsvp deletes are revoked and `rsvp_join_guard` blocks requesters changing their status. Only collection requests can be withdrawn. | `docs/ACCESS_MATRIX.md`, `20261010000200_access_control.sql:258` |
| ROLE-D8 | ACCESS_MATRIX gap | The matrix has no column for unanswered guests (its "Pending" means asked to join). In the code they see the event, the address (except on pledge events), who's going and the photos. They can share the link if the host allows, mark times and use the bills, but can't chat or upload. | `docs/ACCESS_MATRIX.md`, helpers above |
| ROLE-D9 | ACCESS_MATRIX gap | "Photos: Member yes" doesn't separate viewing from adding. Adding needs Going (not Maybe), not marked absent, and is only allowed until 30 days after the event. Unanswered guests can view. | `20261019000000_bills_everyone_album_anytime.sql` (`can_add_photos`), `20261207000300_declined_and_phone.sql` (`can_view_photos`) |
| ROLE-D10 | Address gating gap (fixed, #475) | `events.latitude` and `longitude` were selectable by anyone who could read the event. Now nobody can select them, like `address`. The app doesn't write them. | `20261229000800_coordinates_follow_address.sql`, `src/lib/events.ts` |
| ROLE-D11 | ACCESS_MATRIX gap (fixed, #497) | `events.contact_numbers` (numbers the host types in) could be read by every guest, Declined included. Now nobody selects the column; `get_event_contacts` hands it to whoever gets the address. | `20261230000100_contact_number_declined.sql`, `src/lib/events.ts` |
| ROLE-D12 | ACCESS_MATRIX vs storage | Chat images sit in the public `event-images` bucket, so anyone with the URL can open one: declined, removed and signed-out people too. ACCESS_MATRIX says those roles can't read the chat. CLAUDE.md documents buckets as public-read by URL. | `20261012000100_chat_images.sql`, `CLAUDE.md` Storage note |
| ROLE-D13 | Small inconsistency | The plan (`get_plan`, `plan_items` policy) can be read by any `is_event_guest`, Declined and Unanswered included, but the plan card only appears in the chat, which they can't open. | `20261017000900_plans.sql` |
| ROLE-D14 | ACCESS_MATRIX vs code | "Nobody can delete an event that has open, reported or paid debts". The trigger exempts wallet test mode plus a `@wya.test` host (on in `wya-dev`), which is why `rls_check.py` "deleting an event deletes its debts" passes there. | `20261209000500_event_delete_keeps_money.sql` |
| ROLE-D15 | Not in ACCESS_MATRIX | A declined or unanswered guest can join an event's collection, and joining switches their RSVP to Going. | `make_collection_guest`, `join_collection` |
| ROLE-D16 | Screen vs database | The host of an event can't see a collection that a Going guest started on it: the host has no RSVP row, so `can_see_collection` and the collections policy say no. Guests can no longer start one (20261223000000), so this is only older collections. The event page shows the host no collect card but still offers "Collect money", which then fails with `already_collecting`. | `20261022000000_collection_links.sql` (`can_see_collection`, policy), `src/app/event/[id].tsx:179`, `:638` |
| ROLE-D17 | Fixed (#474) | A request alone (waiting, declined or withdrawn) shows the person's own request and the link preview's totals: no names, no payment states, no event details. Declined and withdrawn can't read the collection row. | `20261229000600_requester_view.sql` (`get_collection`, `has_collection_request`) |

## Platform differences

None. Every rule here is enforced in the database, so the web and the iPhone app get the same answers. The screens only decide which buttons to show, and they use the same checks on both (`src/app/event/[id].tsx` has no `Platform.OS` branch for roles).

## Coverage

| ID | Cell group | Expected result | Existing test |
|---|---|---|---|
| ROLE-1 | Signed out: no tables, only the link previews and Can't go | Refused, previews answer; deposit and photo only when allowed | `rls_check.py` ("every table has row-level security and nothing else is open signed out", "invite preview hides the address", "can't accept an invite", "can't get an invite code", "logged-out visitor can't get the guest list", "logged-out visitor can't list chats", "a signed-out visitor still gets the collection preview call (nothing for a missing code)", "signed out, the invite shows a live deposit's amount and date", "a passed deadline shows no deposit", "signed out, an open money link shows the event's photo", "a switched-off money link returns no photo at all"); `test_s1_1b_collection_links.py` ("the link works signed out", "signed-out visitors can't ask to join") |
| ROLE-2 | Stranger sees no event, profile, chat, guest list, address, photos | Empty or refused | `rls_check.py` ("can't open the seed event by id", "sees only their own profile", "sees no chat messages", "can't post in the seed event's chat", "stranger gets an empty guest list", "a stranger gets no address", "a stranger can't see it") |
| ROLE-3 | Host sees every guest, notes, track records | Full list | `rls_check.py` ("host sees guests with their notes", "host also sees guests who haven't answered", "host sees each guest's track record") |
| ROLE-4 | Guests see Going and Maybe only, no notes | Filtered list | `rls_check.py` ("guest sees only Going/Maybe", "guest never sees anyone's notes", "guest never sees pledges or track records") |
| ROLE-5 | Unanswered guest: event and address yes, chat and uploads no, link if allowed | As the matrix | `rls_check.py` ("can't read the chat before answering Going/Maybe", "an invited (unanswered) guest doesn't get the chat", "on a non-pledge event an invited guest gets the address", "unanswered invitee gets the share code", "unanswered invitee cannot share when host disables it", "a guest who hasn't answered can't upload", "the host and invited guests can see it") |
| ROLE-6 | Maybe: chat yes, address yes, uploads no | As the matrix | `rls_check.py` ("a Maybe guest gets the address", "a Maybe can't upload", "Photos tab: an invited guest (Maybe) sees it too"); chat for Maybe: none |
| ROLE-7 | Declined: who's going and times yes; address, photos, invites no | As the matrix | `rls_check.py` ("declined: no invite code", "declined: no one-person invite", "declined: no address", "declined: still sees who's going", "a Can't go guest loses the address again"); `test_8_07_open_events.py` ("a declined guest can still mark a time", "a declined time voter still cannot see photos", "a declined time voter still cannot share the invite link"); declined chat: none |
| ROLE-8 | Requester: no event, address or chat until let in | Refused | `test_8_01_invite_hardening.py` ("a requested person can't read the event", "…or its address", "…or post in its chat", "only the host can approve", "…and can now read the event", "a declined person can't ask again") |
| ROLE-9 | Removed guest loses event and album, can't rejoin | Refused | `rls_check.py` ("removed guest loses access to the event", "removed guest can't rejoin with the invite link", "a removed guest loses access to the album", "Photos tab: a removed guest no longer sees the album") |
| ROLE-10 | Host-only: edit, delete, remove, lock, limits, remind | Others refused | `rls_check.py` ("can't edit the host's event", "a guest can't remove anyone", "a guest can't delete the host's event", "{label} cannot lock a time: installed RPC checks the host", "{label} cannot delete the event through the RPC"); `test_8_01` ("guests can't change invite limits"); `test_8_06_nudges.py` ("guests can't /remind") |
| ROLE-11 | RSVP writes: own row, status and note only, capacity | As 2.1 | `rls_check.py` ("can't insert an RSVP directly", "can't move their RSVP to another event", "can't set their status back to 'invited'", "can change their answer"); `test_8_01` ("a full event refuses another …", "Maybe isn't capped") |
| ROLE-12 | Nobody reads another person's phone | Refused | `rls_check.py` ("can't read anyone's phone number"); `code_only_account.py` ("a phone can be saved optionally") |
| ROLE-13 | Cards and plan: only people who can chat | Others refused | `test_8_00_foundations.py` ("clients can't post as someone else", "post_bot_message isn't callable by users"); `test_8_02_polls.py` ("someone who can't chat can't vote", "strangers can't close a poll"); `test_8_09_plans.py` ("someone who can't chat can't add to the plan", "you can't remove someone else's item") |
| ROLE-14 | Photos: add (Going, 30 days, not absent), delete own or host | As the matrix | `rls_check.py` ("a no-show can't add photos", "the album is closed 30 days after the start", "a guest can't delete someone else's photo", "the host can delete anyone's photo") |
| ROLE-15 | Bills: payer-only edits, people on the bill claim, strangers nothing | As 3.2 | `test_8_18_receipts.py` ("only the payer edits the draft", "strangers can't see the bill", "only the payer can lock", "ticks are refused once locked", "only the payer can cancel a bill", "strangers can't start a bill on the event"); declined or unanswered on a bill: none |
| ROLE-16 | Draft receipt photo is the uploader's alone (ROLE-D5) | Fixed (#473) | `test_8_18_receipts.py` |
| ROLE-17 | Splits: who can split and who can be in one | As 3.2 | `test_8_03_splits.py` ("strangers can't see the split", "people who aren't Going can't be added to a split", "strangers can't split a bill on the event", "only the payer can cancel a split") |
| ROLE-18 | Custom-share split by a non-Going guest (ROLE-D3) | Refused (fixed in #457) | `test_8_03_splits.py` ("a guest whose answer is … can't post a split with custom shares") |
| ROLE-19 | Debts: report, confirm, dispute, waive, PayID, history | As 3.3 | `rls_check.py` ("only the guest can say they've paid", "nobody else gets the PayID", "the recipient cannot waive a confirmed debt"); `test_8_03` ("only the person owed can dispute it", "Gary can't dispute a confirmed split payment", "a stranger sees none of it", "nobody can write to the history directly", "Hannah can't see Gary's PayID through Jo's debt"); `test_payment_without_payid.py` ("the debtor cannot confirm a no-PayID payment") |
| ROLE-20 | Collections: organiser-only actions, no direct writes | Others refused | `test_s1_1_collections.py` ("a stranger can't start a collection", "nobody inserts collections directly", "not even the organiser can change the amount directly", "a stranger can't read it", "Gary can't confirm his own payment", "Gary can't mark himself refunded"); `test_s1_1b_collection_links.py` ("only the organiser can change the link", "strangers can't read requests", "Gary can't approve himself", "nobody writes requests directly") |
| ROLE-21 | Collection requests and joining by link | As 2.4 | `test_s1_1b` ("Sam can't open the collection before asking", "Jo withdraws her request", "…and can ask again", "Hannah declines Sam", "…and can't ask again with this link", "event guests join straight away through the link (no approval)", "…and now Sam can see the event", "a removed guest let into the collection is not added back to the event", "letting someone into a collection on a full event is refused") |
| ROLE-22 | Requester on the event moved to Going by a collection approval (ROLE-D2) | Refused unless the host approves (#498) | `test_s1_1b` ("an organiser who isn't the host can't let in someone the host hasn't", "…nor someone who never asked the host", "…once the host has, the organiser can", "the host's own approval still lets a waiting person in") |
| ROLE-23 | Event host who isn't the organiser sees the collection (ROLE-D16) | Possible bug | none |
| ROLE-24 | Waiting, declined or withdrawn requester opens the collection (ROLE-D17) | Their own request and the totals only (fixed in #474) | `CollectRequester.test.tsx`; `test_s1_1b_collection_links.py` |
| ROLE-25 | Leaving or closing keeps a disputed share's history (ROLE-D6) | Kept, nothing owed | `test_s1_1_collections.py` ("…it's kept, not owed, with its history", "cancelling keeps a disputed share and its history", "…but a disputed one is kept, not owed, with its history") |
| ROLE-26 | Event delete with money, or after any dispute | Refused, everything kept | `event_delete_money.py` ("a disputed payment keeps the event after the bill is cancelled", "a disputed share keeps the event after the collection is cancelled", "an event with an outstanding debt can't be deleted", "a reported payment keeps the event too", "a confirmed payment keeps the event", "a guest cannot delete the event", "a signed-out caller cannot delete the event") |
| ROLE-27 | Code-only account has the same rights as any account | Same as password account | `code_only_account.py` ("a code is enough to sign in", "a code account can set a PayID", "a code account without a phone can host", "their export has the email, the event and the payment", "deletes the account") |
| ROLE-28 | Requester sees they are waiting on the event page (ROLE-D1) | "Waiting to be let in" | `EventPage.test.tsx` |
| ROLE-29 | Coordinates are never selectable (ROLE-D10); contact numbers follow the address (ROLE-D11) | Coordinates refused; numbers as the address | `rls_check.py` ("a declined guest can't select events.latitude"), `access_matrix.py` ("declined: no contact number"), `unit_events.mjs` |
