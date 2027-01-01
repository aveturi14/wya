# Which test proves each access rule (#102)

One row for each row of [`ACCESS_MATRIX.md`](ACCESS_MATRIX.md). All of it runs with `bash scripts/test-db.sh`.

Files: **AM** `supabase/tests/access_matrix.py` (every role), **RLS** `supabase/tests/rls_check.py`, **8.01**, **8.03**, **8.07**, **8.18** `supabase/tests/phase8/test_8_*.py`, **C** `test_s1_1_collections.py` and `test_s1_1b_collection_links.py` in the same folder.

AM names a check `<role>: <what>`. The roles are `host`, `member`, `declined`, `pending`, `withdrawn`, `removed`, `signed out` and `stranger`; money checks add `debtor` and `other` (another person on the bill). "Member" is Going; Maybe is checked for chat. "Withdrawn" is someone who asked to join through the event's money link and took it back, because nobody can yet leave or withdraw from an event itself.

## Events

| Matrix row | AM checks | Also in |
|---|---|---|
| Invite preview | `<role>: sees the invite preview` | RLS "invite preview shows the event title" |
| Live deposit on the preview | `<role>: sees the live deposit's amount and date` | RLS "signed out, the invite shows a live deposit's amount and date" |
| Event photo on a money link | `<role>: sees the event photo on the money link` | RLS "signed out, an open money link shows the event's photo" |
| Can't go without an account | `<role>: can say Can't go through the link` (signed out and withdrawn), "removed: signed in, can't say Can't go through the link" | RLS "signed out: can say Can't go with a name and note" |
| Event details | `<role>: sees the event`, `<role>: no event details` | 8.01 "a requested person can't read the event" |
| Address | `<role>: gets the address`, `<role>: no address` | RLS "declined: no address" |
| Contact numbers | `<role>: gets the contact number`, `<role>: no contact number`, `<role>: can't select contact numbers` | none |
| Who's going | `<role>: sees who's going`, `<role>: no guest list` | RLS "guest sees only Going/Maybe" |
| RSVP notes, attendance, reliability | "host: sees every note", `<role>: sees no one's note in the guest list`, `<role>: reads only their own RSVP row`, `<role>: reads no one else's RSVP row`, `<role>: no reliability record of a guest` | RLS "guest never sees anyone's notes" |
| Phone numbers | `<role>: can't select phone numbers` | RLS "can't read anyone's phone number" |
| Chat | `<role>: can read the chat`, `<role>: can write in the chat`, `<role>: reads no chat`, `<role>: can't write in the chat` | 8.01 "…or post in its chat" |
| Photos (rows and files) | `<role>: sees the album`, `<role>: can't open the album`, `<role>: no photo rows`, `<role>: album file: no signed link` / `no direct download` / `folder lists nothing`, `<role>: can't upload to the album` | RLS "a stranger can't download it directly" |
| Removed from chat or photos | none | RLS "the host can remove a guest from chat", "a host of another event can't remove someone from this one", "removed from chat: reads no messages", "removed from photos: no photo rows", "...they see what they owe" |
| Mark candidate times | `<role>: can mark a time`, `<role>: can't mark a time`, "withdrawn: still can't mark a time after taking a request back" | 8.07 "a declined guest can still mark a time" |
| Invite link | `<role>: gets the invite link`, `<role>: no invite link`, `<role>: can't make a one-person link`, "member: no invite link once the host turns it off" | RLS "declined: no invite code" |
| Edit, delete, remove people | `<role>: can't edit the event`, `<role>: update_event is refused`, `<role>: delete_event is refused`, `<role>: remove_guest is refused` (also `approve_join`, `decline_join`, `set_invite_limits`), "host: can edit the event" | RLS "a guest can't remove anyone" |
| Report a message or photo | none: see RLS | RLS "a guest can report a message", "a stranger can't report a message they can't see", "someone who said Can't go can't report a message" |
| Report a person on the event | none: see RLS | RLS "a guest can report a person", "someone who isn't on the event can't be reported there" |

## Money

| Matrix row | AM checks | Also in |
|---|---|---|
| See the debt | `<role>: sees the debt`, `<role>: can't see someone's debt`, "other: sees only the share's status, not the debt's id" | 8.03 "strangers can't see the split" |
| Recipient's PayID | "debtor: gets the PayID while they owe", "debtor: no PayID once they've reported it paid", `<role>: gets no PayID for it`, `<role>: can't read the recipient's saved PayID`, "member: the recipient reads their own saved PayID" | 8.03 "Hannah can't see Gary's PayID through Jo's debt" |
| Report "I've paid" | `<role>: can't report it paid`, "member: the recipient can't report it paid" | RLS "only the guest can say they've paid" |
| Confirm or "Not received" | `<role>: confirm_received is refused`, `<role>: dispute_payment is refused`, "member: the recipient can confirm", "member: the recipient can say Not received" | 8.03 "only the person owed can dispute it" |
| Let someone off | `<role>: waive_obligation is refused`, "member: the recipient can let someone off" | RLS "the host can let it go" |
| Payment history | `<role>: sees the payment history`, `<role>: sees no payment history` | 8.03 "a stranger sees none of it" |
| Receipt photo and lines | `<role>: sees the sent bill's lines`, `<role>: can open the sent bill's photo`, `<role>: no receipt lines`, `<role>: no receipt`, `<role>: get_receipt gives nothing`, `<role>: receipt photo: no signed link` | 8.18 "strangers can't see the bill" |

## Rules outside the two tables

| Rule | Proved by |
|---|---|
| Joining an event's collection makes you a guest | C "…and now Sam can see the event", "…as going" |
| A removed guest is not added back | C "a removed guest let into the collection is not added back to the event" |
| A standalone collection gives no event access | C "Gary can't see the hidden event" |
| A confirmed payment can't be disputed or waived | RLS "the recipient cannot reopen a confirmed debt", "the recipient cannot waive a confirmed debt" |
| Reporting works without a saved PayID | `test_payment_without_payid.py` "a payment can be reported without a saved PayID" |
| No deleting an event with money on it, or if any payment on it was ever disputed | `event_delete_money.py` "an event with an outstanding debt can't be deleted", "a disputed payment keeps the event after the bill is cancelled"; AM "host: can't delete an event with money on it" |
| Payment history outlives a deleted account | `delete_account.py` "...and its history (reported, confirmed) outlives the deleted account" |
| Removing a guest keeps their debts and payment history | `event_delete_money.py` "a removed guest's confirmed payment and its history stay, for both of them", "...they can still pay it, and the host can still confirm" |
| Only the wya team reads reports; a hidden list is its owner's alone | RLS "the host can't read the reports table", "the hidden person doesn't", `delete_account.py` "...who leaves other people's hidden lists, with a report made" |
| Only your own folder in the public buckets (avatars, event images) | AM `<role>: can't upload into the host's …`, `can't overwrite`, `can't list` |
| Email addresses are never shown to others | none: no test |
| Nothing private in logs or analytics | `unit_edgeFunctions.mjs` "a failure is logged by its codes, never by its words", "a file that will not go is logged, the others still go"; `unit_crashReports.mjs` for crash reports; the rest checked by reading the code |

## Not covered here

These were fixed separately, so AM doesn't assert them; look for their tests in each fix's pull request: the album staying on screen after access is lost (fixed in #476), history dropped on leaving a collection (fixed in #470), draft receipt photos (fixed in #473), what a past requester sees of a collection (fixed in #474), event coordinates (fixed in #475) and who may post a split (fixed in #457).
