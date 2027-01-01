# Access matrix (#102 part A)

_2026-12-07. These are the **intended** rules for the free beta, agreed so far. This is not a
statement of what is enforced; part B verifies that. A "verified guest" gets the same rules as an account holder,
whatever the sign-in method._

## Roles

| Role | Meaning |
|---|---|
| Anonymous | Not signed in, has an invite or collection link |
| Pending | Asked to join, waiting for the host or organiser |
| Member | Invited, going or maybe |
| Declined | Said "Can't go" |
| Withdrawn | Took back a request, or left |
| Removed | Removed by the host |
| Host | Created the event, or organises the collection |
| Recipient | Owed money on a particular debt (may not be the host) |

## Events

| What | Anonymous | Pending | Member | Declined | Withdrawn | Removed | Host |
|---|---|---|---|---|---|---|---|
| Invite preview (title, date, counts, optional public note on open links) | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Live deposit on the invite preview (amount and due date only, #432) | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Event photo on a money link's preview (#432; link on, not standalone) | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Say Can't go with an optional name and note, without an account (J3, #317; open or full link) | Yes | n/a | n/a | n/a | Yes | Signed out only | n/a |
| Event details | No | No | Yes | Yes | No | No | Yes |
| Address | No | No | Yes | No | No | No | Yes |
| Contact numbers the host types on the event (#497, same rule as the address) | No | No | Yes | No | No | No | Yes |
| Who's going (names, photos) | No | No | Yes | Yes | No | No | Yes |
| RSVP notes, attendance, reliability | No | No | Own only | Own only | No | No | Yes |
| Phone numbers from profiles | No | No | No | No | No | No | No |
| Chat: read and write | No | No | Going or maybe | No | No | No | Yes |
| Post a split in the chat (#457) | No | No | Going only | No | No | No | Yes |
| Photos: see | No | No | Yes | No | No | No | Yes |
| Photos: add (until 30 days after the event) | No | No | Going only | No | No | No | Yes |
| Remove someone from chat or photos, and let them back (#562) | No | No | No | No | No | No | Yes |
| Mark candidate times on an open event (#235) | No | No | Yes | Yes | No | No | Yes |
| Invite link | No | No | If the host allows | No | No | No | Yes |
| Edit or delete the event, remove people | No | No | No | No | No | No | Yes |
| Report a message or photo (#561; only what they can see, not their own) | No | No | Going or maybe (photos: Yes) | No | No | No | Yes |
| Report a person on the event (#561) | No | No | Yes | Yes | No | No | Yes |

Reports are read by the wya team only, never by the host or the person reported (#561). Anyone can hide someone they share an event with; the list is theirs alone, and the hidden person can't tell.

The host sets the public note in Create or Edit. The preview returns it to anyone who has a working invite code. The address, event description, guest notes and guest names have their own access rules.

Signed-out visitors with a link see two more things (agreed 2026-12-27, #432):

- `get_invite_preview_v3` adds the deposit's amount per person and due date. Only when all are true: the invite link is `open`; the collection is for this event, not standalone, `open`, its deadline is ahead and it isn't full; and its organiser is the event's host. Never its title, note, id, link code, who joined, how many paid, or a PayID.
- `get_collection_preview` adds `event_image`, the event's cover photo, and nothing else about the event. It is null for a standalone collection and absent when the link is off.

Can't go without an account is the one thing a signed-out visitor can write (redesign decision 1). `decline_invite` takes a working invite code, records the optional name and note for the host, and returns nothing, so it reveals no more than the preview. It is limited to 10 per link per 10 minutes and to the link's places (its max uses, 1 for a one-person link, else 50). Only the host reads these rows (in `get_guest_list`, marked `no_account`) and can clear them. Someone signed in who is already on the event (host, member, declined, asking or removed) is refused (`already_member`) and answers on the event page. A removed person with no session can't be told apart from anyone else, so the database can't stop them saying no this way; they gain nothing by it.

Known limits, accepted for the beta:

- Anyone holding the link can use up its 10-per-10-minutes allowance or its cap, which blocks real declines until the window passes or the host clears rows.
- Clearing rows frees the cap again (the cap counts rows that exist).
- The host isn't notified; the decline only shows in the guest list.
- Someone who says no without an account and later says I'm in leaves their old decline row beside their real answer (INV-E33).

Also true, and kept as they are (agreed 2026-12-29):

- **Removed from chat or photos** by the host (#562): that person can't read or write that event's chat (messages, polls, the plan's changes), or see, add or delete its photos, whatever their column says. They keep everything else, money included. A bill they post makes no card in the chat. What they already posted stays. It lasts until the host lets them back, even if they leave the guest list and return.
- **Invited but not answered** counts as Member: they see the event, address, guest list and photos, and can use the bills. They can't chat or add photos.
- **Withdrawn** only happens to collection requests. Nobody can take back a request to join an event, or leave one; they say Can't go.
- The event's plan can be read by every guest, declined included, though it only shows in the chat.
- Chat pictures open for anyone with the picture's direct link, until #504.
- Someone who declined or hasn't answered becomes Going if they join the event's collection.

**Fair-use limits (#538),** enforced by the database for everyone who may do the thing at all:

| What | Limit per person |
|---|---|
| Profile pictures stored | 20 |
| Cover photos, venue photos, chat pictures, receipt photos stored | 300 each |
| Album files | 30 photos per event (the album holds 300), counted on files too |
| Chat messages | 30 a minute per event, 4,000 characters each |

Replacing or deleting your own file works at the limit. Cards and wya's replies aren't counted as messages.

Marking a candidate time never changes the RSVP. A declined guest still cannot see the address or photos, or share invites.

## Collections

Being let into a collection that belongs to an event makes the person a guest of that event (RSVP yes), so they see its details, address, chat and photos like any Member. A removed guest is not added back. A standalone collection has a hidden event and gives no event access. (Decided 2026-12-10, #212; replaces the older rule that the link never opens the event.)

## Money

Debt records outlive membership: leaving or being removed never hides what someone owes or is owed.

| What | Debtor | Recipient | Other members | Host who isn't the recipient | Anyone else |
|---|---|---|---|---|---|
| See the debt | Yes | Yes | Only their share's status on a bill they're on | Same as members | No |
| Recipient's PayID | Only while they owe | Own | No | No | No |
| Report "I've paid" | Yes | No | No | No | No |
| Confirm or "Not received" | No | Yes, while awaiting confirmation | No | No | No |
| Let someone off | No | Yes | No | No | No |
| Payment history (reported, confirmed, disputed, with who and when) | Yes | Yes | No | No | No |
| Receipt photo and lines | If on the bill | Yes | Everyone on the event's guest list, once it is shared, except people who declined (#518) | Once shared | No |

Recipient confirmation is final: a confirmed payment cannot be disputed or waived (#233).

Reporting remains available when the recipient has no saved PayID (#234): payment may happen another way, and only the recipient confirms receipt. A report alone never proves payment.

Nobody can delete an event that has open, reported or paid debts, or if any payment on it was ever disputed, even once everything is cancelled (except a `@wya.test` host while wallet test mode is on, which is staging only), and the history of a payment stays after either person deletes their account.

## Never exposed

- Another person's email address.
- PayIDs, addresses, receipt contents or payment references in logs or analytics.
