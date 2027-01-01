@AGENTS.md

# wya: technical notes for Claude

Scope and working rules are in `AGENTS.md`, imported above. This file is the rules for writing code here and what has bitten us. Every folder, file and command: [`docs/CODE_MAP.md`](docs/CODE_MAP.md).

## Stack

- **Expo SDK 57** (React Native 0.86, React 19, Expo Router, TypeScript). **Read the versioned docs at https://docs.expo.dev/versions/v57.0.0/ before using any Expo API.**
- **Supabase**: Postgres with row-level security, Auth (email code, or password), Storage, Realtime. There is no other server.
- **App code is in `src/`** (`app` routes, `components`, `hooks`, `lib`, `constants`); `@/` means `src/`, except `@/modules/` and `@/tests/`. The rest of the top level is `supabase/` (the backend), `tests/`, `modules/` (receipt reading on iPhone), `website/` (a separate marketing site), `scripts/`, `docs/` and config.
- **Web is a first-class target** (`web.output: "single"`): most guests first meet wya through an invite link in a browser.
- **iPhone reads receipts on the phone** (`modules/receipt-ocr`, parsed by `src/lib/receiptRows.ts`). On the web a bill is typed or pasted (#139).

## Environments

| | Staging | Production |
|---|---|---|
| Supabase | `wya-dev` (`gvfcjxldokhodgnmmqar`) | `wya-production` (`eokxtknzdymxzqfwmbuh`) |
| Web | `wya--staging.expo.app` | `wya.expo.app` |
| App deploys on | a merge to `main` | a `v*` tag |
| Migrations | **by hand** after the merge, with the owner's OK (Supabase MCP `apply_migration`), until `STAGING_DB_URL` is set (#167) | by the tag |

- `delete-account`, `send-code`, `send-emails` (switched off, #100) and `auth-email` (off until its hook is switched on, #541) deploy with the app. `verify_jwt = false` for the last three is pinned in `supabase/config.toml`.
- The pledge switch and wallet test mode are on in `wya-dev` only, so old tests keep running. Both must stay off in production.
- No reminder emails are sent yet (#100). Sign-in codes go out through the shared wya Gmail (#154).
- Crash reports go to Sentry only where `EXPO_PUBLIC_SENTRY_DSN` is set (#56); what may leave is in `src/lib/crashReports.ts`.
- `.env` is git-ignored: copy `.env.example`.

## Commands

```bash
npm run web             # the web app, nothing else
npm run dev             # packages, NEW MIGRATIONS APPLIED TO wya-dev, then the web app
npm run typecheck       # keep at zero errors
npm run lint            # no errors (older warnings remain)
npm test                # unit tests (Node 22.18+)
npm run test:components # component tests, with a coverage floor
npm run test:e2e        # web tests; needs Docker and the stack lock (docs/agents/PARALLEL.md)
bash scripts/test-db.sh # database tests; same
```

---

## Conventions to keep

1. **Database changes are new migration files, with checks in `rls_check.py`.** How to write, apply and test them: `supabase/CLAUDE.md`. The migrations are the source of truth. The client is typed from them: regenerate `src/lib/database.types.ts` (command above) in the same PR, never edit it by hand.
2. **Security model (don't loosen without a reason):**
   - Events are visible only to the **host** and people with an RSVP row (created by `accept_invite`). Signed-out visitors have no table rights at all, only `get_invite_preview`, `_v2` and `_v3` (never the address; v2 adds the public `invite_note` while the link is open; v3 adds a live deposit's amount and date, #432), `get_collection_preview` (with the event's photo, unless the collection is standalone), and `decline_invite` (J3: Can't go without an account; writes a `link_declines` row only the host reads through `get_guest_list`, rate-limited and capped per link, refused for anyone already on the event). `rls_check.py` fails if a new table or function breaks this.
   - Declined guests are excluded from the address, photos and invite sharing. `profiles.phone` isn't selectable: select `PROFILE_COLUMNS`; your own number comes from `get_my_phone()`.
   - Supabase advisor warnings about `security definer` functions callable by signed-in users are expected: each checks the caller itself.
   - Policies that need to refer to other tables go through `private.*` helper functions (`is_event_host`, `is_event_guest`, `can_chat`, `shares_event_with`). They're `security definer` with `search_path = ''`, which avoids RLS loops between `events` and `rsvps`. The `private` schema isn't exposed by the API.
   - Anything that has to hide *columns* per viewer goes through a function, because RLS can't do that: `get_guest_list` (notes only for the host), `get_invite_code` (host always; guests only if `allow_guest_invites`), `get_my_chats`, `get_event_addresses` (never declined guests).
   - **`events.address` isn't selectable** (column grants). `select('*')` on events fails: select `EVENT_COLUMNS` and merge addresses with `withAddresses()` (`src/lib/events.ts`). A new `events` column needs adding to the grant (new migration) and to `EVENT_COLUMNS`.
   - Guests may update **only** `rsvps.status` and `additional_details` (column-level grant). `notifications` rows are written only by triggers; users can only update `read_at`.
   - RSVP status `requested` (Phase 8.1) means "asked to join, waiting for the host": **not a guest** (`is_event_guest`, `shares_event_with`, `get_event_addresses` and event-change notifications all exclude it). Anything new that treats "has an RSVP row" as access must exclude it too.
   - `chat_messages` has a `kind` (Phase 8.0). Clients insert **only** `text` / `image`, and only the columns `event_id, user_id, content, image_path, kind` (column grant: no `data`, no `created_at`). Cards (`poll`, `split`, `plan`) are posted by security-definer functions through `private.post_message`; wya's replies (`bot`) only through `post_bot_message`, which only the service role can call.
   - **Payment history** (`obligation_events`): written only by the `obligation_event_log` trigger on `obligations` (reported / confirmed / disputed / refund_requested / refund_refused / refunded, with who and when). The debt's guest and host can read it; nobody writes it directly. It outlives a deleted account.
   - **An event can't be deleted while money is on it, or if any payment on it was ever disputed, even once everything is cancelled** (`events_block_delete_with_money`: owed, excuse_pending, paid or disputed debts, or a `disputed` row in `obligation_events`, refuse the delete; test mode plus a `@wya.test` host is exempt). The edit screen asks `event_delete_block` first for the message; `delete_event` then deletes atomically before returning album files for cleanup. Private deleted-album ownership keeps the former host's storage permission after the event is gone. Deleted event identifiers stay reserved even after the former host account is removed.
   - **Email queue** (`private.email_outbox`, filled by the `notifications_enqueue_email` trigger): `claim_emails` and `mark_email` are callable by the service role only. Rules, caps (3 per person per hour, 5 attempts) and opt-out (`profiles.email_reminders`) live in the database. **Nothing sends yet**: the sender needs a credential (#100, #154).
   - Storage: users write, update and delete only in their own folder (`avatars/<uid>/…`, `event-images/covers|venues/<uid>/…`). Buckets are public-read by URL; listing is limited to your own folder. `avatars` and `event-images` take images up to 5 MB.
3. **Design system, never raw hex values in screens.** Decisions, rules and motion are in `docs/redesign/README.md` and `MOTION.md`; the event page, Home, and sign-in and links each have a spec beside them. Read the one for the screen you're changing.
   - The app is quiet and neutral: near-black or near-white pages, solid cards, one text-coloured pill for the main action, pink as the accent. No colour headers, blurred backdrops or posters behind pages.
   - Fonts: **Geist** (display and body), **Geist Mono** (dates, money, references), **Instrument Serif** italic (accent lines) via `@expo-google-fonts`; **Archivo Expanded** (poster titles) is bundled in `assets/fonts`. The logo is "wya." in Geist everywhere (#440).
   - Styles: `const useStyles = makeStyles((t) => ({ … }))` from `src/hooks/useTheme.tsx`, then `const styles = useStyles()` in the component. Use `theme.type.*`, `Space`, `Radius`, `Fonts`.
   - Use the kit in `src/components/ui/`: `Button`, `Card`, `Chip`, `Sticker`, `Poster`, `Avatar`, `TextField`, `Switch`, `Segmented`, `Sheet`, `ListRow`, `ListSection`, `Money`, `Screen` (centered column; pass `maxWidth={MAX_WIDE_CONTENT_WIDTH}` for desktop layouts), `TabScreen` (see 4), `IconButton` (round icon + badge), `EmptyState`, `PressableScale` (anything tappable: spring + haptic + web hover), `Confetti`, `Logo`.
   - **Also there:** `TitleBar` (plain bar inside an event), `StatusLine`, `AnswerButtons`, `ActionTiles`, `AnswerCounts`, `EventThumb`, `AmountTotal`, `DayPicker` (the one calendar, rule 12) and `GlassPill`.
   - **Event colour:** `eventLead(theme)` (`src/constants/eventThemes.ts`) gives `{ lead, side, ink }`; text sits only on `lead`. Glass colours are `colors.glassFill` / `glassRing`; hover dim is `HOVER_DIM` (`PressableScale`). Contrast maths: `src/lib/contrast.ts`.
   - **Event themes** (`src/constants/eventThemes.ts`: sunset, violet, ocean, lime, peach, tomato, midnight) colour an event's thumbnails and poster previews, and its RSVP and pay buttons. The names must match the `events.theme` check constraint.
   - **Motion and haptics:** every duration and spring comes from `src/constants/motion.ts` (add a token, never a local number). Haptics only on answer buttons, swatches and tab changes: pass `haptic={false}` to `PressableScale` elsewhere. Reanimated skips animations under Reduce Motion on its own.
4. **Responsive:** `useLayout().isWide` (≥ 1024px) switches to the desktop layouts: a floating top bar (`src/components/nav/AppTabBar.tsx`; wrap pages outside the tabs in `WithTopBar`), Home with a side column, and the wide event page (its own top bar, `EventTopBar` in the same file). Phones keep one column and the floating bottom bar (Events · Chats · + · Money · You); the desktop top bar is Events · Chats · Money · Photos · Activity. Photos is reached on phones from Home (the Albums row) and You (Albums).
   - **Tab pages use `src/components/ui/TabScreen.tsx`** (not `Screen` + `ScrollView`): on phones it keeps the header clear of the notch with a status-bar strip sized by `useTopInset()` (Dynamic Island tucks 6pt in, notch uses the inset, home-button phones add 8pt; use it for any full-screen page) and pads the end with `useTabBarSpace()` so the last item clears the floating bar. Never hard-code bottom padding for the bar. Pages pushed on top (Activity, edit) pass `withTabBar={false}`. On desktop it adds nothing.
   - The bar is absolutely positioned (the navigator reserves no space for it); its height and offset live in `src/hooks/useTabBarSpace.ts`. It slides away when a tab page scrolls down and back on the way up (#393): `TabScreen` reports, the bar reads, the rule is `barHiddenAfter` in the same file.
5. **Cross-platform helpers:** `src/lib/alert.ts` (`showAlert`, `confirmAction`; `Alert.alert` does nothing on web), `src/lib/upload.ts` (reads bytes with `expo-file-system` on native and `fetch` on web; the type comes from the picked asset), `src/lib/haptics.ts` (no-op on web), `src/hooks/usePageTitle.ts` (browser tab titles).
6. **Voice:** sentence case, plain and friendly copy ("Plans that actually happen.", "Are you coming?", "I'm in"). Comments explain *why*, briefly.
7. **Native config lives in `app.json`** (plugins, permissions, icons, splash). `ios/` and `android/` are generated (`npx expo prebuild --clean`) and git-ignored. Brand images come from `scripts/make-brand-images.py`, so don't hand-edit PNGs.
8. **Text styles:** use `theme.type.*` for text. It carries the iOS text-clipping workaround (`TEXT_FIX`, React Native #58970).
9. **Reads go through hooks.** When you touch a screen that calls `supabase` directly, move the read into a typed hook like `useAlbum` or `useObligations`. Don't do it as a separate rewrite.

## Secrets

Server secrets go in **Supabase Edge Function secrets** or EAS credentials, **never** in `EXPO_PUBLIC_*`, `app.json`, migrations, tests or git. Details: `supabase/CLAUDE.md`.

## Switched off: pledges and the wallet

Do not build on them. The database enforces the switch. `obligations` is still the shared table for money owed, and payment references are `WYA-` + 6 hex characters.

## Gotchas we hit

Database and Storage: `supabase/CLAUDE.md`. Tests and the local stack: `docs/TESTING.md`.

- PostgREST can only embed (`select('*, profile:profiles(*)')`) along a **foreign key to that table**. `chat_messages.user_id` and `rsvps.user_id` have extra FKs to `profiles` for this.
- The `single` web build ignores `src/app/+html.tsx`. Head tags are injected by `scripts/inject-web-meta.mjs` instead.
- On web, image-picker URIs are `blob:` URLs. Never take the file extension from the URI; `src/lib/upload.ts` uses the asset's `mimeType`.
- On web, a Reanimated `entering` animation goes invisible if the animated view's style changes mid-animation. Put layout styles (like a computed width) on a plain wrapper `View`.
- `.single()` returns a 406 error when there's no row. Use `.maybeSingle()` for "might not exist" reads.
- Realtime `DELETE` events can't be filtered by column, and only carry the primary key. `useAlbum` drops deleted photos by id.
- **Realtime channel names must be unique per subscription:** `supabase.channel(name)` hands back a still-registered channel with that name, and `removeChannel()` finishes later, so a quick re-subscribe threw "cannot add `postgres_changes` callbacks … after `subscribe()`". Always use `freshChannel()` from `src/lib/realtime.ts`.
- Reanimated shared values: use `.get()` / `.set()`, not `.value` (the React Compiler lint flags `.value` in render and effects).
- **Turning off iOS swipe-back from inside a screen:** `/event` is a stack inside the root stack, and the swipe belongs to the outer one when the event is its first screen. Call `navigation.setOptions` on the screen and on `getParent()`; `<Stack.Screen options>` alone did nothing.
- **Gestures on web:** a Pan's `onEnd` may not fire, so settle in `onFinalize` (with a "was dragging" flag); letting go after a drag also fires `onPress` on the Pressable under it, so ignore taps right after a drag.
- **Keyboard focus on web:** `focusable` is ignored, pass `tabIndex` (roving focus in `DayPicker`); changing a `key` remounts the subtree and drops focus, so animate instead of re-keying.
- There's no SVG or text-masking library in the app. npm installs may be blocked in sandboxed sessions, so don't plan on adding one casually.
- **Never add `Prefer: return=representation` to an `events` write** (not even a delete): `events` has column grants, so asking for the whole row fails with 42501. Select `EVENT_COLUMNS` instead.
- **Migrations applied through the Supabase MCP aren't recorded in `private.wya_migrations`**, so `npm run db:status` may list them as missing. `npm run db:migrate` re-applies them safely.
- **Typed RPC arguments:** leave an optional argument out (`?? undefined`) instead of sending `null`; the generated types only allow that for arguments with a default. Cast rows to the app's own types once, where they're read.
- **Amounts:** `parseCents` (`src/lib/receipts.ts`) is the one parser for typed money: "1,234.50" is thousands, "12,50" is a decimal comma, anything else with a comma is refused. AskSheet uses it too. Pasted bill text (`src/lib/billText.ts`) splits items on commas, so it has its own.
- **Secure password change** is on in `supabase/config.toml`; the hosted projects need it switched on in the dashboard by the owner (#362), or `updateUser({ password })` works without the emailed code.
- **`theme.type.poster` sets no colour:** text using it is black (invisible in dark) unless the style or the caller gives one (#391).
- **`launchCameraAsync` never asks for permission:** call `requestCameraPermissionsAsync()` first (#389).
- **A stale `ios/` folder** can lack newer permission texts, and the app then crashes instead of asking. After an `app.json` permission or plugin change, `npx expo prebuild --clean`.
- **Fonts on phones:** text drawn before a font loads keeps the system font. `src/app/_layout.tsx` holds the splash until fonts load (phones only).
- **React Native #58970 (iOS):** a wrapped Text can have its last line clipped depending on where it sits in a long scroll. The workaround is `paddingBottom: 0.01` (`TEXT_FIX` in `src/constants/theme.ts`). Remove it once the upstream fix ships.
- **iOS 18.4 simulator + Xcode 27:** Supabase requests hang after a relaunch because of HTTP/3 (QUIC) caching. Test on the iOS 27 simulator; it's not an app bug.
- SDK 57 replaces the global `fetch` with `expo/fetch` on native (opt out with `EXPO_PUBLIC_USE_RN_FETCH=1`).
- Android dialogs (`Alert`) show at most 3 buttons; extra ones are silently dropped. Don't build 4-option alerts.
- The iOS date picker spinner fires `onValueChange` on every wheel move, so don't close it there. Close on Done (`src/components/EventForm.tsx`).
- Every shared link shows the same preview card: per-event previews need `web.output: "server"`. Links that open the iOS app need the Apple Developer account.
- Harmless web console warnings: `shadow*` and `pointerEvents` deprecation, from navigation libraries.
