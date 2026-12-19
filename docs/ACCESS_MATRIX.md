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
| Event details | No | No | Yes | Yes | No | No | Yes |
| Address | No | No | Yes | No | No | No | Yes |
| Who's going (names, photos) | No | No | Yes | Yes | No | No | Yes |
| RSVP notes, attendance, reliability | No | No | Own only | Own only | No | No | Yes |
| Phone numbers from profiles | No | No | No | No | No | No | No |
| Chat: read and write | No | No | Going or maybe | No | No | No | Yes |
| Photos | No | No | Yes | No | No | No | Yes |
| Mark candidate times on an open event (#235) | No | No | Yes | Yes | No | No | Yes |
| Invite link | No | No | If the host allows | No | No | No | Yes |
| Edit or delete the event, remove people | No | No | No | No | No | No | Yes |

The host sets the public note in Create or Edit. The preview returns it to anyone who has a working invite code. The address, event description, guest notes and guest names have their own access rules.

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
| Receipt photo and lines | If on the bill | Yes | Going, once the bill is shared | Going, once shared | No |

Recipient confirmation is final: a confirmed payment cannot be disputed or waived (#233).

Reporting remains available when the recipient has no saved PayID (#234): payment may happen another way, and only the recipient confirms receipt. A report alone never proves payment.

Nobody can delete an event that has open, reported or paid debts, and the history of a payment stays after either person deletes their account.

## Never exposed

- Another person's email address.
- PayIDs, addresses, receipt contents or payment references in logs or analytics.
