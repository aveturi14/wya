# Code map and commands

Look things up here; the rules are in [`CLAUDE.md`](../CLAUDE.md). Update the line when you add, move or delete a file it names.

## Code map

```
src/app/_layout.tsx            ThemeProvider → AuthProvider → UnreadProvider; auth redirects (returnTo support); root Stack
src/app/(auth)/                login is also the first screen (welcome re-exports it, #426): one question per page (#433), 8 boxes (src/components/auth/CodeBoxes, shared with the invite; the eighth digit signs in), "Use a password instead", remembers the last email on this device; register redirects to it; forgot (AuthShell: on phones one question a page with the button at the foot; on laptops words left, one card right); src/app/reset-password.tsx
src/app/(tabs)/account.tsx     You (J11): PayID first, Albums, Your groups, Activity, Appearance, reminders, Password (emailed code first: secure password change), Sign out, Delete
src/app/(tabs)/                home · chats · create · money · photos · account   (+ custom tab bar in _layout)
src/app/(tabs)/money.tsx       Money tab (J8): two totals (each direction in full), Needs you, then one netted row per person; src/app/money/[id].tsx is one person (src/components/money/*, src/lib/dues.ts, get_my_dues)
src/app/(tabs)/photos.tsx      albums (J12): a pushed page called Albums on phones, the Photos tab on desktop (get_my_albums); tap → the event's Photos tab
src/app/(tabs)/chats.tsx       Chats (J12): the list; on desktop the open chat sits beside it (src/components/chat/ChatPane)
src/app/events.tsx             All events (#392), pushed from Home: Upcoming · Hosting · Invites · Past; src/hooks/useMyEvents is the shared loader
src/app/activity.tsx           Activity, pushed from the bell on Events (no tab bar; Today / Earlier; Mark all read)
src/app/event/[id].tsx         event page (J4, laid out again in #394): a thin shell over src/hooks/useEventPage (loading, roles, who can chat); src/components/event/ has the header (EventPoster), the phone's rows and full pages (EventRows, FullPage, FloatingButton) and DetailsTab, ChatTab, MoneyTab, PhotosTab; src/hooks/useEventChat is the chat, shared with ChatPane
src/app/event/edit/[id].tsx    edit the details (shares src/components/EventForm.tsx with create); J5 adds src/app/event/manage/[id].tsx: limits, link settings, approval, delete
src/app/invite/[code].tsx      public invite (J2, laid out again in #434): answer first, then email code → accept_invite → saved answer → event (welcome once); Can't go on an approval link joins nothing
src/components/                EventForm, GuestList (+ Asking to join), AuthShell, NeedsYou, DeleteAccount, event/* (tabs, poster, RSVP bar, host tools), dues/ConfirmPayments, nav/AppTabBar (phone bar + desktop top bar), ui/*
src/lib/errors.ts              friendlyError() / errorHint(): use them in catch blocks, never show a raw error
src/components/chat/           PollCard, SplitCard (8.3), ReceiptCard (8.18), SplitPeople (shared share rows): cards in the event chat; ChatPane (desktop), LiveIn (new messages fade in). Old plan messages show "Update wya to see this message"
src/components/auth/           useEmailCode, useStepFade (email ↔ code crossfade), AskName (asks once for a name after the email code, #373), CodeBoxes, Answers (the changing line under "wya.", #433)
src/app/receipt/[id].tsx       itemised bill (8.18): payer checks the lines (scanned on iPhone, typed elsewhere); everyone ticks what they had and confirms; payer locks. Listed in the event's Money page (src/components/event/MoneyTab, which shows src/components/receipts/BillsTab), not the chat
src/app/dues.tsx               old link: redirects to the Money tab (sign-in first when signed out)
src/lib/billText.ts            typed bills: /bill command + the editor's paste box share this parser
src/components/receipts/       DraftEditor, ClaimView (8.18); src/lib/receipts.ts (types, upload), src/lib/demoReceipt.ts
src/components/OpenEventSlots "Find a time" on open events (8.7); InvitePeople (8.8, J6: past people, circles, WhatsApp/SMS, one invite_people call)
src/components/create/         J6: DayTimeField (the shared calendar), PosterCrossfade (M15), ItsLive (after publishing: the plain event header, share tiles)
src/components/LinkParts.tsx   the link pages' shared pieces (#434): SenderLine, EventPhoto, EventMini, LinkColumns (laptop), QuietLink
src/components/EmailCodeSignIn the sign-in pop-up of the invite and the money link
src/components/invite/         J2: InviteView (answer first), SaveAnswerSheet (name, email, code), PopSticker; J3: DeclineSheet (G5) and Declined (G6); src/components/auth/useEmailCode is the shared email-code logic
src/components/home/           NextUp, EventRow, AlbumsRow, rise (M9 entrances); src/hooks/useMyAlbums is the one get_my_albums + signing hook (Home and Photos)
src/app/pay/[id].tsx           pay page for a debt: sign-in required; PayID, confirmed by the person being paid
src/app/collect/[id].tsx       a collection (stage 1.1): progress, people and states; join/pay/leave; organiser confirms, answers refunds, books; requests (Let in / Decline) and the share link (1.1b)
src/app/c/[code].tsx           a collection's link (1.1b; laid out again in #435 with the event photo): the booking page, signed out too; I'm in = a request; Report
src/components/collect/        CollectCard (+ CollectProgress; event page and chat), PayIdCard, AnswerRefundSheet (#98)
src/components/money/          J10: AskSheet is the one "Ask for money" sheet (before = a collection; after = a receipt or an even split; /split, /bill and Manage open it filled in), AskPeople, useStartReceipt; also the Money tab's lists (J8)
src/lib/collections.ts         collection types, RPC wrappers, useCollection (live), useMyCollections (Needs you)
src/lib/links.ts               webUrl(), whatsappUrl(), smsUrl(); src/lib/inviteHandOff.ts is the one WhatsApp / Text / Copy link hand-off
src/components/ui/TabScreen    the shared tab page: notch strip, safe-area + floating-bar padding, keyboard
src/constants/                 theme.ts, eventThemes.ts, motion.ts (shared timings; see docs/redesign/MOTION.md)
src/hooks/                     useAuth, useTheme (+makeStyles), useLayout, useUnread, usePageTitle, useTabBarSpace (bar height/offset/padding)
src/lib/                       supabase client (SecureStore session storage, GET-only retry), types, upload, alert, …
src/lib/database.types.ts      GENERATED from the migrations (`supabase gen types`); the client is createClient<Database>. Never edit by hand; CI fails if stale
scripts/check-contract.mjs what types can't see: column grants (events.address, profiles.phone), callability, hints (CI, after the database tests)
tests/components/          Jest component tests (support/ has fixtures, query stand-in, sheet, screens); tests/e2e/ Playwright journeys
src/lib/commands.ts            slash commands: the registry (only what works) and the parser (8.2)
src/lib/realtime.ts            freshChannel(name): a uniquely named Realtime channel (use it for every subscription)
src/lib/crashReports.ts        what a Sentry report may carry; startCrashReports.tsx starts it, only when EXPO_PUBLIC_SENTRY_DSN is set (#56)
supabase/functions         delete-account and send-code (emailed sign-in codes, with limits) (deployed), send-emails (the email queue's sender, switched off), auth-email (Auth's Send Email hook, off until switched on), plus _shared helpers
modules/receipt-ocr        iPhone receipt reading (Apple Vision)
src/lib/pledges.ts             the Obligation type, open/awaiting checks and formatMoney
src/lib/payments/              one file per payment provider (payid.ts) behind a PaymentProvider interface (types.ts, index.ts)
src/components/dues/           PayCard, GetPaidCard (PayID setup), PayStatus, ConfirmPayments
src/hooks/useObligations.ts    my open and settled debts (get_my_obligations), reloads on focus
src/lib/album.ts               album types, shrink + upload (full 2560px + 720px thumb), signed links, delete
src/lib/savePhoto(.native).ts  Save: browser download on web, photo library on phones (expo-media-library)
src/components/album/          AlbumTab (Photos tab), PhotoGrid, PhotoViewer (full-screen, swipe)
src/hooks/useAlbum.ts          get_album + signed links; live inserts/deletes while the tab is open
src/hooks/useSafety.ts         hidden people, my reports and who's removed from chat or photos, with report, hide and remove (#565)
src/components/safety/         SafetySheet (••• menu and report), CoveredLine (hidden or reported message), actions (hide and remove, with their questions)
src/components/ui/ListSection  collapsible list card that scrolls inside itself, with a full-screen mode (guest lists, Who came?, Pledges)
supabase/migrations/       schema source of truth (apply in order)
supabase/seed.sql          dev-only seed data + test accounts (password is in the file's header comment)
supabase/tests/rls_check.py access-control test suite
supabase/tests/stress_pledges.py  30-guest concurrent pledge + album test (seed: supabase/seed_stress.sql, stress01–30@wya.test)
scripts/                   inject-web-meta.mjs (link previews), make-brand-images.py (og.png, icon), start-stack.sh (starts the database for test-db.sh and CI; retries runner problems only)
public/                    og.png, apple-touch-icon.png (copied into the web build)
docs/PHASE8.md             delivery spec, contracts and decisions
docs/BUDGET.md             what each service allows for free, what wya limits, and what happens at each limit
docs/flows/                every user path as Mermaid diagrams, with error IDs (INV-E8…) and test coverage tables; skills to install: its README
supabase/tests/phase8/     Phase 8 tests: run.py, one test_8_xx file per item, manual_checklist.md; test_s1_1_collections.py (--only S1.1)
src/lib/events.ts              EVENT_COLUMNS (every events column except address) + withAddresses() + isEventOver() + isAnswerFixed()
src/components/ui/ImageLightbox full-screen swipeable images (venue photos, chat images)
ios/, android/             GENERATED by `npx expo prebuild` from app.json; git-ignored, never edit by hand
website/                   separate Next.js marketing site (waitlist, Vercel analytics). See website/README.md
```

