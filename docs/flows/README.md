# User flows

Every path a person can take through wya, drawn as Mermaid flowcharts, one file per area. Use them to plan tests and to check what a change touches. Each branch comes from the code and the migrations, and every diagram names its source files in `%%` comments.

Not drawn: the wallet, pledges and no-show fines, the assistant, push and live location. `AGENTS.md` says not to build them.

## Areas

| File | What it covers | Paths (happy / edge) | With no test |
|---|---|---|---|
| [auth.md](auth.md) | Root layout redirects and `returnTo`, password sign-up, sign-in, forgot and reset, emailed code (`send-code`) | 5 / 23 | 24 |
| [invite.md](invite.md) | Opening an invite link, `accept_invite`, asking to join and the host's answer, sharing invites | 4 / 15 | 9 |
| [event.md](event.md) | Who sees what on the event page, RSVP, check-in and directions, host tools, edit and delete (money block) | 6 / 17 | 7 |
| [create.md](create.md) | Phone gate, the form, `create_event`, open events: finding a time and locking it | 4 / 19 | 13 |
| [chat.md](chat.md) | Sending text and images, slash commands, poll, split and plan cards | 7 / 21 | 5 |
| [bills.md](bills.md) | Starting a bill, reading the receipt (iPhone Vision or web `scan-receipt`), claiming, confirming, locking, reopening | 5 / 28 | 12 |
| [dues.md](dues.md) | Your dues, the pay page, PayID, confirming or disputing, payment history | 6 / 7 | 4 |
| [collections.md](collections.md) | Starting a collection, joining in the app or through `/c/<code>`, a share's states, the organiser, deadlines | 10 / 25 | 8 |
| [photos.md](photos.md) | The Photos tab, an event's album, uploading, viewing, saving, deleting | 3 / 9 | 5 |
| [account.md](account.md) | Profile, photo and email, PayID, signing out, exporting and deleting your data, email reminders | 5 / 20 | 13 |

## How to read these

**Shapes**

| Shape | Meaning |
|---|---|
| `([Stadium])` | Where a flow starts: a link, a tab, a button somewhere else |
| `[Box]` | A screen or something the person sees |
| `{Diamond}` | A decision; its label is the criterion, its arrows are the answers |
| `[[Double box]]` blue | Something the system does: an RPC, a trigger, an Edge Function, a scheduled job |
| `((Circle))` | Where the flow ends |
| Red | An error or edge case |
| Yellow, dashed | Behaviour that depends on an open `discuss` issue: undecided, don't test as settled |

Every arrow is labelled with what triggers it. **Web** and **iPhone** labels mark where the two differ, and each file ends with a "Platform differences" section.

**IDs.** Each path has a stable ID: an area prefix, then `H` for a happy path or `E` for an error or edge case, then a number (`AUTH-H1`, `COL-E12`). The prefixes are `AUTH`, `INV`, `EVT`, `CRT`, `CHAT`, `BILL`, `PAY` (dues), `COL`, `PHO` and `ACC`. The ID appears in the node label and in the file's coverage table. Don't renumber: add new paths at the end, and mark removed ones "removed" instead of reusing the number.

**Coverage tables.** Each file ends with a table: ID, path, expected result, and the test that covers it today, or "none". Tests live in `supabase/tests/` (`rls_check.py`, `phase8/`, the account and money scripts), `supabase/tests/ios/` and the unit tests under `npm test`. `docs/TESTING.md` says which level a new test belongs at. When you add a test for a path, put its name in the table.

## Keeping them current

These were drawn with the `user-flow-diagram` and `mermaid-diagrams` skills; `AGENTS.md` has the install commands. When a PR changes a path, it updates that diagram and its coverage row too. When a test is added for a path, put its name in the row and lower the "With no test" count above. The rows marked "none" are the test plan for epic [#190](https://github.com/aveturi14/wya/issues/190).

## Checking the diagrams render

GitHub renders the Mermaid blocks itself. To check locally, render each block with mermaid-cli:

```bash
npx -y @mermaid-js/mermaid-cli -i docs/flows/auth.md -o /tmp/auth.md
```

Given a Markdown file, it renders every `mermaid` block to an SVG and fails on the first one that doesn't parse.

## Possible bugs found while drawing

Read from the code, not run. Each has its own issue: reproduce it before fixing, then fix it in its own PR with a test. The "Decide" ones wait for the owner's answer; don't change code before it.

| ID | What the code does | Issue | Kind |
|---|---|---|---|
| [CRT-E18](create.md#coverage) | `lock_event` accepts a time slot that's already in the past | [#230](https://github.com/aveturi14/wya/issues/230) | Fix |
| [EVT-E15](event.md#coverage) | Event photos are deleted before the database decides whether the event can be deleted | [#231](https://github.com/aveturi14/wya/issues/231) | Fix |
| [CRT-E13](create.md#coverage) | Photos uploaded for an event that then fails to create stay in storage | [#232](https://github.com/aveturi14/wya/issues/232) | Fix (low) |
| [PAY-E7](dues.md#coverage) | The database lets a confirmed payment be disputed; no screen offers it | [#233](https://github.com/aveturi14/wya/issues/233) | Decide |
| [PAY-E2](dues.md#coverage) | "I've paid" still works when the person being paid has no PayID | [#234](https://github.com/aveturi14/wya/issues/234) | Decide |
| [CRT-E19](create.md#coverage) | A guest who declined can still mark times, because `is_event_guest` counts `no` | [#235](https://github.com/aveturi14/wya/issues/235) | Decide |
| [INV-E15](invite.md#coverage) | The screen's rule for who can share an invite is stricter than the database's `can_invite` | [#236](https://github.com/aveturi14/wya/issues/236) | Decide |
| [CRT-E5](create.md#coverage), [ACC-E3](account.md#coverage) | The phone number requirement is only checked in the app, not in the database | [#237](https://github.com/aveturi14/wya/issues/237) | Decide |

**Fixed since:** CHAT-E1 (#222), ACC-E20 (#224), COL-E12 (#225) and INV-E8 (#228). Their rows in the area files say what happens now and which test covers it.

## Undecided

Paths drawn yellow and dashed wait on these issues:

- [#139](https://github.com/aveturi14/wya/issues/139): how the web reads receipts once the OpenAI scan goes (BILL)
- [#93](https://github.com/aveturi14/wya/issues/93): the scan's 502, and reopening a bill after someone has paid (BILL-E28)
- [#98](https://github.com/aveturi14/wya/issues/98): refund deadlines and cancellation terms for collections (COL-E18)
- [#100](https://github.com/aveturi14/wya/issues/100), [#154](https://github.com/aveturi14/wya/issues/154): sending the queued emails; nothing sends yet (ACC-E18, ACC-E19)
