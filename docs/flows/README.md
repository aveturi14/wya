# User flows

Every path a person can take through wya, drawn as Mermaid flowcharts, one file per area. Use them to plan tests and to check what a change touches. Each branch comes from the code and the migrations, and every diagram names its source files in `%%` comments.

Not drawn: the wallet, pledges and no-show fines, the assistant, push and live location. `AGENTS.md` says not to build them.

## Areas

| File | What it covers | Paths (happy / edge) | With no test |
|---|---|---|---|
| [journeys.md](journeys.md) | **Start here.** Who uses wya and what they need, and end-to-end walkthroughs that stitch the area paths together (host, guest from a link, collections, bills, leaving), plus which combinations the app allows | 11 people, 9 journeys | 4 journeys have no test at all; none runs end to end |
| [roles.md](roles.md) | Every role, the lifecycles (RSVP, event, collection, share, bill, debt) as state diagrams, and who can do what, with where each rule is enforced | 29 rule groups | 8 |
| [auth.md](auth.md) | App start, root redirects and `returnTo`, links opened signed out, password sign-up, sign-in, forgot and reset, emailed code (`send-code`), code-only accounts, losing the session | 13 / 42 | 24 |
| [home.md](home.md) | Home (next up, Coming up, Needs you), All events, Activity, badges, the phone bar and desktop top bar, deep links and Back, unknown links | 12 / 19 | 8 |
| [invite.md](invite.md) | Opening an invite link, `accept_invite`, asking to join and the host's answer, sharing, Invite people (past people, circles, WhatsApp/SMS), link settings | 13 / 33 | 15 |
| [event.md](event.md) | The event page for every role and event state, tabs and layouts, RSVP, on the day, guest list, edit and delete (money block), Who came?, live updates | 11 / 29 | 11 |
| [create.md](create.md) | The form step by step, `create_event`, open events: finding a time and locking it, leaving mid-form, what to do next | 7 / 29 | 10 |
| [chat.md](chat.md) | The Chats tab, sending text and images, slash commands, poll and split cards, the desktop two-pane Chats | 18 / 35 | 10 |
| [bills.md](bills.md) | Starting a bill, reading the receipt (iPhone Vision or web `scan-receipt`), the draft, claiming, confirming, locking, reopening, cancelling, who sees bills | 12 / 47 | 26 |
| [dues.md](dues.md) | Your dues, the pay page and every way into it, PayID, confirming or disputing, letting someone off, payment history | 17 / 13 | 5 |
| [collections.md](collections.md) | Starting a collection (on an event or standalone), joining in the app or through `/c/<code>`, requests, a share's states, the organiser, deadlines, which combinations exist | 21 / 36 | 20 |
| [photos.md](photos.md) | The Photos tab, an event's album, uploading, viewing, saving, deleting, by role and event state | 10 / 23 | 13 |
| [account.md](account.md) | Profile, photo and email, PayID, appearance, signing out, exporting and deleting your data, email reminders, code-only accounts | 14 / 40 | 20 |
| [system.md](system.md) | What happens without a tap: every notification and who gets it, the email queue, scheduled jobs, rate limits, live updates, deleted events and accounts | 19 / 30 | 20 |

**Completeness check (2026-12-10).** Every screen, component, hook and `src/lib/` file is named in at least one file here, except pure helpers with no path of their own (`usePageTitle`, `readFile`, `gradient`). Every public database function is named, except the out-of-scope wallet and pledge functions, test-mode helpers (`test_topup`, `test_cashout`, `reset_test_wallet`, `clear_test_notifications`), `rls_auto_enable`, and three the app never calls (`get_access_gaps`, `set_agent_grant`, `cancel_action`). Re-run the check after a change:

```bash
for f in $(find src/app src/components src/hooks src/lib -name '*.ts' -o -name '*.tsx' | grep -v -E 'src/components/(pledges|ui)/|_layout|\.d\.ts'); do b=$(basename "$f" | sed -E 's/\.(native\.)?tsx?$//'); grep -rqF "$b" docs/flows/ || echo "$f"; done
grep -ho 'function public\.[a-z_]*' supabase/migrations/*.sql | sed 's/function public\.//' | sort -u | while read fn; do grep -rqw "$fn" docs/flows/ || echo "$fn"; done
```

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