**Seed accounts on wya-dev** (see `supabase/seed.sql`): `host@wya.test` (Hannah, hosts "Seed Dinner Party", invite code `seedinvite`), `guest@wya.test` (Gary, Going), `stranger@wya.test` (Sam, not invited), `joiner@wya.test` (Jo, accepts invites in tests). `newguest@` and `riley@` exist from manual testing.

## Every command

```bash
npm run dev                       # everything: packages, new migrations, then the web app (scripts/dev.sh)
npm run db:status                 # which migrations wya-dev has / is missing (needs SUPABASE_DB_URL in .env)
npm run db:migrate                # apply the missing ones (scripts/db-migrate.sh; records them in private.wya_migrations)
npm run web                       # dev server (Expo web)
npm run typecheck                 # tsc --noEmit — keep it at zero errors
supabase gen types typescript --local --schema public > src/lib/database.types.ts  # after a migration, on a local stack with every migration (CI fails if it's stale)
npm run lint                      # no errors (older warnings remain)
npm test                          # parsers, receipt rows, money helpers
npm run test:components           # component tests (Jest, jest-expo) with coverage and a floor in jest.config.js
npm run test:unit:lcov && npm run coverage:changed  # unit coverage with a floor, then changed-code coverage; CI reports it (target 85%, enforced once #190's suites exist)
python3 -I supabase/tests/delete_account.py   # account deletion
python3 -I supabase/tests/atomic_create.py    # create/edit in one transaction
python3 -I supabase/tests/code_only_account.py  # a code-only guest: PayID, export, delete (local stack only)
python3 -I supabase/tests/email_queue.py        # email outbox rules and opt-out (local stack + service key only)
python3 -I supabase/tests/email_timer.py        # the email cron job (local stack only; use scripts/test-db.sh)
python3 -I supabase/tests/event_delete_money.py # an event with money can't be deleted, and a removed guest's money stays (local stack only)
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
# A simulator build on local data (no dev server): see docs/TESTING.md, "Trying the app with local data"
```
CocoaPods crashes without a UTF-8 locale (hence `LANG=`). Install Watchman (`brew install watchman`), or Metro can silently stop noticing file changes.

## Legacy

Pledges and the wallet are switched off in the database. Run `stress_pledges.py` and `rls_check.py` one at a time.
