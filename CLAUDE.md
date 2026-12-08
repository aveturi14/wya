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

- **One Supabase project: `wya-dev`** (ref `gvfcjxldokhodgnmmqar`, us-east-1). `.env` is git-ignored: copy `.env.example` and fill in the publishable values. The live site uses this project too. It moves into a shared wya organisation and becomes **staging**, next to a new production project (#54). Auth email will go out through the shared wya Gmail address (custom SMTP) until #154.
- **Switched on in `wya-dev` only:** the pledge switch (`private.pledge_config`) and wallet test mode, so old tests keep running. Both must be off in production.
- **Production** gets created at launch in a Supabase organization **both** collaborators belong to, by applying `supabase/migrations/` in order. Then turn on Authentication → Leaked password protection.
- `wya-dev` Auth settings: email confirmation **off**; Site URL `https://wya.expo.app`, redirect `https://wya.expo.app/**`.
- `.env` also has `EXPO_PUBLIC_WEB_URL=https://wya.expo.app`, which is used to build invite links.

## Commands

```bash
npm run dev                       # everything: packages, new migrations, scan function + key, then the web app (scripts/dev.sh)
npm run db:status                 # which migrations wya-dev has / is missing (needs SUPABASE_DB_URL in .env)
npm run db:migrate                # apply the missing ones (scripts/db-migrate.sh; records them in private.wya_migrations)
npm run web                       # dev server (Expo web)
npm run typecheck                 # tsc --noEmit — keep it at zero errors
npm run lint                      # no errors (older warnings remain)
npm test                          # parsers, receipt rows, money helpers
python3 -I supabase/tests/delete_account.py   # account deletion
python3 -I supabase/tests/atomic_create.py    # create/edit in one transaction
bash supabase/tests/db_migrate_guard.sh       # migration script on an empty local Postgres
python3 -I supabase/tests/ios/split_bill.py   # bill split on the iOS simulator
python3 -I supabase/tests/rls_check.py   # access-control tests against wya-dev
python3 -I supabase/tests/stress_pledges.py  # one event, 30 guests acting at once: pledges + album (needs supabase/seed_stress.sql)
python3 -I supabase/tests/phase8/run.py      # Phase 8 checks, one file per item (--only 8.3, --offline, --strict); lists open decisions
npm run deploy:web                # export → inject link-preview tags → eas deploy --prod
python3 -I scripts/make-brand-images.py  # regenerate og.png, apple-touch-icon.png and the app icon/splash in assets/

# Native (iOS needs Xcode 26.4+, Android needs Android Studio + SDK 36)
npx expo prebuild --clean -p ios     # regenerate ios/ from app.json (also -p android)
LANG=en_US.UTF-8 npx expo run:ios    # build + install + dev server (add --device for a phone, --configuration Release)
npx expo run:android                 # same for Android (--device, --variant release)
npx expo start --dev-client          # dev server only, for an already-installed dev build
```
CocoaPods crashes without a UTF-8 locale (hence `LANG=`). Install Watchman (`brew install watchman`), or Metro can silently stop noticing file changes.

`rls_check.py` logs in as the seed accounts and refuses to run against anything but `wya-dev`. It's safe to re-run: anything it changes, it restores or deletes. **Run it after every database change.**

The database tests need `WYA_TEST_PASSWORD` (see `.env.example`). Test scripts clear their own Activity items with `clear_test_notifications`.

---

## Conventions to keep

1. **Database changes = a new file in `supabase/migrations/`** (timestamp prefix, e.g. `20261011000000_name.sql`).
   - **Write migrations to be safe to re-run:** `if not exists`, `drop … if exists` before `create`, `on conflict do nothing`, `create or replace`.
   - Apply to `wya-dev` with the Supabase MCP `apply_migration` (its recorded versions don't match the file names, so `supabase db push` would try to re-run old files). Then add checks to `supabase/tests/rls_check.py` and run it.
   - **`lib/database.sql` is outdated**, kept for reference only. The migrations are the source of truth.
2. **Security model (don't loosen without a reason):**
   - Events are visible only to the **host** and people with an RSVP row (created by `accept_invite`). Signed-out visitors have no table rights at all, only `get_invite_preview` (never the address) and `get_collection_preview`. `rls_check.py` fails if a new table or function breaks this.
   - Declined guests are excluded from the address, photos and invite sharing. `profiles.phone` isn't selectable: select `PROFILE_COLUMNS`; your own number comes from `get_my_phone()`.
   - Supabase advisor warnings about `security definer` functions callable by signed-in users are expected: each checks the caller itself.
   - Policies that need to refer to other tables go through `private.*` helper functions (`is_event_host`, `is_event_guest`, `can_chat`, `shares_event_with`). They're `security definer` with `search_path = ''`, which avoids RLS loops between `events` and `rsvps`. The `private` schema isn't exposed by the API.
   - Anything that has to hide *columns* per viewer goes through a function, because RLS can't do that: `get_guest_list` (notes only for the host), `get_invite_code` (host always; guests only if `allow_guest_invites`), `get_my_chats`, `get_event_addresses` (never declined guests).
   - **`events.address` isn't selectable** (column grants). `select('*')` on events fails: select `EVENT_COLUMNS` and merge addresses with `withAddresses()` (`lib/events.ts`). A new `events` column needs adding to the grant (new migration) and to `EVENT_COLUMNS`.
   - Guests may update **only** `rsvps.status` and `additional_details` (column-level grant). `notifications` rows are written only by triggers; users can only update `read_at`.
   - RSVP status `requested` (Phase 8.1) means "asked to join, waiting for the host": **not a guest** (`is_event_guest`, `shares_event_with`, `get_event_addresses` and event-change notifications all exclude it). Anything new that treats "has an RSVP row" as access must exclude it too.
   - `chat_messages` has a `kind` (Phase 8.0). Clients insert **only** `text` / `image`, and only the columns `event_id, user_id, content, image_path, kind` (column grant: no `data`, no `created_at`). Cards (`poll`, `split`, `plan`) are posted by security-definer functions through `private.post_message`; wya's replies (`bot`) only through `post_bot_message`, which only the service role can call.
   - Storage: users write, update and delete only in their own folder (`avatars/<uid>/…`, `event-images/covers|venues/<uid>/…`). Buckets are public-read by URL; listing is limited to your own folder. `avatars` and `event-images` take images up to 5 MB.
3. **Design system, never raw hex values in screens:**
   - `constants/theme.ts` ("Poster, in the spotlight"): the app is quiet and neutral (near-black or near-white pages, solid cards, a text-coloured pill for the main action, sticker pink as the accent). Colour comes from each event's poster and its glow. Light and dark share every role name, shape, size and font.
   - Fonts: **Geist** (display and body), **Geist Mono** (dates, money, references), **Instrument Serif** italic (accent lines) via `@expo-google-fonts`; **Archivo Expanded** (poster titles) is bundled in `assets/fonts`. The website and `make-brand-images.py` still use Bricolage Grotesque.
   - Styles: `const useStyles = makeStyles((t) => ({ … }))` from `hooks/useTheme.tsx`, then `const styles = useStyles()` in the component. Use `theme.type.*`, `Space`, `Radius`, `Fonts`.
   - Use the kit in `components/ui/`: `Button`, `Card`, `Chip`, `Sticker`, `Poster`, `Avatar`, `TextField`, `Switch`, `Segmented`, `Sheet`, `ListRow`, `ListSection`, `Money`, `Screen` (centered column; pass `maxWidth={MAX_WIDE_CONTENT_WIDTH}` for desktop layouts), `TabScreen` (see 4), `IconButton` (round icon + badge), `EmptyState`, `PressableScale` (anything tappable: spring + haptic + web hover), `Confetti`, `Logo`.
   - **Home** (`app/(tabs)/home.tsx`): greeting and "Your week" header, Activity bell, the next-up poster, Needs you, filter chips and the event list. Open events (8.7) show "Time TBD"; split debts (8.3) open the pay page.
   - **Event themes** (`constants/eventThemes.ts`: sunset, violet, ocean, lime, peach, tomato, midnight) colour an event's poster, glow and RSVP and pay buttons. The names must match the `events.theme` check constraint.
4. **Responsive:** `useLayout().isWide` (≥ 1024px) switches to the desktop layouts: a floating top bar (`components/nav/AppTabBar.tsx`; wrap pages outside the tabs in `WithTopBar`), Home with a side column, and the wide event page. Phones keep one column and the floating bottom bar (Events · Chats · + · Photos · You).
   - **Tab pages use `components/ui/TabScreen.tsx`** (not `Screen` + `ScrollView`): on phones it keeps the header clear of the notch with a status-bar strip sized by `useTopInset()` (Dynamic Island tucks 6pt in, notch uses the inset, home-button phones add 8pt; use it for any full-screen page) and pads the end with `useTabBarSpace()` so the last item clears the floating bar. Never hard-code bottom padding for the bar. Pages pushed on top (Activity, edit) pass `withTabBar={false}`. On desktop it adds nothing.
   - The bar is absolutely positioned (the navigator reserves no space for it); its height and offset live in `hooks/useTabBarSpace.ts`.
5. **Cross-platform helpers:** `lib/alert.ts` (`showAlert`, `confirmAction`; `Alert.alert` does nothing on web), `lib/upload.ts` (reads bytes with `expo-file-system` on native and `fetch` on web; the type comes from the picked asset), `lib/haptics.ts` (no-op on web), `hooks/usePageTitle.ts` (browser tab titles).
6. **Voice:** sentence case, plain and friendly copy ("Plans that actually happen.", "Are you coming?", "I'm in"). Comments explain *why*, briefly.
7. **Native config lives in `app.json`** (plugins, permissions, icons, splash). `ios/` and `android/` are generated (`npx expo prebuild --clean`) and git-ignored. Brand images come from `scripts/make-brand-images.py`, so don't hand-edit PNGs.
8. **Text styles:** use `theme.type.*` for text. It carries the iOS text-clipping workaround (`TEXT_FIX`, React Native #58970).

---

## Code map

```
app/_layout.tsx            ThemeProvider → AuthProvider → UnreadProvider; auth redirects (returnTo support); root Stack
app/(auth)/                welcome, login, register, forgot (AuthShell); app/reset-password.tsx
app/(tabs)/                home · chats · create · photos · account   (+ custom tab bar in _layout)
app/(tabs)/photos.tsx      Photos tab: every album you can see (get_my_albums), mosaics, tap → event's Photos tab
app/activity.tsx           Activity, pushed from the bell on Events (no tab bar; Today / Earlier; Mark all read)
app/event/[id].tsx         event page: hero, RSVP card (confetti on "I'm in"), details, guest list, chat (?tab=chat)
app/event/edit/[id].tsx    edit + delete (shares components/EventForm.tsx with create)
app/invite/[code].tsx      public invite preview → sign up / sign in → accept_invite → event
components/                EventForm, GuestList (+ Asking to join), AuthShell, NeedsYou, InviteSettings, DeleteAccount, event/* (hero, chat, RSVP bar, host tools), dues/ConfirmPayments, nav/AppTabBar (phone bar + desktop top bar), ui/*
lib/errors.ts              friendlyError() / errorHint(): use them in catch blocks, never show a raw error
components/chat/          PollCard, SplitCard (8.3), PlanCard (8.9), ReceiptCard (8.18), SplitPeople (shared share rows): cards in the event chat
app/receipt/[id].tsx       itemised bill (8.18): payer checks the scanned lines; everyone ticks what they had and confirms; payer locks. Listed in the event's Bills tab (components/receipts/BillsTab), not the chat
app/dues.tsx               Your dues (8.18): who you owe / who owes you and why, every event (get_my_dues → components/dues/DuesPanel; also on top of Bills)
lib/billText.ts            typed bills: /bill command + the editor's paste box share this parser
components/receipts/       DraftEditor, ClaimView (8.18); lib/receipts.ts (types, upload, scan call), lib/demoReceipt.ts
components/OpenEventSlots "Find a time" on open events (8.7); InvitePeople (8.8: past people, circles, WhatsApp/SMS)
app/pay/[id].tsx           pay page for a debt: sign-in required; PayID, confirmed by the person being paid
app/collect/[id].tsx       a collection (stage 1.1): progress, people and states; join/pay/leave; organiser confirms, refunds, books; requests (Let in / Decline) and the share link (1.1b)
app/c/[code].tsx           a collection's link (1.1b): the booking page, signed out too; I'm in = a request; Report
components/collect/        CollectForm (the Collect money sheet), CollectCard (+ CollectProgress; event page and chat), PayIdCard
lib/collections.ts         collection types, RPC wrappers, useCollection (live), useMyCollections (Needs you)
lib/links.ts               webUrl(), whatsappUrl(), smsUrl() for hand-offs
components/ui/TabScreen    the shared tab page: notch strip, safe-area + floating-bar padding, keyboard
constants/                 theme.ts, eventThemes.ts
hooks/                     useAuth, useTheme (+makeStyles), useLayout, useUnread, usePageTitle, useTabBarSpace (bar height/offset/padding)
lib/                       supabase client (SecureStore session storage, GET-only retry), types, upload, alert, …
lib/commands.ts            slash commands: the registry (only what works) and the parser (8.2)
lib/realtime.ts            freshChannel(name): a uniquely named Realtime channel (use it for every subscription)
supabase/functions         delete-account and scan-receipt (deployed), plus _shared helpers
modules/receipt-ocr        iPhone receipt reading (Apple Vision)
lib/pledges.ts             pledge types and helpers: Obligation, cutoff maths, money formatting, status styles
lib/payments/              one file per payment provider (payid.ts) behind a PaymentProvider interface (types.ts, index.ts)
components/pledges/        GetPaidCard (PayID setup) and legacy pledge screens
hooks/useObligations.ts    my open and settled debts (get_my_obligations), reloads on focus
lib/album.ts               album types, shrink + upload (full 1600px + 400px thumb), signed links, delete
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
supabase/tests/phase8/     Phase 8 tests: run.py, one test_8_xx file per item, manual_checklist.md; test_s1_1_collections.py (--only S1.1)
lib/events.ts              EVENT_COLUMNS (every events column except address) + withAddresses()
components/ui/ImageLightbox full-screen swipeable images (venue photos, chat images)
ios/, android/             GENERATED by `npx expo prebuild` from app.json; git-ignored, never edit by hand
website/                   separate Next.js marketing site (waitlist, Vercel analytics). See website/README.md
```

**Seed accounts on wya-dev** (see `supabase/seed.sql`): `host@wya.test` (Hannah, hosts "Seed Dinner Party", invite code `seedinvite`), `guest@wya.test` (Gary, Going), `stranger@wya.test` (Sam, not invited), `joiner@wya.test` (Jo, accepts invites in tests). `newguest@` and `riley@` exist from manual testing.

---

## Legacy: pledges and the wallet

Switched off for the beta; do not build on them. The database enforces the switch. `obligations` is still the shared table for money owed, and payment references are `WYA-` + 6 hex characters. Run `stress_pledges.py` and `rls_check.py` one at a time.

## Database tests and secrets

- Confirm a migration is applied before trusting its checks: a missing column or function can make "can't do X" checks pass by accident. Use `h.refused()` in the Phase 8 tests, not `h.denied()`.
- `supabase/tests/phase8/run.py` imports every `test_*.py` in its folder and finds an item by its migration slug or function folder. Keep standalone scripts one level up.
- The contracts in `docs/PHASE8.md` are what the tests check: change both together.
- Server secrets go in **Supabase Edge Function secrets** or EAS credentials (table in `docs/PHASE8.md` §3). **Never** in `EXPO_PUBLIC_*`, `app.json`, migrations, tests or git. `.env` is local and git-ignored: it may hold your own dev secrets (see `.env.example`), never prefixed `EXPO_PUBLIC_`. A function with a missing secret answers 503 `not_configured`.

## Notes

- Universal links (invite links opening the iOS app) need an Apple Developer account.
- Per-event link previews need `web.output: "server"`; every link shows the same card today.
- `website/` still has the app's old look and the old deposit pitch (#142). It has its own `package.json` and no Supabase access.
- Known harmless web console warnings: `shadow*` and `pointerEvents` deprecation, from navigation libraries.

## Gotchas we hit (so you don't repeat them)

- Supabase auth triggers run with the auth service's `search_path`. **Always schema-qualify** (`public.profiles`) and set `search_path = ''` on `security definer` functions.
- In PL/pgSQL, `text[] || 'literal'` is a *malformed array literal*. Use `array_append`.
- Changing a function's `returns table (...)` columns needs `drop function` first (`create or replace` fails).
- PostgREST can only embed (`select('*, profile:profiles(*)')`) along a **foreign key to that table**. `chat_messages.user_id` and `rsvps.user_id` have extra FKs to `profiles` for this.
- The `single` web build ignores `app/+html.tsx`. Head tags are injected by `scripts/inject-web-meta.mjs` instead.
- On web, image-picker URIs are `blob:` URLs. Never take the file extension from the URI; `lib/upload.ts` uses the asset's `mimeType`.
- On web, a Reanimated `entering` animation goes invisible if the animated view's style changes mid-animation. Put layout styles (like a computed width) on a plain wrapper `View`.
- `.single()` returns a 406 error when there's no row. Use `.maybeSingle()` for "might not exist" reads.
- **Storage only deletes files you can also see** (the select policy applies to deletes). That's why the album's select policy always lets uploaders see their own files. Deleting rows from `storage.objects` in SQL is blocked (it would orphan the real files).
- Storage policies see every bucket's rows, so never cast a path segment straight to `uuid` in a policy. Use `private.album_event(name)`, which returns null instead of erroring.
- Realtime `DELETE` events can't be filtered by column, and only carry the primary key. `useAlbum` drops deleted photos by id.
- **Realtime channel names must be unique per subscription:** `supabase.channel(name)` hands back a still-registered channel with that name, and `removeChannel()` finishes later, so a quick re-subscribe threw "cannot add `postgres_changes` callbacks … after `subscribe()`". Always use `freshChannel()` from `lib/realtime.ts`.
- There's no SVG or text-masking library in the app. npm installs may be blocked in sandboxed sessions, so don't plan on adding one casually.
- **Testing in the browser pane:** while the pane reports `document.hidden`, CSS animations pause, so React Native Web `Modal`s never finish sliding/fading in or out, and screenshots can go stale. Use `zoom` captures (or nudge the viewport size) and check the DOM. On web the image picker opens its file input with a dispatched click event, which a test can intercept to supply files.
- **Fonts on phones:** text drawn before a font loads keeps the system font. `app/_layout.tsx` holds the splash until fonts load (phones only).
- **React Native #58970 (iOS):** a wrapped Text can have its last line clipped depending on where it sits in a long scroll. The workaround is `paddingBottom: 0.01` (`TEXT_FIX` in `constants/theme.ts`). Remove it once the upstream fix ships.
- **iOS 18.4 simulator + Xcode 27:** Supabase requests hang after a relaunch because of HTTP/3 (QUIC) caching. Test on the iOS 27 simulator; it's not an app bug.
- SDK 57 replaces the global `fetch` with `expo/fetch` on native (opt out with `EXPO_PUBLIC_USE_RN_FETCH=1`).
- Android dialogs (`Alert`) show at most 3 buttons; extra ones are silently dropped. Don't build 4-option alerts.
- The iOS date picker spinner fires `onValueChange` on every wheel move, so don't close it there. Close on Done (`components/EventForm.tsx`).