**IDs.** Each path has a stable ID: an area prefix, then `H` for a happy path or `E` for an error or edge case, then a number (`AUTH-H1`, `COL-E12`). The prefixes are `AUTH`, `HOME`, `INV`, `EVT`, `CRT`, `CHAT`, `BILL`, `PAY` (dues), `COL`, `PHO`, `ACC`, `SYS`, `ROLE` and `JRN`. The ID appears in the node label and in the file's coverage table. Don't renumber: add new paths at the end, and mark removed ones "removed" instead of reusing the number.

**Coverage tables.** Each file ends with a table: ID, path, expected result, and the test that covers it today, or "none". Tests live in `supabase/tests/` (`rls_check.py`, `phase8/`, the account and money scripts), `supabase/tests/ios/` and the unit tests under `npm test`. `docs/TESTING.md` says which level a new test belongs at. When you add a test for a path, put its name in the table.

## Keeping them current

These were drawn with two skills (instructions only, no scripts). Install them before adding or changing a diagram:

```bash
npx skills add https://github.com/owl-listener/designer-skills --skill user-flow-diagram -g -y
```

```bash
npx skills add https://github.com/softaworks/agent-toolkit --skill mermaid-diagrams -g -y
```

When a PR changes a path, it updates that diagram and its coverage row too. When a test is added for a path, put its name in the row and lower the "With no test" count above. The rows marked "none" are the test plan for epic [#190](https://github.com/aveturi14/wya/issues/190).

## Checking the diagrams render

GitHub renders the Mermaid blocks itself. To check locally, render each block with mermaid-cli:

```bash
npx -y @mermaid-js/mermaid-cli -i docs/flows/auth.md -o /tmp/auth.md
```

Given a Markdown file, it renders every `mermaid` block to an SVG and fails on the first one that doesn't parse.

## Possible bugs found while drawing

Read from the code, not run. Reproduce each one before fixing it, then fix it in its own PR with a test. "Decide" rows wait for the owner's answer: don't change code before it.

**Fixed since the first pass:** CHAT-E1 (#222), ACC-E20 (#224), COL-E12 (#225), INV-E8 (#228), CRT-E18 (#230), EVT-E15 (#231), CRT-E13 (#232), PAY-E7 (#233), PAY-E2 (#234), CRT-E19 (#235), INV-E15 (#236), CRT-E5 and ACC-E3 (#237), AUTH-E27 (#294), AUTH-E28 (#290), AUTH-E29 and ACC-E30 (#285), ACC-E29 (#290), ACC-E23 (#294), CHAT-E14, CHAT-E17 and the split and plan card alerts (#294), BILL-E38 (#286), COL-E27 (#287), HOME-E4, CHAT-E23 and CRT-E29 (#288), CRT-E24 on create (#289), the decimal comma in bill and collection amounts (#302, issue #291), ACC-E39, the sign-out after Delete account (#311), and INV-E28, someone waiting to be let in (#399).

**Found in the full pass (2026-12-10).** The Money and Access rows are tracked in [#457](https://github.com/aveturi14/wya/issues/457), the broken screens in [#458](https://github.com/aveturi14/wya/issues/458) and open events in [#308](https://github.com/aveturi14/wya/issues/308); the rest have no issue. Each ID links to its row, which has the file and line.

| Kind | IDs | What the code does |
|---|---|---|
| Money | [ROLE-D6](roles.md#4-disagreements) | Leaving, cancelling or expiring a collection deletes unpaid and disputed shares, and their payment history goes with them |
| Money | [ROLE-D3](roles.md#4-disagreements) | Through the API, a Maybe, unanswered or declined guest can post a split and create debts |
| Money | [COL-E33](collections.md#coverage) | Through the API, the organiser can dispute a share flagged for refund on a closed collection, making it owed again |
| Money | [BILL-E36](bills.md#coverage), [BILL-E37](bills.md#coverage), [BILL-E41](bills.md#coverage) | A removed claimer blocks a lock for good; editing a line resets its quantity and surcharge link; a cancelled bill says nobody owes when paid shares remain |
| Access | [ROLE-D16](roles.md#4-disagreements), [COL-E28](collections.md#coverage) | Only collections made before 20261223000000: the host can't see or join one a guest started; "Collect money" then fails |
| Access | [ROLE-D17](roles.md#4-disagreements) | A declined or withdrawn collection requester can still see every member and their payment state |
| Access | [ROLE-D5](roles.md#4-disagreements), [BILL-E42](bills.md#coverage) | Receipt photos are readable by everyone on the bill before it's sent |
| Access | [PHO-E17](photos.md#coverage) | Someone who loses access keeps seeing the album already on screen; links last an hour |
| Access | [ROLE-D10](roles.md#4-disagreements) | A declined guest can read `events.latitude` / `longitude` (unused today) |
| Broken screen | [HOME-E10](home.md#coverage) | Someone who asked to join doesn't see the event on Home; its "Asked to join" label never shows |
| Broken screen | [COL-E31](collections.md#coverage), [COL-E29](collections.md#coverage), [COL-E30](collections.md#coverage) | Wrong collection link states: "You're in" with no share, "It's full" after the deadline, "I'm in" on a full collection while signed out |
| Open events | [HOME-E8](home.md#coverage), [SYS-E9](system.md#coverage), account B9 in [account.md](account.md#coverage) | Home's past list, reminders, and the account-deletion check use the earliest candidate time (or a hidden default) instead of a locked time. CRT-E24 (link expiry) is fixed for new events in #289 |
| Errors look like empty | [HOME-E13](home.md#coverage), [PHO-E10](photos.md#coverage), [PAY-E8](dues.md#coverage), [EVT-E18](event.md#coverage) | Fixed: a failed load shows "Couldn't load…" with Try again on Home, Chats and Find a time (#288), and on Photos, Your dues and the event page (#306) |
| Raw or wrong errors | [account.md](account.md#coverage) (ACC-E24, PayID), [EVT-E33](event.md#coverage), [PHO-E9](photos.md#coverage) | Fixed: sign-in, forgot, register, reset, invite, profile save, the poll, plan and split cards, the offline code check and unreachable Edge Functions (#285, #290, #294), and PayID save and remove, Who came? and photo save and delete (#307) |
| Missing notice | [SYS-E5](system.md#coverage), [SYS-E2](system.md#coverage), [SYS-E14](system.md#coverage), [PAY-H11](dues.md#coverage) | Declined requesters and removed guests aren't told; the host isn't told about direct invites; a confirmed split payment tells nobody |
| Missing feature | [INV-E29](invite.md#coverage), [EVT-E27](event.md#coverage) | No way to withdraw a join request; "change this later under You" but no screen unmutes a host |
| Decide | [ROLE-D2](roles.md#4-disagreements), [COL-H17](collections.md#coverage) | Joining a collection makes a declined, Maybe or requested person Going, skipping the host's approval |
| Decide | [SYS-E15](system.md#coverage) | Declined guests are asked to claim bills |
| Decide | [EVT-E24](event.md#coverage), [EVT-E23](event.md#coverage) | Answers can change after the event; deleting a past event counts as "called off late" |
| Out of date | [roles.md](roles.md#4-disagreements) D4, D7–D9, D11–D15 | `docs/ACCESS_MATRIX.md` disagrees with the code in nine places; CLAUDE.md's album sizes are 2560 / 720, not 1600 / 400 |

## Undecided

Paths drawn yellow and dashed wait on these issues:

- [#139](https://github.com/aveturi14/wya/issues/139): how the web reads receipts once the OpenAI scan goes, including its 502 today (BILL)
- [#98](https://github.com/aveturi14/wya/issues/98): refund deadlines and cancellation terms for collections (COL-E18)
- [#100](https://github.com/aveturi14/wya/issues/100), [#154](https://github.com/aveturi14/wya/issues/154): sending the queued emails; nothing sends yet (ACC-E18, ACC-E19)
