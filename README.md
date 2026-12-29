<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/hero-dark.png">
  <img src="docs/readme/hero-light.png" alt="wya. Plans that actually happen. Two phones show a karaoke night and who owes what." width="100%">
</picture>

<div align="center">

[![CI](https://github.com/aveturi14/wya/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/aveturi14/wya/actions/workflows/ci.yml)

**[Website](https://wya-gules.vercel.app)** · **[Web app](https://wya.expo.app)** · **[Launch plan](https://github.com/aveturi14/wya/issues/105)** · **[Docs](docs/README.md)**

</div>

wya is a free iPhone app for getting friends together. Send one link: your friends answer in their browser, with no download and no password. Then pick a day, chat, share photos and sort out what it cost.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/plan-dark.png">
  <img src="docs/readme/plan-light.png" alt="Three phones: voting on a day, seeing who is coming, and a poll in the event chat." width="100%">
</picture>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/settle-dark.png">
  <img src="docs/readme/settle-light.png" alt="Three phones: collecting for a karaoke room, picking items from a bill, and who owes what." width="100%">
</picture>

**wya never holds or moves money.** Friends pay each other by PayID in their own bank app, and only the person being paid can confirm it arrived.

> **Where it is now:** every screen is built and on staging, and nobody outside the team uses it yet. What's left is checking, fixing and releasing, in the order set out in [the launch epic](https://github.com/aveturi14/wya/issues/105). Android comes later.

## Picking up the work

| You are | Start with |
|---|---|
| A person | [The handover](docs/agents/README.md): where things stand and your first hour |
| Claude or another agent | [AGENTS.md](AGENTS.md), then the handover, then [#105](https://github.com/aveturi14/wya/issues/105) |

## Run it

You need Node 22.18 or newer. Ask a maintainer for the publishable Supabase key.

```bash
git clone https://github.com/aveturi14/wya.git
cd wya
npm ci
cp .env.example .env   # then fill in EXPO_PUBLIC_SUPABASE_ANON_KEY
npm run web            # http://localhost:8081
```

`npm run dev` does more: it also **applies new migrations to the shared staging database**, so don't run it from a branch that adds one without asking.

Before a pull request:

```bash
npm run typecheck && npm run lint && npm test && npm run test:components
```

To put it on an iPhone, see [docs/TRY_IT.md](docs/TRY_IT.md). For web and database tests, see [docs/TESTING.md](docs/TESTING.md).

## What's in the repo

| Folder | What it is |
|---|---|
| [`src/`](src/) | The app: `app` (screens), `components`, `hooks`, `lib`, `constants` |
| [`supabase/`](supabase/) | The backend: migrations, Edge Functions and database tests |
| [`tests/`](tests/) | Component tests and web journeys |
| [`modules/`](modules/) | Receipt reading on iPhone (Apple Vision) |
| [`website/`](website/) | The marketing site, a separate Next.js project |
| [`docs/`](docs/README.md) | Guides, designs and every user path as a diagram |
| [`scripts/`](scripts/) | Development, deploy and test scripts |
| `assets/`, `public/` | Icons, fonts and files for the web build |

The files left at the top level are ones Expo, npm, TypeScript, ESLint, Jest, Playwright or an AI agent look for there. A longer map is in [docs/CODE_MAP.md](docs/CODE_MAP.md).

## How it fits together

```mermaid
flowchart LR
    App["iOS app and web app<br/>(one Expo codebase)"] --> Supabase["Supabase<br/>Postgres rules, sign-in, files, live updates"]
    App --> OCR["Receipt reading<br/>on the iPhone"]
    App -. "person pays in their bank app" .-> Bank["PayID transfer<br/>outside wya"]
    Bank -. "person paid confirms" .-> Supabase
```

There is no application server. Who can see or do what is decided in the database, not in the app: see [the access matrix](docs/ACCESS_MATRIX.md).

| | Staging | Production |
|---|---|---|
| Address | [wya--staging.expo.app](https://wya--staging.expo.app) | [wya.expo.app](https://wya.expo.app) |
| Updates when | a pull request merges to `main` | someone pushes a `v*` tag |

Releasing and rolling back: [docs/RELEASING.md](docs/RELEASING.md).

## Contributing, security and licence

- Every change starts from an issue and lands through a pull request: [CONTRIBUTING](.github/CONTRIBUTING.md).
- Report security problems privately: [SECURITY](.github/SECURITY.md).
- The code is under the [MIT licence](LICENSE). The wya name and logo, and the bundled fonts, aren't: see [third-party material](THIRD_PARTY_NOTICES.md).
