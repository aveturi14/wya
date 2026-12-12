# Motion

**Status: proposed for the redesign, not yet signed off by the owner.** Build jobs can use it; anything marked *new* should be shown to the owner (a screen recording in the PR is enough) before merging. See every moment live in [motion.html](motion.html).

## Principles

1. **Motion explains, it doesn't decorate.** Something moves because it changed state (an answer saved, a sheet opened, a debt settled), never to fill a screen.
2. **One rhythm.** Use the tokens in `constants/motion.ts` (`Motion.fast` 150, `base` 220, `slow` 320 ms; `press`/`release` springs; `stagger` 50). Don't invent new durations in screens; add a token if you truly need one.
3. **Touch-driven things spring, everything else eases.** Presses, sheets and drags use springs. Fades and size changes use timing: ease-out to enter, ease-in to leave, exits at about two thirds of the entrance (`fast` for a `base` entrance).
4. **Celebrate the event, never the money.** Confetti and stickers are for joining things. Money settles quietly: a check, a haptic, no confetti, and amounts never count up or bounce. People must trust the numbers.
5. **Calm screens stay calm.** Home, Money, lists and settings move only for press feedback, first-load entrances and real changes. The poster is the only thing allowed to breathe.
6. **Reduce Motion is respected everywhere.** Reanimated skips springs and timings when Reduce Motion is on; looping or decorative effects must check `useReducedMotion()` themselves (as `Confetti` and `Sheet` already do). With Reduce Motion: no confetti, no breathing glow, no sticker wobble or pop; transitions become a `fast` crossfade.
7. **Fast on old phones and on the web.** Animate only `transform` and `opacity` (plus width on progress bars). No blur or shadow animation, no layout-heavy effects on long lists. Keep the Reanimated web gotcha in mind: layout styles go on a plain wrapper `View`, not on the animated one (CLAUDE.md).

## Moments

| # | Moment | Where | Motion | Status |
|---|---|---|---|---|
| M1 | Press | Every tappable (`PressableScale`) | Scale to 0.97 on `Motion.press`, back on `Motion.release`; web hover lightens | Exists, keep |
| M2 | Sheet in / out | All sheets (`Sheet`) | Page dims to the scrim over `base`; sheet springs up (damping 22, stiffness 220, no overshoot); leaves with ease-in over `base`, scrim over `fast`. Drag down to close | Exists, keep |
| M3 | Saying yes | Invite → code → event (G1–G4) | After the code is confirmed: the three answer buttons collapse into the "You're in" status line (height and opacity, `base`, ease-out); confetti burst (existing); "see you there!" sticker pops in 150 ms later (scale 0.6 → 1 and rotate −12° → −6°, spring damping 12, stiffness 260); the locked address line crossfades to the address and slides up 8pt (`base`). Success haptic once | *New* (confetti exists) |
| M4 | Saying no | G5 → G6 | Sheet closes; the confirmation card fades in and rises 8pt (`base`). No confetti, no sticker, light haptic | *New* |
| M5 | Changing an answer | "Change" on the status line | Status line expands back into the three buttons (reverse of M3, `fast`) | *New* |
| M6 | Poster breathing | Colour posters on full-bleed pages and Home's next-up card | The corner glow breathes on `Motion.glowBreathe` (7 s, sine). **Not on photo posters** (their blur is still) | Exists, limit to colour posters |
| M7 | Sticker arrival | Invite ("Hana invited you"), It's live | Pops in once on load (as in M3). The occasional wobble (`stickerWobble`) only while the screen is idle, at most every 3.2 s, and never on Home or lists | Pop is *new*; wobble exists |
| M8 | Into an event's tabs | Details → Chat / Money / Photos | The tab pill slides to the new tab (spring, `Motion.release`). The full-bleed header crossfades into the plain title bar over `base` (no colour animates, no poster shrinks into the bar: decision 7). Content crossfades | *New* |
| M9 | List entrances | Home rows, Chats, Money people, Who's coming, Activity | First load only: each row fades in and rises 6pt, `stagger` 50 ms, capped at 6 rows (rows after the sixth appear with the sixth). Never on pull-to-refresh, tab return or live updates | Token exists; apply consistently |
| M10 | Live updates | A new chat message, a new guest, a new photo | New item fades in and rises 8pt (`fast`). Removed items fade out (`fast`). Nothing else on the screen moves except the gap closing | *New* |
| M11 | Progress | "5 of 6 paid" bars, Who's coming bar | Width grows from 0 on first appearance (`slow`, ease-out); later changes animate between values (`base`) | *New* |
| M12 | Money changes | Totals, person amounts | Old value fades out, new fades in (`fast`). **Never count up, never bounce, never flash red or green** | *New* |
| M13 | Payment confirmed | "Yes, it's in" (M4 screen), the payer's view when confirmed | Sheet closes; the row's status changes to settled with a check that draws its stroke (`slow`) and a success haptic. No confetti | *New* |
| M14 | It's live | Create → H3 | Create's preview card grows into the full-bleed field (`slow`, ease-out) where the platform supports a shared transition; otherwise a `base` crossfade. Then the sticker pops (M7) and the three share tiles enter with `stagger` | *New* |
| M15 | Create step 2 | H1 → H2 | Picking a colour swatch crossfades the preview poster's colours (`base`); the swatch ring springs. The title fits itself to width live as you type (no animation on each keystroke) | *New* |
| M16 | Photo viewer | Album grid / Photos tab → viewer (A2) | Opens by scaling up from the tapped thumbnail (`base`, ease-out) over a black scrim that fades in; swipe between photos with the finger; drag down to close (scrim fades with the distance, springs back if released early) | *New* |
| M17 | Desktop hover | Cards, rows, buttons on laptop | Rows and cards lift 1px with a slightly deeper shadow (`fast`); buttons lighten. The answer card on the right stays still (it's sticky, it never moves on hover) | *New* |
| M18 | Code entry | G3, S1 | Digits fill left to right with no animation; a wrong code shakes the row once (3 × 6pt, `fast`) with an error haptic, then clears | *New* |

## Haptics

Use `lib/haptics.ts` (a no-op on the web). Light: answer buttons, swatches, tab changes. Success: I'm in saved (M3), payment confirmed (M13). Error: wrong code (M18). Nothing else: haptics lose meaning when they fire on every tap.

## Checking motion in a PR

- Record the moment on a phone or the simulator and attach it (a short screen recording).
- Turn on Reduce Motion (iOS Settings → Accessibility → Motion) and check the same flow: no confetti, no wobble, no breathing, crossfades only.
- On the web, check the browser pane gotcha: while a tab is hidden, CSS animations pause and React Native Web modals can look stuck (CLAUDE.md). Take `zoom` captures instead of trusting a stale screenshot.
