@AGENTS.md

# wya: technical notes for Claude

Product scope and working rules are in `AGENTS.md`, imported above. This file is how the code is put together and what has bitten us.

## Stack

- **Expo SDK 57** (React Native 0.86, React 19, Expo Router, TypeScript). **Read the versioned docs at https://docs.expo.dev/versions/v57.0.0/ before using any Expo API** (see `AGENTS.md`). Things have changed from older SDKs.
- **Supabase**: Postgres with row-level security, Auth (email + password), Storage, Realtime.
- **Web** is a first-class target: hosted at **https://wya.expo.app** (EAS Hosting, `web.output: "single"`). Most guests first meet wya through an invite link on the web.
- **Release:** iOS on the App Store plus the browser for guests; Android later (#141). iOS has passed the simulator (iPhone 18 Pro, iOS 27) and a real iPhone. Android hasn't been run.
- **Receipt reading on iPhone** is a local module, `modules/receipt-ocr` (Apple Vision), parsed by `lib/receiptRows.ts`. Web and Android still call `scan-receipt`.

## Environments

- **Two Supabase projects, one organisation:** `wya-dev` (ref `gvfcjxldokhodgnmmqar`, us-east-1) is **staging** (`https://wya--staging.expo.app`, deployed on every merge to `main`); `wya-production` (ref `eokxtknzdymxzqfwmbuh`, ap-southeast-2) is the **live site** `https://wya.expo.app`, deployed by each `v*` tag (live since `v1.0.0`; latest tag `v1.0.4`, from before the redesign). `.env` is git-ignored: copy `.env.example` and fill in the publishable values. Both projects have the code-limits migration and the `send-code` function, and show a code (not a link) in the Magic link, Confirm signup and Change email templates (#167). Auth email goes out through the shared wya Gmail address until #154.
- **Switched on in `wya-dev` only:** the pledge switch (`private.pledge_config`) and wallet test mode, so old tests keep running. Both must be off in production.
- **Migrations reach production** automatically on a `v*` tag (`PRODUCTION_DB_URL` on the `production` environment). **Staging gets the app code on merge but not the migrations** until `STAGING_DB_URL` is set (#167): apply each new migration to `wya-dev` by hand (Supabase MCP `apply_migration`, with the owner's OK) right after its PR merges. `wya-dev` has no `private.wya_migrations` table yet, so `npm run db:status` can't report on it until the first `npm run db:migrate` baselines it (#167).
- **Edge Functions deploy with the app** (#217): `scripts/deploy-functions.sh` publishes `delete-account` and `send-code` on each staging and production deploy (needs the `SUPABASE_ACCESS_TOKEN` secret), then fails the run if either answers 404. `scan-receipt` stays dev only. `send-code`'s `verify_jwt = false` is pinned in `supabase/config.toml`.
- **Production:** the pledge switch and wallet test mode are **off**. Leaked password protection is Pro-plan only and the organisation is on Free, so it stays off unless the plan changes (decision on #167).
- `wya-dev` Auth settings: email confirmation **off**; Site URL `https://wya.expo.app`, redirect `https://wya.expo.app/**`.
- `.env` also has `EXPO_PUBLIC_WEB_URL=https://wya.expo.app`, which is used to build invite links.

## Commands

```bash
npm run dev                       # everything: packages, new migrations, scan function + key, then the web app (scripts/dev.sh)
npm run db:status                 # which migrations wya-dev has / is missing (needs SUPABASE_DB_URL in .env)
npm run db:migrate                # apply the missing ones (scripts/db-migrate.sh; records them in private.wya_migrations)
npm run web                       # dev server (Expo web)
npm run typecheck                 # tsc --noEmit — keep it at zero errors
supabase gen types typescript --local --schema public > lib/database.types.ts  # after a migration, on a local stack with every migration (CI fails if it's stale)
npm run lint                      # no errors (older warnings remain)
npm test                          # parsers, receipt rows, money helpers
npm run test:components           # component tests (Jest, jest-expo) with coverage and a floor in jest.config.js
npm run test:unit:lcov && npm run coverage:changed  # changed-code coverage; CI reports it (target 85%, enforced once #190's suites exist)
python3 -I supabase/tests/delete_account.py   # account deletion
python3 -I supabase/tests/atomic_create.py    # create/edit in one transaction
python3 -I supabase/tests/code_only_account.py  # a code-only guest: PayID, export, delete (local stack only)
python3 -I supabase/tests/email_queue.py        # email outbox rules and opt-out (local stack + service key only)
python3 -I supabase/tests/event_delete_money.py # an event with money can't be deleted (local stack only)
npm run test:e2e                                # web end-to-end (Playwright) on the web build and a throwaway local Supabase
WYA_TEST_PASSWORD=x bash scripts/test-e2e.sh --reuse -- -g guest   # rerun on a running stack; with --reuse, pass the password the stack was seeded with
bash scripts/test-db.sh                         # rls_check + phase8 + delete_account + the three above, on a throwaway local Supabase (what CI runs)
bash supabase/tests/db_migrate_guard.sh       # migration script on an empty local Postgres
python3 -I supabase/tests/ios/split_bill.py   # bill split on the iOS simulator
python3 -I supabase/tests/rls_check.py   # access-control tests against wya-dev
python3 -I supabase/tests/stress_pledges.py  # one event, 30 guests acting at once: pledges + album (needs supabase/seed_stress.sql)
python3 -I supabase/tests/phase8/run.py      # Phase 8 checks, one file per item (--only 8.3, --offline, --strict); lists open decisions
npx -y @mermaid-js/mermaid-cli -i docs/flows/auth.md -o /tmp/auth.md  # check a flow file's diagrams render
bash scripts/deploy-functions.sh production --check-only   # does every Edge Function answer? (CI publishes them first)
npm run deploy:web -- staging|production   # CI does this (deploy.yml); export with that environment's EAS values → inject link-preview tags → eas deploy
python3 -I scripts/make-brand-images.py  # regenerate og.png, apple-touch-icon.png and the app icon/splash in assets/

# Native (iOS needs Xcode 26.4+, Android needs Android Studio + SDK 36)
npx expo prebuild --clean -p ios     # regenerate ios/ from app.json (also -p android)
LANG=en_US.UTF-8 npx expo run:ios    # build + install + dev server (add --device for a phone, --configuration Release)
npx expo run:android                 # same for Android (--device, --variant release)
npx expo start --dev-client          # dev server only, for an already-installed dev build
# A simulator build on local data (no dev server): see docs/agents/README.md, "Trying the app with local data"
```
CocoaPods crashes without a UTF-8 locale (hence `LANG=`). Install Watchman (`brew install watchman`), or Metro can silently stop noticing file changes.

---

## Conventions to keep

1. **Database changes are new migration files, with checks in `rls_check.py`.** How to write, apply and test them: `supabase/CLAUDE.md`. `lib/database.sql` is outdated; the migrations are the source of truth. The client is typed from them: regenerate `lib/database.types.ts` (command above) in the same PR, never edit it by hand.
2. **Security model (don't loosen without a reason):**
   - Events are visible only to the **host** and people with an RSVP row (created by `accept_invite`). Signed-out visitors have no table rights at all, only `get_invite_preview`, `_v2` and `_v3` (never the address; v2 adds the public `invite_note` while the link is open; v3 adds a live deposit's amount and date, #432), `get_collection_preview` (with the event's photo, unless the collection is standalone), and `decline_invite` (J3: Can't go without an account; writes a `link_declines` row only the host reads through `get_guest_list`, rate-limited and capped per link, refused for anyone already on the event). `rls_check.py` fails if a new table or function breaks this.
   - Declined guests are excluded from the address, photos and invite sharing. `profiles.phone` isn't selectable: select `PROFILE_COLUMNS`; your own number comes from `get_my_phone()`.
   - Supabase advisor warnings about `security definer` functions callable by signed-in users are expected: each checks the caller itself.
   - Policies that need to refer to other tables go through `private.*` helper functions (`is_event_host`, `is_event_guest`, `can_chat`, `shares_event_with`). They're `security definer` with `search_path = ''`, which avoids RLS loops between `events` and `rsvps`. The `private` schema isn't exposed by the API.
   - Anything that has to hide *columns* per viewer goes through a function, because RLS can't do that: `get_guest_list` (notes only for the host), `get_invite_code` (host always; guests only if `allow_guest_invites`), `get_my_chats`, `get_event_addresses` (never declined guests).
   - **`events.address` isn't selectable** (column grants). `select('*')` on events fails: select `EVENT_COLUMNS` and merge addresses with `withAddresses()` (`lib/events.ts`). A new `events` column needs adding to the grant (new migration) and to `EVENT_COLUMNS`.
   - Guests may update **only** `rsvps.status` and `additional_details` (column-level grant). `notifications` rows are written only by triggers; users can only update `read_at`.
   - RSVP status `requested` (Phase 8.1) means "asked to join, waiting for the host": **not a guest** (`is_event_guest`, `shares_event_with`, `get_event_addresses` and event-change notifications all exclude it). Anything new that treats "has an RSVP row" as access must exclude it too.
   - `chat_messages` has a `kind` (Phase 8.0). Clients insert **only** `text` / `image`, and only the columns `event_id, user_id, content, image_path, kind` (column grant: no `data`, no `created_at`). Cards (`poll`, `split`, `plan`) are posted by security-definer functions through `private.post_message`; wya's replies (`bot`) only through `post_bot_message`, which only the service role can call.
   - **Payment history** (`obligation_events`): written only by the `obligation_event_log` trigger on `obligations` (reported / confirmed / disputed, with who and when). The debt's guest and host can read it; nobody writes it directly. It outlives a deleted account.
   - **An event with money on it can't be deleted** (`events_block_delete_with_money`: owed, excuse_pending, paid or disputed debts refuse the delete; test mode plus a `@wya.test` host is exempt). The edit screen checks first for the message; `delete_event` then deletes atomically before returning album files for cleanup. Private deleted-album ownership keeps the former host's storage permission after the event is gone. Deleted event identifiers stay reserved even after the former host account is removed.
   - **Email queue** (`private.email_outbox`, filled by the `notifications_enqueue_email` trigger): `claim_emails` and `mark_email` are callable by the service role only. Rules, caps (3 per person per hour, 5 attempts) and opt-out (`profiles.email_reminders`) live in the database. **Nothing sends yet**: the sender needs a credential (#100, #154).
   - Storage: users write, update and delete only in their own folder (`avatars/<uid>/…`, `event-images/covers|venues/<uid>/…`). Buckets are public-read by URL; listing is limited to your own folder. `avatars` and `event-images` take images up to 5 MB.
3. **Design system, never raw hex values in screens.** The redesign (epic #313) is built; its decisions, rules and motion spec are in `docs/redesign/README.md` and `docs/redesign/MOTION.md`; follow them in any redesign job.
   - **The event page (#394)** has one layout, with or without a photo (`docs/redesign/EVENT-PAGE.md`): no colour header, backdrop or event tabs. Phones: the event, then a row each for Chat, Money and Photos that slides up as a `FullPage`, with a floating back arrow. Laptops: the event stays on the left and `EventTopBar` changes the right. Money has one button, "Ask for money".
   - `constants/theme.ts` ("Poster, in the spotlight"): the app is quiet and neutral (near-black or near-white pages, solid cards, a text-coloured pill for the main action, sticker pink as the accent). Colour comes from event thumbnails, buttons and stickers; the event page, the invite and It's live are plain. Light and dark share every role name, shape, size and font.
   - Fonts: **Geist** (display and body), **Geist Mono** (dates, money, references), **Instrument Serif** italic (accent lines) via `@expo-google-fonts`; **Archivo Expanded** (poster titles) is bundled in `assets/fonts`. The website's text still uses Bricolage Grotesque (#142); the logo is "wya." in Geist everywhere (#440).
   - Styles: `const useStyles = makeStyles((t) => ({ … }))` from `hooks/useTheme.tsx`, then `const styles = useStyles()` in the component. Use `theme.type.*`, `Space`, `Radius`, `Fonts`.
   - Use the kit in `components/ui/`: `Button`, `Card`, `Chip`, `Sticker`, `Poster`, `Avatar`, `TextField`, `Switch`, `Segmented`, `Sheet`, `ListRow`, `ListSection`, `Money`, `Screen` (centered column; pass `maxWidth={MAX_WIDE_CONTENT_WIDTH}` for desktop layouts), `TabScreen` (see 4), `IconButton` (round icon + badge), `EmptyState`, `PressableScale` (anything tappable: spring + haptic + web hover), `Confetti`, `Logo`.
   - **Redesign pieces (J0, #314, merged in #337):** `TitleBar` (plain bar inside an event), `StatusLine`, `AnswerButtons`, `ActionTiles`, `AnswerCounts`, `EventThumb`, `AmountTotal`, `DayPicker` (the one calendar, rule 12) and `GlassPill`.
   - **Event colour:** `eventLead(theme)` (`constants/eventThemes.ts`) gives `{ lead, side, ink }`; text sits only on `lead`. Glass colours are `colors.glassFill` / `glassRing`; hover dim is `HOVER_DIM` (`PressableScale`). Contrast maths: `lib/contrast.ts`.
   - **Sign-in, the invite and the money link are rebuilt** (epic #436, `docs/redesign/SIGN-IN-AND-INVITES.md`: #433, #434, #435). `EventPoster` is shared with the event page and It's live, which don't change.
   - **Motion and haptics:** every duration and spring comes from `constants/motion.ts` (add a token, never a local number). Haptics only on answer buttons, swatches and tab changes: pass `haptic={false}` to `PressableScale` elsewhere. Reanimated skips animations under Reduce Motion on its own.
   - **Home** (`app/(tabs)/home.tsx`, `docs/redesign/HOME-PAGE.md`, #402): "Hey Alex, *your week*" (or *nothing planned*, which shows the start card), Activity bell, Needs you first (a side column on desktop) with **one row per kind** (a grouped row opens the first), one plain next-up card (`components/home/NextUp`: **no event colour or glow on Home**; the photo framed beside the words if there is one), Coming up (2 rows, 5 on desktop), an **All events** row (a **Past events** row when nothing is planned) and an **Albums** row (`AlbumsRow`; hidden with no albums). Rows (`components/home/EventRow`) show the photo, or the day and weekday. Open events show "Time TBD"; "X says they paid" opens Money.
   - **All events** (`app/events.tsx`, #392): pushed from Home; Upcoming · Hosting · Invites · Past (by month). Phones: a round back button, no bar. `hooks/useMyEvents` loads events for both pages.
   - **Event themes** (`constants/eventThemes.ts`: sunset, violet, ocean, lime, peach, tomato, midnight) colour an event's thumbnails and poster previews, and its RSVP and pay buttons. The names must match the `events.theme` check constraint.
4. **Responsive:** `useLayout().isWide` (≥ 1024px) switches to the desktop layouts: a floating top bar (`components/nav/AppTabBar.tsx`; wrap pages outside the tabs in `WithTopBar`), Home with a side column, and the wide event page (its own top bar, `EventTopBar` in the same file). Phones keep one column and the floating bottom bar (Events · Chats · + · Money · You); the desktop top bar is Events · Chats · Money · Photos · Activity. Photos is reached on phones from Home (the Albums row) and You (Albums).
   - **Tab pages use `components/ui/TabScreen.tsx`** (not `Screen` + `ScrollView`): on phones it keeps the header clear of the notch with a status-bar strip sized by `useTopInset()` (Dynamic Island tucks 6pt in, notch uses the inset, home-button phones add 8pt; use it for any full-screen page) and pads the end with `useTabBarSpace()` so the last item clears the floating bar. Never hard-code bottom padding for the bar. Pages pushed on top (Activity, edit) pass `withTabBar={false}`. On desktop it adds nothing.
   - The bar is absolutely positioned (the navigator reserves no space for it); its height and offset live in `hooks/useTabBarSpace.ts`. It slides away when a tab page scrolls down and back on the way up (#393): `TabScreen` reports, the bar reads, the rule is `barHiddenAfter` in the same file.
5. **Cross-platform helpers:** `lib/alert.ts` (`showAlert`, `confirmAction`; `Alert.alert` does nothing on web), `lib/upload.ts` (reads bytes with `expo-file-system` on native and `fetch` on web; the type comes from the picked asset), `lib/haptics.ts` (no-op on web), `hooks/usePageTitle.ts` (browser tab titles).
6. **Voice:** sentence case, plain and friendly copy ("Plans that actually happen.", "Are you coming?", "I'm in"). Comments explain *why*, briefly.
7. **Native config lives in `app.json`** (plugins, permissions, icons, splash). `ios/` and `android/` are generated (`npx expo prebuild --clean`) and git-ignored. Brand images come from `scripts/make-brand-images.py`, so don't hand-edit PNGs.
8. **Text styles:** use `theme.type.*` for text. It carries the iOS text-clipping workaround (`TEXT_FIX`, React Native #58970).

---

## Code map

```
app/_layout.tsx            ThemeProvider → AuthProvider → UnreadProvider; auth redirects (returnTo support); root Stack
app/(auth)/                login is also the first screen (welcome re-exports it, #426): one question per page (#433), 8 boxes (components/auth/CodeBoxes, shared with the invite; the eighth digit signs in), "Use a password instead", remembers the last email on this device; register redirects to it; forgot (AuthShell: on phones one question a page with the button at the foot; on laptops words left, one card right); app/reset-password.tsx
app/(tabs)/account.tsx     You (J11): PayID first, Albums, Your groups, Activity, Appearance, reminders, Password (emailed code first: secure password change), Sign out, Delete
app/(tabs)/                home · chats · create · money · photos · account   (+ custom tab bar in _layout)
app/(tabs)/money.tsx       Money tab (J8): two totals (each direction in full), Needs you, then one netted row per person; app/money/[id].tsx is one person (components/money/*, lib/dues.ts, get_my_dues)
app/(tabs)/photos.tsx      albums (J12): a pushed page called Albums on phones, the Photos tab on desktop (get_my_albums); tap → the event's Photos tab
app/(tabs)/chats.tsx       Chats (J12): the list; on desktop the open chat sits beside it (components/chat/ChatPane)
app/events.tsx             All events (#392), pushed from Home: Upcoming · Hosting · Invites · Past; hooks/useMyEvents is the shared loader
app/activity.tsx           Activity, pushed from the bell on Events (no tab bar; Today / Earlier; Mark all read)
app/event/[id].tsx         event page (J4, laid out again in #394): a thin shell over hooks/useEventPage (loading, roles, who can chat); components/event/ has the header (EventPoster), the phone's rows and full pages (EventRows, FullPage, FloatingButton) and DetailsTab, ChatTab, MoneyTab, PhotosTab; hooks/useEventChat is the chat, shared with ChatPane
app/event/edit/[id].tsx    edit the details (shares components/EventForm.tsx with create); J5 adds app/event/manage/[id].tsx: limits, link settings, approval, delete
app/invite/[code].tsx      public invite (J2, laid out again in #434): answer first, then email code → accept_invite → saved answer → event (welcome once); Can't go on an approval link joins nothing
components/                EventForm, GuestList (+ Asking to join), AuthShell, NeedsYou, DeleteAccount, event/* (tabs, poster, RSVP bar, host tools), dues/ConfirmPayments, nav/AppTabBar (phone bar + desktop top bar), ui/*
lib/errors.ts              friendlyError() / errorHint(): use them in catch blocks, never show a raw error
components/chat/           PollCard, SplitCard (8.3), ReceiptCard (8.18), SplitPeople (shared share rows): cards in the event chat; ChatPane (desktop), LiveIn (new messages fade in). Old plan messages show "Update wya to see this message"
components/auth/           useEmailCode, useStepFade (email ↔ code crossfade), AskName (asks once for a name after the email code, #373), CodeBoxes, Answers (the changing line under "wya.", #433)
app/receipt/[id].tsx       itemised bill (8.18): payer checks the scanned lines; everyone ticks what they had and confirms; payer locks. Listed in the event's Money page (components/event/MoneyTab, which shows components/receipts/BillsTab), not the chat
app/dues.tsx               old link: redirects to the Money tab (sign-in first when signed out)
lib/billText.ts            typed bills: /bill command + the editor's paste box share this parser
components/receipts/       DraftEditor, ClaimView (8.18); lib/receipts.ts (types, upload, scan call), lib/demoReceipt.ts
components/OpenEventSlots "Find a time" on open events (8.7); InvitePeople (8.8, J6: past people, circles, WhatsApp/SMS, one invite_people call)
components/create/         J6: DayTimeField (the shared calendar), PosterCrossfade (M15), ItsLive (after publishing: the plain event header, share tiles)
components/LinkParts.tsx   the link pages' shared pieces (#434): SenderLine, EventPhoto, EventMini, LinkColumns (laptop), QuietLink
components/EmailCodeSignIn the sign-in pop-up of the invite and the money link
components/invite/         J2: InviteView (answer first), SaveAnswerSheet (name, email, code), PopSticker; J3: DeclineSheet (G5) and Declined (G6); components/auth/useEmailCode is the shared email-code logic
components/home/           NextUp, EventRow, AlbumsRow, rise (M9 entrances); hooks/useMyAlbums is the one get_my_albums + signing hook (Home and Photos)
app/pay/[id].tsx           pay page for a debt: sign-in required; PayID, confirmed by the person being paid
app/collect/[id].tsx       a collection (stage 1.1): progress, people and states; join/pay/leave; organiser confirms, refunds, books; requests (Let in / Decline) and the share link (1.1b)
app/c/[code].tsx           a collection's link (1.1b; laid out again in #435 with the event photo): the booking page, signed out too; I'm in = a request; Report
components/collect/        CollectCard (+ CollectProgress; event page and chat), PayIdCard
components/money/          J10: AskSheet is the one "Ask for money" sheet (before = a collection; after = a receipt or an even split; /split, /bill and Manage open it filled in), AskPeople, useStartReceipt; also the Money tab's lists (J8)
lib/collections.ts         collection types, RPC wrappers, useCollection (live), useMyCollections (Needs you)
lib/links.ts               webUrl(), whatsappUrl(), smsUrl(); lib/inviteHandOff.ts is the one WhatsApp / Text / Copy link hand-off
components/ui/TabScreen    the shared tab page: notch strip, safe-area + floating-bar padding, keyboard
constants/                 theme.ts, eventThemes.ts, motion.ts (shared timings; see docs/redesign/MOTION.md)
hooks/                     useAuth, useTheme (+makeStyles), useLayout, useUnread, usePageTitle, useTabBarSpace (bar height/offset/padding)
lib/                       supabase client (SecureStore session storage, GET-only retry), types, upload, alert, …
lib/database.types.ts      GENERATED from the migrations (`supabase gen types`); the client is createClient<Database>. Never edit by hand; CI fails if stale
scripts/check-contract.mjs what types can't see: column grants (events.address, profiles.phone), callability, hints (CI, after the database tests)
tests/components/          Jest component tests (support/ has fixtures, query stand-in, sheet, screens); tests/e2e/ Playwright journeys
lib/commands.ts            slash commands: the registry (only what works) and the parser (8.2)
lib/realtime.ts            freshChannel(name): a uniquely named Realtime channel (use it for every subscription)
supabase/functions         delete-account, scan-receipt and send-code (emailed sign-in codes, with limits) (deployed), plus _shared helpers
modules/receipt-ocr        iPhone receipt reading (Apple Vision)
lib/pledges.ts             the Obligation type, open/awaiting checks and formatMoney
lib/payments/              one file per payment provider (payid.ts) behind a PaymentProvider interface (types.ts, index.ts)
components/dues/           PayCard, GetPaidCard (PayID setup), PayStatus, ConfirmPayments
hooks/useObligations.ts    my open and settled debts (get_my_obligations), reloads on focus
lib/album.ts               album types, shrink + upload (full 2560px + 720px thumb), signed links, delete
lib/savePhoto(.native).ts  Save: browser download on web, photo library on phones (expo-media-library)
components/album/          AlbumTab (Photos tab), PhotoGrid, PhotoViewer (full-screen, swipe)
hooks/useAlbum.ts          get_album + signed links; live inserts/deletes while the tab is open
components/ui/ListSection  collapsible list card that scrolls inside itself, with a full-screen mode (guest lists, Who came?, Pledges)
supabase/migrations/       schema source of truth (apply in order)
supabase/seed.sql          dev-only seed data + test accounts (password is in the file's header comment)
supabase/tests/rls_check.py access-control test suite
supabase/tests/stress_pledges.py  30-guest concurrent pledge + album test (seed: supabase/seed_stress.sql, stress01–30@wya.test)
scripts/                   inject-web-meta.mjs (link previews), make-brand-images.py (og.png, icon)
public/                    og.png, apple-touch-icon.png (copied into the web build)
docs/PHASE8.md             delivery spec, contracts and decisions
docs/flows/                every user path as Mermaid diagrams, with error IDs (INV-E8…) and test coverage tables; skills to install: AGENTS.md
supabase/tests/phase8/     Phase 8 tests: run.py, one test_8_xx file per item, manual_checklist.md; test_s1_1_collections.py (--only S1.1)
lib/events.ts              EVENT_COLUMNS (every events column except address) + withAddresses()
components/ui/ImageLightbox full-screen swipeable images (venue photos, chat images)
ios/, android/             GENERATED by `npx expo prebuild` from app.json; git-ignored, never edit by hand
website/                   separate Next.js marketing site (waitlist, Vercel analytics). See website/README.md
```

**Seed accounts on wya-dev** (see `supabase/seed.sql`): `host@wya.test` (Hannah, hosts "Seed Dinner Party", invite code `seedinvite`), `guest@wya.test` (Gary, Going), `stranger@wya.test` (Sam, not invited), `joiner@wya.test` (Jo, accepts invites in tests). `newguest@` and `riley@` exist from manual testing.

---

## Secrets

Server secrets go in **Supabase Edge Function secrets** or EAS credentials, **never** in `EXPO_PUBLIC_*`, `app.json`, migrations, tests or git. Details: `supabase/CLAUDE.md`.

## Legacy: pledges and the wallet

Switched off for the beta; do not build on them. The database enforces the switch. `obligations` is still the shared table for money owed, and payment references are `WYA-` + 6 hex characters. Run `stress_pledges.py` and `rls_check.py` one at a time.

## Notes

- **Test strategy:** epic [#190](https://github.com/aveturi14/wya/issues/190) (all P0, in the Free beta). CI runs typecheck, lint, unit tests, component tests (Jest, coverage floor in `jest.config.js`, changed-code coverage reported), web end-to-end (Playwright on a local Supabase), the database tests, builds and CodeQL. Component test coverage is about 81% statements, 76% branches (2026-12-27); no test is marked expected to fail. What's left of the suites is listed in #190's latest comment (`AGENTS.md`). Read `docs/TESTING.md` before adding a test: it says which level to use and how to run it.
- Universal links (invite links opening the iOS app) need an Apple Developer account.
- Per-event link previews need `web.output: "server"`; every link shows the same card today.
- `website/` still has the app's old look and the old deposit pitch (#142). It has its own `package.json` and no Supabase access.
- Known harmless web console warnings: `shadow*` and `pointerEvents` deprecation, from navigation libraries.

## Gotchas we hit (so you don't repeat them)

Database and Storage gotchas are in `supabase/CLAUDE.md`.

- PostgREST can only embed (`select('*, profile:profiles(*)')`) along a **foreign key to that table**. `chat_messages.user_id` and `rsvps.user_id` have extra FKs to `profiles` for this.
- The `single` web build ignores `app/+html.tsx`. Head tags are injected by `scripts/inject-web-meta.mjs` instead.
- On web, image-picker URIs are `blob:` URLs. Never take the file extension from the URI; `lib/upload.ts` uses the asset's `mimeType`.
- On web, a Reanimated `entering` animation goes invisible if the animated view's style changes mid-animation. Put layout styles (like a computed width) on a plain wrapper `View`.
- `.single()` returns a 406 error when there's no row. Use `.maybeSingle()` for "might not exist" reads.
- Realtime `DELETE` events can't be filtered by column, and only carry the primary key. `useAlbum` drops deleted photos by id.
- **Realtime channel names must be unique per subscription:** `supabase.channel(name)` hands back a still-registered channel with that name, and `removeChannel()` finishes later, so a quick re-subscribe threw "cannot add `postgres_changes` callbacks … after `subscribe()`". Always use `freshChannel()` from `lib/realtime.ts`.
- `npm test` runs `node --test`, which can't resolve `@/` imports: tests of code that imports `@/…` go in Jest (`tests/components/lib/`).
- Reanimated shared values: use `.get()` / `.set()`, not `.value` (the React Compiler lint flags `.value` in render and effects).
- **Turning off iOS swipe-back from inside a screen:** `/event` is a stack inside the root stack, and the swipe belongs to the outer one when the event is its first screen. Call `navigation.setOptions` on the screen and on `getParent()`; `<Stack.Screen options>` alone did nothing.
- **Gestures on web:** a Pan's `onEnd` may not fire, so settle in `onFinalize` (with a "was dragging" flag); letting go after a drag also fires `onPress` on the Pressable under it, so ignore taps right after a drag.
- **Keyboard focus on web:** `focusable` is ignored, pass `tabIndex` (roving focus in `DayPicker`); changing a `key` remounts the subtree and drops focus, so animate instead of re-keying.
- There's no SVG or text-masking library in the app. npm installs may be blocked in sandboxed sessions, so don't plan on adding one casually.
- **Never add `Prefer: return=representation` to an `events` write** (not even a delete): `events` has column grants, so asking for the whole row fails with 42501. Select `EVENT_COLUMNS` instead.
- **Migrations applied through the Supabase MCP aren't recorded in `private.wya_migrations`**, so `npm run db:status` may list them as missing. `npm run db:migrate` re-applies them safely.
- **One local Supabase stack per machine:** `project_id = "wya"` fixes the container names and ports, and `test-e2e.sh` / `test-db.sh` start with `supabase stop`, so a second worktree running either kills the first one's stack. Parallel agents share it through a lock directory (`/private/tmp/wya-local-stack.lock`, rules in `docs/agents/README.md`); only the lock holder may run either script.
- **Playwright on the web build:** the stack navigator keeps earlier screens in the DOM (hidden), so match with `.filter({ visible: true })` (`tests/e2e/helpers.ts`); Ionicons glyphs prefix button names, so `exact: true` misses icon buttons; the tab bar's + is also named "Create event". Run one worker (`workers: 1`): parallel browsers starved the stack (load 77 on 8 cores) and tests share seed accounts.
- **Realtime in e2e tests:** a channel isn't receiving database changes until its `system` frame "Subscribed to PostgreSQL" arrives, after the join reply; and a page can join its channel twice while it settles. Track the latest `phx_join` topic and wait for its `system` frame (`tests/e2e/collect.spec.ts`). Frames are arrays: `[joinRef, ref, topic, event, payload]`.
- **Typed RPC arguments:** leave an optional argument out (`?? undefined`) instead of sending `null`; the generated types only allow that for arguments with a default. Cast rows to the app's own types once, where they're read.
- **Amounts:** `parseCents` (`lib/receipts.ts`) is the one parser for typed money: "1,234.50" is thousands, "12,50" is a decimal comma, anything else with a comma is refused. AskSheet uses it too. Pasted bill text (`lib/billText.ts`) splits items on commas, so it has its own.
- **Waiting in e2e tests:** wait for a write's response (`waitForResponse` on the `PATCH`) before `reload()`, and let the first load settle before waiting on a reload's response, or the test reads the wrong request. `get_album` and `get_event_addresses` load with the event page, not when a tab opens.
- **Local Auth has email confirmation off** (CLI default), so a test can register with a password; `send-code` and an email catcher don't run locally: the web tests stub `send-code`, so a real emailed code is never tested there.
- **`npm test` needs Node 22 or later:** Node 20 can't expand the `node --test` glob and finds no files.
- **Secure password change** is on in `supabase/config.toml`; the hosted projects need it switched on in the dashboard by the owner (#362), or `updateUser({ password })` works without the emailed code.
- **Testing in the browser pane:** while the pane reports `document.hidden`, CSS animations pause, so React Native Web `Modal`s never finish sliding/fading in or out, and screenshots can go stale. Use `zoom` captures (or nudge the viewport size) and check the DOM. On web the image picker opens its file input with a dispatched click event, which a test can intercept to supply files.
- **`theme.type.poster` sets no colour:** text using it is black (invisible in dark) unless the style or the caller gives one (#391).
- **`launchCameraAsync` never asks for permission:** call `requestCameraPermissionsAsync()` first (#389).
- **A stale `ios/` folder** can lack newer permission texts, and the app then crashes instead of asking. After an `app.json` permission or plugin change, `npx expo prebuild --clean`.
- **Fonts on phones:** text drawn before a font loads keeps the system font. `app/_layout.tsx` holds the splash until fonts load (phones only).
- **React Native #58970 (iOS):** a wrapped Text can have its last line clipped depending on where it sits in a long scroll. The workaround is `paddingBottom: 0.01` (`TEXT_FIX` in `constants/theme.ts`). Remove it once the upstream fix ships.
- **iOS 18.4 simulator + Xcode 27:** Supabase requests hang after a relaunch because of HTTP/3 (QUIC) caching. Test on the iOS 27 simulator; it's not an app bug.
- SDK 57 replaces the global `fetch` with `expo/fetch` on native (opt out with `EXPO_PUBLIC_USE_RN_FETCH=1`).
- Android dialogs (`Alert`) show at most 3 buttons; extra ones are silently dropped. Don't build 4-option alerts.
- The iOS date picker spinner fires `onValueChange` on every wheel move, so don't close it there. Close on Done (`components/EventForm.tsx`).
