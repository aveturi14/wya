<div align="center">

# wya

**Plans that actually happen.**

Invite people, see who's coming, and settle what it cost, in one place.

[![CI](https://github.com/aveturi14/wya/actions/workflows/ci.yml/badge.svg)](https://github.com/aveturi14/wya/actions/workflows/ci.yml)
![Status: pre-launch](https://img.shields.io/badge/status-pre--launch-orange)
![Expo SDK 57](https://img.shields.io/badge/Expo-SDK%2057-000020?logo=expo)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white)

[Live app](https://wya.expo.app) · [What's left before launch](https://github.com/aveturi14/wya/issues/105) · [Docs](docs/README.md)

<img src="docs/redesign/previews/394-desktop.jpg" alt="The event page on a laptop, light and dark: details and chat as the host, details as a guest" width="820">

</div>

## What it does

- **Invites:** send a link. Guests answer first, then confirm with a code sent to their email. No password, no download.
- **Planning:** RSVPs, date voting, chat, polls and a shared photo album.
- **Money:** collect before a booking, or split a bill afterwards. The iPhone app reads the receipt and the payer checks every line.
- **PayID:** people pay each other in their own bank app. Only the person being paid can confirm it arrived. wya never holds or moves money.

The first release is a **free iOS app**. Guests can also take part in a browser. Android comes later.

**Where it is now:** everything is built and on staging, and nobody outside the team uses it yet. What's left is checking, fixing and releasing, in the order set out in [the launch epic (#105)](https://github.com/aveturi14/wya/issues/105).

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
- No licence has been chosen yet, so all rights are reserved ([#34](https://github.com/aveturi14/wya/issues/34)).
