<div align="center">

# wya

**Plans that actually happen.**

Organise gatherings, coordinate commitments and settle shared costs with less chasing.

[![CI](https://github.com/aveturi14/wya/actions/workflows/ci.yml/badge.svg)](https://github.com/aveturi14/wya/actions/workflows/ci.yml)
![Status: pre-launch](https://img.shields.io/badge/status-pre--launch-orange)
![Expo SDK 57](https://img.shields.io/badge/Expo-SDK%2057-000020?logo=expo)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white)
![Platforms](https://img.shields.io/badge/platforms-web%20%7C%20iOS%20%7C%20Android-lightgrey)

[Live app](https://wya.expo.app) · [Roadmap](#roadmap) · [Contributing](#contributing)

<img src="docs/images/web-event.png" alt="An event page on desktop: the poster cover, guest counts, and the Details, Chat, Bills and Photos tabs" width="820">

</div>

---

## Contents

- [Why wya exists](#why-wya-exists)
- [What you can do with it](#what-you-can-do-with-it)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Running the tests](#running-the-tests)
- [Project layout](#project-layout)
- [The database](#the-database)
- [Security model](#security-model)
- [Documentation](#documentation)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Security reports](#security-reports)
- [License](#license)

---

## Why wya exists

Organising a gathering should not mean repeatedly chasing RSVPs, repeating details, coordinating contributions across chats and remembering who still owes money. wya brings that work into one event, from the first invitation through the final repayment.

The first audience is people organising informal gatherings for existing friends. The first release will be **a free iOS app on the App Store**, with verified guests, OCR receipt splitting and external PayID transfers. Guests will not need to set a password. Guests can also take part from a phone's browser without installing. Android comes later, depending on how the iOS release is used (#141).

**Pre-launch:** the repository still contains the earlier pledge/test-wallet implementation and, on web and Android, OpenAI receipt scanning (iPhone reads receipts on the phone). The agreed beta described here is not all implemented or deployed. Staging uses `wya-dev`; production (`wya-production`, `wya.expo.app`) has been live since `v1.0.0`, and release checks remain required.

The active delivery specification is [Phase 8](docs/PHASE8.md). The work is tracked in the [free beta epic (#105)](https://github.com/aveturi14/wya/issues/105); GitHub is the live copy.

The in-app wallet was built for a hackathon demo. It is not part of the beta and may return later as a separate, licensed-partner project.

## What you can do with it

### Existing foundation and beta changes

| Area | Current implementation | Agreed beta target |
|---|---|---|
| Events | Create/edit, fixed dates or date voting, private invitations, RSVP, approval and capacity controls | Keep, and verify the whole journey on iPhone |
| Coordination | Event details, polls/chat, plans and shared photos | Keep working features; prioritise potluck/action-list improvements from feedback |
| Guest access | Public previews; guests sign in with an emailed code (no password) on the invite and collection pages; the same account is reused. Two-device run still open (#99) | Verified on real phones, with recovery and expired or forwarded links |
| Upfront contributions | PayID transfer claims with organiser confirmation | Keep; only recipient-confirmed funds count towards a booking commitment |
| Bill splitting | Equal/itemised splits; paid by PayID, confirmed by the recipient | External PayID instructions, payment reports and recipient confirmation, including standalone bills |
| Receipt extraction | iPhone: read on the phone. Web and Android: OpenAI-backed. Manual entry everywhere | OCR, editable draft, mandatory payer review and manual fallback |
| Reminders | Activity feed and scheduled in-app nudges. An email queue holds the rules, caps and opt-out; **nothing is sent yet** (#100) | Email delivery for deadlines, event changes and unpaid shares, with retry/preferences |
| Wallet and pledges | Simulated balance/card flows and no-show obligations | Disable production wallet settlement and arbitrary no-show fines |

### The first-beta experience

1. An organiser creates an event and shares an invitation through their usual chat.
2. Guests verify their email and respond, in the app or (while it stays supported) their mobile browser. No response stays distinct from an explicit decline, but is excluded from confirmed headcount after the deadline.
3. Where a booking costs money, guests see the amount and cancellation terms before committing. The recipient confirms external PayID receipts before the organiser treats places as funded.
4. After a meal, the payer uploads a receipt. OCR extracts text; deterministic parsing and total checks produce an editable draft. The payer reviews it before guests claim items and confirm shares. Manual entry is always available.
5. Each debtor pays outside wya and reports the transfer. The share stays **awaiting confirmation** until its recipient confirms receipt. Payment reminders pause while pending, resume after rejection and stop after confirmation.

Account holders and verified guests use the same financial records. Upgrading an identity must not duplicate RSVPs, item claims or obligations. Guest permissions remain event-scoped; organising and the cross-event dashboard require an account.

**Payments are external.** wya will not hold funds, charge cards, verify bank transfers automatically or execute refunds. Cancellation concerns actual previously agreed costs, with explicit refund records; it does not generate arbitrary fines. Date changes require reconfirmation.

iPhone uses Apple Vision on the phone; web is **not decided** ([#139](https://github.com/aveturi14/wya/issues/139)), and Android waits until Android is picked up. Compare accuracy, mobile performance, privacy, licensing and operating cost before implementation. Free for users does not mean email, storage or OCR costs nothing.

## Screenshots

These screenshots are from before the redesign: the tabs and layouts have changed since (the current event page: `docs/redesign/previews/394-phone.jpg` and `394-desktop.jpg`). Wallet imagery is historical and is not part of the agreed beta.

### On the phone

<table>
  <tr>
    <td align="center"><img src="docs/images/phone-welcome.png" alt="The welcome screen with stacked event posters" width="200"><br><sub>Welcome</sub></td>
    <td align="center"><img src="docs/images/phone-create.png" alt="The create event screen with a live poster preview and theme picker" width="200"><br><sub>Create an event</sub></td>
    <td align="center"><img src="docs/images/phone-event.png" alt="An event page with guest counts and the Details, Chat, Bills and Photos tabs" width="200"><br><sub>The event page</sub></td>
  </tr>
</table>

### On the web

<table>
  <tr>
    <td align="center"><img src="docs/images/web-create.png" alt="The create event page on desktop, with a live poster preview" width="400"><br><sub>Create an event</sub></td>
  </tr>
</table>

The phone screenshots come straight from the iOS simulator (iPhone 18 Pro, iOS 27). The web screenshots come from the web app in a 1440px browser window. All of them show dark mode and use fictional seed data from `supabase/seed.sql`.

## How it works

### Target beta architecture

This diagram describes the agreed target, not the current deployment. The existing Expo Router / React Native / TypeScript client talks to Supabase Auth, Postgres, Storage and Realtime. Backend permissions and monetary calculations remain authoritative.

```mermaid
flowchart TD
    Browser["iOS app or mobile browser: organiser and guests"] --> Identity["Verified identity and event permissions"]
    Identity --> Core["Supabase: events, participants and obligations"]
    Browser --> OCR["Receipt reading: on the iPhone; web undecided"]
    OCR --> Review["Payer reviews items and totals"]
    Review --> Core
    Core --> Email["Email reminders and delivery tracking"]
    Email --> Browser
    Browser --> Bank["External bank transfer using PayID"]
    Bank -. "Recipient checks receipt manually" .-> Confirm["Recipient confirms or rejects payment claim"]
    Confirm --> Core
```

The choice for web is tracked in [#139](https://github.com/aveturi14/wya/issues/139). Receipt data must not silently fall back to ChatGPT/OpenAI. The email service is also new work. PayID transfers occur in the user's bank app, outside this architecture.

### Payment lifecycle

```mermaid
stateDiagram-v2
    [*] --> Outstanding
    Outstanding --> AwaitingConfirmation: Debtor reports transfer
    AwaitingConfirmation --> Confirmed: Recipient confirms receipt
    AwaitingConfirmation --> Outstanding: Recipient rejects claim
    Confirmed --> RefundDue: Approved refund is recorded
    RefundDue --> Refunded: Recipient records external refund
```

The recipient is the person owed money, who may differ from the event host. Reporting payment never counts as confirmed funding. Reminders to the debtor pause while awaiting confirmation; the recipient receives a task to check their bank.

Cancellation, correction and deletion must retain consistent shared financial history. Reporting and confirming a payment are built, and every report, confirmation and dispute is kept in a history table that outlives a deleted account. An event with money on it can't be deleted. The refund steps for cancellations are not built (#98).

### Current implementation references

- Public invitation previews and authenticated participation: `app/invite/[code].tsx`, `app/c/[code].tsx`.
- PayID collections: `lib/collections.ts`, `components/collect/PayIdCard.tsx`.
- Receipt drafts, claims and amounts: `lib/receipts.ts`, `components/receipts/`.
- Receipt reading on iPhone: `modules/receipt-ocr/` and `lib/receiptRows.ts`.
- OpenAI extraction for web and Android: `supabase/functions/scan-receipt/` and `_shared/llm.ts`, until #139 is decided.
- Wallet: removed from the app; its database functions refuse to move money unless test mode is on.
- Rules and data permissions: `supabase/migrations/`; use new migrations, never rewrite applied history.

## Tech stack

| Layer | Choice |
|---|---|
| App | [Expo](https://expo.dev) SDK 57, React Native 0.86, React 19, TypeScript, [Expo Router](https://docs.expo.dev/router/introduction/) |
| Backend | [Supabase](https://supabase.com): Postgres with row-level security, Auth, Storage, Realtime, `pg_cron` |
| Server code | Postgres functions and triggers, plus three Deno Edge Functions (`delete-account`, `scan-receipt`, `send-code`) |
| Receipt extraction | iPhone: Apple Vision on the phone. Web and Android: OpenAI Edge Function until #139 is decided. The payer always reviews |
| Web hosting | EAS Hosting at [wya.expo.app](https://wya.expo.app) (single-page web export) |
| Marketing site | Next.js on Vercel, in [`website/`](website/) |
| Tests | Unit (`npm test`), component tests with a coverage floor (Jest), web end-to-end (Playwright), database tests and a contract check on a throwaway local Supabase, all in CI. The client is typed from the migrations. How to test: [docs/TESTING.md](docs/TESTING.md); plan: [#190](https://github.com/aveturi14/wya/issues/190) |

The shared client targets web, iOS and Android. The first beta release gate is the iOS app on a real iPhone, plus the browser invite journey while it is supported. Earlier native checks do not replace current acceptance.

## Getting started

### Prerequisites

- Node.js 22.18 or newer. Expo SDK 57 accepts 20.19.4, but `npm test` runs TypeScript directly and needs 22.18.
- npm
- Python 3, to run the database tests
- For phones, Xcode 26.4 or newer (iOS) or Android Studio with SDK 36 (Android)
- Optional: `psql` or Docker, to apply database migrations

### Set up

```bash
git clone https://github.com/aveturi14/wya.git
cd wya
cp .env.example .env
```

Open `.env` and fill in the publishable Supabase key. Ask a maintainer for it. Only publishable values go in this file, because Expo bundles everything that starts with `EXPO_PUBLIC_` into the app.

```bash
# Start everything: installs packages, applies new migrations, sets up receipt
# scanning if a key is present, then starts the web app on http://localhost:8081
npm run dev
```

Prefer to skip the extras? `npm run web` starts only the Expo web server.

> There is one shared development database, `wya-dev`, and `npm run dev` applies any new migration files to it. Check with the team before you run it from a branch that adds migrations.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Packages, migrations, receipt-scan function, then the web app |
| `npm run web` | Expo web dev server only |
| `npm run ios` / `npm run android` | Build and run on a simulator or device |
| `npm run typecheck` | TypeScript check. Keep it at zero errors |
| `npm run lint` / `npm test` | Lint, and the tests for parsers and money helpers |
| `npm run db:status` | Show which migrations `wya-dev` has and which are missing |
| `npm run db:migrate` | Apply the missing migrations |
| `npm run deploy:web -- staging` | Deploy the web app with that environment's values (CI does this; use `production` for the live site) |

### Seed accounts

The development database has fictional accounts for testing. Ask a maintainer for the shared password.

| Account | Role in the tests |
|---|---|
| `host@wya.test` | Hannah, hosts "Seed Dinner Party" (invite code `seedinvite`) |
| `guest@wya.test` | Gary, going to the seed party |
| `stranger@wya.test` | Sam, not invited to anything |
| `joiner@wya.test` | Jo, accepts invites during tests |

Never run `supabase/seed.sql` against a real production project.

### Environments, deploys and rollback

| | Staging | Production |
|---|---|---|
| Supabase project | `wya-dev` | `wya-production` |
| Web | `https://wya--staging.expo.app` (the `staging` alias) | `https://wya.expo.app` |
| iOS app | "wya Staging" (`.staging` bundle ID) | "wya" |
| EAS environment | `preview` | `production` |
| Deploys when | a PR merges to `main` | someone pushes a tag like `v1.0.0` |
| New migrations | applied by hand after the merge, until `STAGING_DB_URL` is set (#167) | applied by the tag's deploy |

CI (`.github/workflows/deploy.yml`) does the deploys, so nothing ships from a laptop. The Supabase URL, publishable key and web URL for each environment live in EAS (Expo → project → Environment variables), not in `.env`. `EXPO_TOKEN` is set as a GitHub secret. A repo admin can also add `STAGING_DB_URL` and `PRODUCTION_DB_URL` so deploys apply new migrations first. A step with no secret is skipped with a warning. For `STAGING_DB_URL`, run `npm run db:migrate` by hand once first: staging has no migration record yet, and the script asks before recording the baseline.

To release: `git tag v1.0.0 && git push origin v1.0.0`. The iOS build to TestFlight is manual (Actions → Deploy → Run workflow → tick iOS) until the Apple Developer account and an App Store Connect API key exist; then add a `submit` profile with the app's `ascAppId` to `eas.json`.

**Rollback**
- **Web:** every deploy is kept. Point the live address back at an earlier one with `npx eas-cli deploy:alias --prod --id=<deployment id>` (ids are on the project's Hosting page at expo.dev). This follows the Expo docs and hasn't been tried here yet.
- **iOS:** a released App Store version can't be pulled back. Stop the bad build reaching testers in App Store Connect, and ship a fixed build.
- **Database:** never edit an applied migration. To reverse a change, add a new migration that undoes it. Check whether your Supabase plan includes backups before relying on a restore.

### Native builds

`npx expo prebuild` generates the `ios/` and `android/` folders from `app.json`, and git ignores them.

```bash
npx expo prebuild --clean -p ios
LANG=en_US.UTF-8 npx expo run:ios      # CocoaPods needs a UTF-8 locale
npx expo run:android
```

Install Watchman (`brew install watchman`). Without it, Metro can stop noticing file changes.

## Running the tests

```bash
npm run typecheck                          # TypeScript
npm run lint
npm test                                   # parsers, receipt rows, money helpers

python3 -I supabase/tests/rls_check.py     # access-control tests; use the current run count
python3 -I supabase/tests/phase8/run.py    # Phase 8 feature checks
python3 -I supabase/tests/phase8/run.py --only 8.3   # one item
python3 -I supabase/tests/stress_pledges.py          # 30 guests acting at once
bash scripts/test-db.sh                    # throwaway local stack: rls_check, phase8, code_only_account, email_queue, event_delete_money
```

Things to know about the database tests:

- By hand they run against the shared `wya-dev` project, signing in as the seed accounts. They accept only `wya-dev` or a local stack.
- To run `rls_check.py` and the Phase 8 checks on a throwaway local Supabase instead, start Docker, install `psql` and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), then run `bash scripts/test-db.sh`. It wipes the local database each time.
- Run them one at a time. They share Hannah's account and would interfere with each other.
- They restore or delete anything they change.
- Run `rls_check.py` after every database change.

Every pull request runs the checks in `.github/workflows/ci.yml` in GitHub Actions. CI also runs `scripts/test-db.sh` (the `Database tests` job). It becomes a required check after 10 green runs ([#165](https://github.com/aveturi14/wya/issues/165)). The three newest scripts (`code_only_account.py`, `email_queue.py`, `event_delete_money.py`) only run on the local stack.

## Project layout

```text
app/                    Screens, using Expo Router file-based routes
  (auth)/               Welcome, sign in, register, forgot password
  (tabs)/               Events, Chats, Create, Money, You (and Photos)
  event/[id].tsx        The event page: RSVP, details, guests, then chat, money and photos
  invite/[code].tsx     Public invite preview, then sign up and join
  pay/[id].tsx          Pay a debt
  receipt/[id].tsx      Itemised bill: scan, tick, confirm
  collect/, c/          A collection, and its shareable link
  dues.tsx, activity.tsx  Who owes what, and notifications
components/             UI kit (ui/), plus album, chat, collect, dues, event, nav, pledges, receipts
modules/receipt-ocr/    Receipt reading on iPhone
hooks/                  useAuth, useTheme, useLayout, useAlbum, useObligations, ...
lib/                    Supabase client, types, payments, slash commands, upload helpers
constants/              Theme palettes and event themes
supabase/
  migrations/           The schema. This is the source of truth for the backend
  functions/            delete-account, scan-receipt, send-code and shared helpers
  tests/                Python access-control and feature tests; Node unit tests
  seed.sql              Development seed data (never for production)
scripts/                dev.sh, db-migrate.sh, link-preview and brand-image tools
website/                Separate Next.js marketing site
docs/                   Index, delivery spec, access matrix; archive/ for parked notes
```

## The database

The backend is the SQL in [`supabase/migrations/`](supabase/migrations/). There is no application server. Postgres functions, triggers, row-level security, Storage policies and scheduled jobs are the backend.

Apply migrations in filename order. Each one is safe to run twice. When this README and the migrations disagree, the migrations win. The wallet tables are development only and are not part of the beta.

```mermaid
erDiagram
    profiles ||--o{ events : hosts
    events ||--o{ rsvps : "has guests"
    profiles ||--o{ rsvps : "answers"
    events ||--o{ chat_messages : "has chat"
    events ||--o{ photos : "has album"
    events ||--|| event_invites : "has link"
    events ||--o{ obligations : "creates debts"
    profiles ||--o{ obligations : "owes or is owed"
    events ||--o{ receipts : "has bills"
    receipts ||--o{ receipt_items : lists
    events ||--o{ split_bills : "has splits"
    profiles ||--|| wallets : owns
    wallets ||--o{ wallet_entries : "ledger rows"
    wallet_txns ||--o{ wallet_entries : "sum to zero"
    obligations ||--o| wallet_txns : "paid by"
    obligations ||--o{ obligation_events : "history"
```

Payment reports, confirmations and disputes are logged in `obligation_events`; reminders and changes queue in `private.email_outbox` (no sender yet). Scheduled jobs run through `pg_cron`: `wya-collection-deadlines`, `wya-nudges` and `wya-pledge-deadlines` every 15 minutes, and `wya-rate-limit-cleanup` daily.

## Security model

The following describes the current design and intended controls, not a security certification. The verified-guest and external-settlement changes require fresh permission tests before release. See [#102](https://github.com/aveturi14/wya/issues/102).

- **Events are private.** Only the host and people with an RSVP row can see an event. A person who has only asked to join is not a guest yet.
- **Logged-out visitors see almost nothing.** They have no table access, only the invite and collection previews, and never the address.
- **The address is hidden by default.** `events.address` is not selectable; reads go through functions such as `get_event_addresses`. Guests who declined cannot see it, or the photos. Nobody can see another person's phone number. See [docs/ACCESS_MATRIX.md](docs/ACCESS_MATRIX.md).
- **Column hiding goes through functions.** Row-level security cannot hide columns, so functions do it. The host sees guest notes. Guests do not.
- **Guests can edit only their own RSVP.** They can change the status and the note, nothing else.
- **Money tables have no direct client writes.** The current development wallet has ledger functions; beta disables those payment paths. External payment claims and recipient confirmation must be enforced in backend functions, not just UI labels.
- **Chat clients can insert only text and images.** Cards (polls, splits, plans) and wya's own replies come from functions with restricted access.
- **Secrets never live in the app.** Keys for OpenAI and similar services go in Supabase Edge Function secrets. Nothing secret goes in `EXPO_PUBLIC_*` variables, `app.json`, migrations, tests or git. `.env` is local and git-ignored.
- **Rate limits** protect the writes that are easy to abuse, such as splits, receipt scans and wallet top-ups.

## Documentation

| Document | What's in it |
|---|---|
| [docs/README.md](docs/README.md) | Index of every doc, and when to read it |
| [AGENTS.md](AGENTS.md) | Start here: scope, what not to build, how we work |
| [docs/PHASE8.md](docs/PHASE8.md) | Delivery spec, contracts and decisions |
| [docs/ACCESS_MATRIX.md](docs/ACCESS_MATRIX.md) | Who can see and do what |
| [docs/TESTING.md](docs/TESTING.md) | Which test to write, how to run each kind, flaky-test policy |
| [docs/archive/](docs/archive/) | Parked and historical notes: the bill-splitting brand, the collections build plans |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How work gets into `main` |
| [CLAUDE.md](CLAUDE.md) | Technical notes about the code; [supabase/](supabase/CLAUDE.md) and [website/](website/CLAUDE.md) have their own |

Older plans and handoffs were removed on 2026-12-08; they are in git history.

## Roadmap

The agreed first release includes **verified guests, OCR and PayID**. A stripped-down coordination-only pilot was considered but is not the selected scope. Work is ordered by dependencies and release evidence, not a fixed launch date.

```mermaid
flowchart TD
    Foundation["Production, privacy and test isolation"] --> Guests["Verified guest access and mobile journeys"]
    Foundation --> Money["Disable wallet and implement PayID confirmation"]
    Guests --> Receipts["OCR, review and item claiming"]
    Money --> Receipts
    Guests --> Reminders["Email reminders"]
    Money --> Reminders
    Receipts --> Gate["End-to-end release checks"]
    Reminders --> Gate
    Gate --> Beta["Free beta with real friend groups"]
    Beta --> Learn["Measure repeat use and organiser effort"]
    Learn --> Coordination["Improve coordination from feedback"]
    Learn --> Social["Explore small gatherings and repeat social circles"]
    Social --> Scale["Later: organisations and larger groups"]
```

| Stage | Work and release evidence |
|---|---|
| Production foundations | Separate production/test data, fresh migrations, auth/email configuration, permissions, safe retries, monitoring, privacy/support and consistent deletion |
| Guest and financial flows | Verified email access and recovery, account linking, external PayID confirmation, cancellation/refund records and no simulated settlement |
| OCR and reminders | Measured OCR choice, payer review, manual fallback, correct item totals, mixed guest claims, delivery retries and payment-aware email reminders |
| Release checks | iOS app on a real iPhone, App Store submission requirements, mobile Safari/Android Chrome for invite links, organiser plus verified guest plus account holder, denial-path tests, money/history consistency, deploy/rollback verification |
| Free beta | A few real organisers use wya for actual gatherings; measure response completion, manual chasing, confirmed repayments and repeat use |
| Evidence-led expansion | Improve coordination; explore newcomer-friendly small gatherings and repeat social circles; later organisations and larger groups |

The [free beta epic (#105)](https://github.com/aveturi14/wya/issues/105) holds the implementation work as sub-issues #96–#104, plus the test epic [#190](https://github.com/aveturi14/wya/issues/190). Existing dependencies include [production #54](https://github.com/aveturi14/wya/issues/54), [deletion/export #55](https://github.com/aveturi14/wya/issues/55), [monitoring #56](https://github.com/aveturi14/wya/issues/56), [safe create/edit #44](https://github.com/aveturi14/wya/issues/44), [financial history #41](https://github.com/aveturi14/wya/issues/41) and [test isolation #29](https://github.com/aveturi14/wya/issues/29). [Wallet #38](https://github.com/aveturi14/wya/issues/38) and [settlement #40](https://github.com/aveturi14/wya/issues/40) were rewritten for this direction, keeping their original audit fixes as acceptance criteria.

### Release gate

The release gate is kept in one place, the [free beta epic (#105)](https://github.com/aveturi14/wya/issues/105). A short summary: no simulated money in production, verified-guest journeys on real phones, payment reports never count as funding until confirmed, release-path tests pass (skipped tests do not count), privacy and support are live.

### Future direction

The social ambition is to help people new to a place join small gatherings and build repeat social circles. Public discovery is a later option requiring host supply, trust, privacy and moderation design; it is neither permanently forbidden nor part of this beta.

College committees, organisations and larger social groups come later. AI assistants, venue/showtime lookups, native push/widgets, live location, calendar integration and payment processing wait for user demand. Monetisation is not a launch dependency.

## Contributing

Everyone on the project follows the same steps.

1. **Start from an issue.** If there isn't one, open one first.
2. **Branch from `main`** as `type/issue-short-name`, for example `fix/44-duplicate-events`. Types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `ci`.
3. **Use [Conventional Commits](https://www.conventionalcommits.org/).** Write `type(scope): summary` in the imperative, at 72 characters or fewer.
4. **Open a pull request** that says `Closes #<issue>`. Keep it to one issue and under about 400 changed lines where you can.
5. **Show your work.** A PR should say how to test the change and what was not verified. Add a Mermaid diagram when the change touches a flow, a structure or the schema, and screenshots for anything visual.
6. **Database changes** need a new migration file (never edit an old one), written to be safe to run again, and a new check in the test scripts. Run `rls_check.py` before opening the PR.

Conventions in the code:

- Use the UI kit in `components/ui/` and the theme tokens in `constants/theme.ts`. No raw colour values in screens.
- Read the versioned [Expo SDK 57 docs](https://docs.expo.dev/versions/v57.0.0/) before using an Expo API. Things have changed from older SDKs.
- Use `lib/alert.ts` instead of `Alert.alert`, which does nothing on web.
- Write copy in plain, friendly sentence case.

[CONTRIBUTING.md](CONTRIBUTING.md) has the full rules. The pull request template opens automatically when you create a PR.

## Security reports

Please don't put credentials, personal data or vulnerability details in a public issue or pull request. Follow the private reporting instructions in [SECURITY.md](SECURITY.md); private reporting is switched on.

wya is pre-launch and carries no support or response-time commitment.

## License

No license has been chosen yet, so all rights are reserved by default. The decision is tracked in [issue #34](https://github.com/aveturi14/wya/issues/34).
