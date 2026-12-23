# Motion

**The owner signed off the full redesign motion spec on 12 December 2026.** The table records the approved behaviour and its implementation status. Include a recording of new motion in the implementation PR. See the [motion gallery](motion.html) and [interactive demos](glass-motion.html).

## Principles

1. **Motion explains, it doesn't decorate.** Something moves because it changed state (an answer saved, a sheet opened, a debt settled), never to fill a screen.
2. **One rhythm.** Use the tokens in `constants/motion.ts` (`Motion.fast` 150, `base` 220, `slow` 320 ms; `press`/`release` springs; `stagger` 50). Don't invent new durations in screens; add a token if you truly need one.
3. **Touch-driven things spring, everything else eases.** Presses, sheets and drags use springs. Fades and size changes use timing: ease-out to enter, ease-in to leave, exits at about two thirds of the entrance (`fast` for a `base` entrance).
4. **Celebrate the event, never the money.** Confetti and stickers are for joining things. Money settles quietly: a check, a haptic, no confetti, and amounts never count up or bounce. People must trust the numbers.
5. **Calm screens stay calm.** Home, Money, lists and settings move only for press feedback, first-load entrances and real changes. The poster is the only thing allowed to breathe.
6. **Reduce Motion is respected everywhere.** Reanimated skips springs and timings when Reduce Motion is on; looping or decorative effects must check `useReducedMotion()` themselves (as `Confetti` and `Sheet` already do). With Reduce Motion: no confetti, no breathing glow, no sticker wobble or pop; transitions become a `fast` crossfade.
7. **Fast on old phones and on the web.** Animate only `transform` and `opacity` (plus width on progress bars). No blur or shadow animation, no layout-heavy effects on long lists. No blur anywhere, glass included: wya's glass is drawn from plain layers (see Glass). Keep the Reanimated web gotcha in mind: layout styles go on a plain wrapper `View`, not on the animated one (CLAUDE.md).

## Moments

| # | Moment | Where | Motion | Status |
|---|---|---|---|---|
| M1 | Press | Every tappable (`PressableScale`) | Scale to 0.97 on `Motion.press`, back on `Motion.release`; web hover lightens | Exists, keep |
| M2 | Sheet in / out | All sheets (`Sheet`) | Page dims to the scrim over `base`; sheet springs up (damping 22, stiffness 220, no overshoot); leaves with ease-in over `base`, scrim over `fast`. Drag down to close | Exists, keep |
| M3 | Saying yes | Invite → code → event (G1–G4) | After the code is confirmed: the three answer buttons collapse into the "You're in" status line (height and opacity, `base`, ease-out); confetti burst (existing); "see you there!" sticker pops in 150 ms later (scale 0.6 → 1 and rotate −12° → −6°, spring damping 12, stiffness 260); the locked address line crossfades to the address and slides up 8pt (`base`). Success haptic once | Approved as shown |
| M4 | Saying no | G5 → G6 | Sheet closes; the confirmation card fades in and rises 8pt (`base`). No confetti, no sticker, light haptic | *New* |
| M5 | Changing an answer | "Change" on the status line | Status line expands back into the three buttons (reverse of M3, `fast`) | *New* |
| M6 | Poster breathing | Colour posters on full-bleed pages and Home's next-up card | The corner glow breathes on `Motion.glowBreathe` (7 s, sine). **Not on photo posters** (their blur is still) | Exists, limit to colour posters |
| M7 | Sticker arrival | Invite ("Hana invited you"), It's live | Pops in once on load (as in M3). The occasional wobble (`stickerWobble`) only while the screen is idle, at most every 3.2 s, and never on Home or lists | Pop is *new*; wobble exists |
| M8 | Into an event's tabs | Details → Chat / Money / Photos | The glass pill follows a horizontal drag and settles on the nearest tab on release. Tapping selects a tab directly. See the [gesture demo](glass-motion.html). The full-bleed header crossfades into the plain title bar over `base` (no colour animates, no poster shrinks into the bar: decision 7). Content crossfades | Slider approved in light and dark |
| M9 | List entrances | Home rows, Chats, Money people, Who's coming, Activity | First load only: each row fades in and rises 6pt, `stagger` 50 ms, capped at 6 rows (rows after the sixth appear with the sixth). Never on pull-to-refresh, tab return or live updates | Token exists; apply consistently |
| M10 | Live updates | A new chat message, a new guest, a new photo | New item fades in and rises 8pt (`fast`). Removed items fade out (`fast`). Nothing else on the screen moves except the gap closing | *New* |
| M11 | Progress | "4 of 6 paid" bars, Who's coming bar | Width grows from 0 on first appearance (`slow`, ease-out); later changes animate between values (`base`) | *New* |
| M12 | Money changes | Totals, person amounts | Old value fades out, new fades in (`fast`). **Never count up, never bounce, never flash red or green** | *New* |
| M13 | Payment confirmed | "Yes, it's in" (M4 screen), the payer's view when confirmed | Sheet closes; the row's status changes to settled with a check that draws its stroke (`slow`) and a success haptic. No confetti | *New* |
| M14 | It's live | Create → H3 | Create's preview card grows into the full-bleed field (`slow`, ease-out) where the platform supports a shared transition; otherwise a `base` crossfade. Reduce Motion uses a `fast` crossfade. Then the sticker and share tiles appear as in the [demo](glass-motion.html#live-reveal) | Poster expansion approved |
| M15 | Create step 2 | H1 → H2 | Picking a colour swatch crossfades the preview poster's colours (`base`); the swatch ring springs. The title fits itself to width live as you type (no animation on each keystroke) | *New* |
| M16 | Photo viewer | Album grid / Photos tab → viewer (A2) | Opens by scaling up from the tapped thumbnail (`base`, ease-out) over a black scrim that fades in; swipe between photos with the finger; drag down to close. The backdrop fades with the pull. A short pull settles back on release and a longer pull dismisses the viewer, as in the [demo](glass-motion.html#photo-viewer) | Drag to dismiss approved |
| M17 | Desktop hover | Cards, rows, buttons on laptop | Rows and cards lift 1px with a slightly deeper shadow (`fast`); buttons lighten. The answer card on the right stays still (it's sticky, it never moves on hover) | *New* |
| M18 | Code entry | G3, S1 | Digits fill left to right with no animation; a wrong code shakes the row once (3 × 6pt, `fast`) with an error haptic, then clears | *New* |
| M19 | Claim a receipt item | Split a receipt | Ticking or unticking a line immediately updates its check. Your avatar fades in or out on that line while “Your share” crossfades to the recalculated amount over `fast`. Each tap uses the latest selection. [Receipt demo](glass-motion.html#receipt-claims) | Approved as shown |
| M20 | Email to code and back | Save your answer, sign in | Keep the sheet or page in place. Crossfade the email and code steps over `fast` in both directions. Show the destination address on the code step. “Change email” restores the editable address. Focus the active input and clear the old code when requesting a new one. [Email demo](glass-motion.html#email-code) | Crossfade approved both ways |
| M21 | Bar out of the way | Phone tab pages | Scrolling down slides the bottom bar off (`fast`); scrolling up, reaching the top or changing tab slides it back (`base`). Never hidden under VoiceOver. Reduce Motion: it just appears and disappears | Asked for by the owner (#393) |
| M22 | Full page over the event | Phone: Chat, Money, Photos | Slides up from the bottom and covers the page (`slow`, ease-out); slides back down (`base`, ease-in). Reduce Motion: it just appears and disappears. Replaces M8's tabs on phones ([event page](EVENT-PAGE.md)) | Agreed 23 December, not built |
| M23 | Floating back arrow out of the way | Phone event page | The same rule and timing as the bar (M21): out on scroll down, back on scroll up. Never hidden under VoiceOver | Agreed 23 December, not built |

## Glass

The tab slider (M8) and the calendar's selected day use a glass pill. Nothing else in the app is glass: not cards, sheets, buttons, the tab bar or money.

**wya draws its own glass (decision 12).** It is not the system's Liquid Glass: don't use `GlassView` or `expo-glass-effect`, and don't blur. The pill is four plain layers, built once as a shared `GlassPill` in `components/ui/` (J0, #314) with `lib/gradient.ts` and `boxShadow`, which the app already uses. It looks the same on iPhone, the web and later Android, so there is no second look to keep in step. The layers follow [Figma's glassmorphism guide](https://www.figma.com/resource-library/glassmorphism/) (fill, light edge, soft shadow), adapted to a small pill on a flat track.

| Layer | Light | Dark |
|---|---|---|
| Fill | white at 68% | white at 14% |
| Shine | `gradient()` at 155°: white 35% → clear by 45% | white 6% → clear by 45% |
| Ring | 1.5pt `text` at 55% (decision 11) | the same, so it's light on dark |
| Depth | inset 1pt white highlight on top, inset 2pt soft shade at the bottom, drop shadow `0 2 4` black 15% | inset 1pt white 7% on top, drop shadow `0 1 3` black 20% |

- **Why no blur:** the pill sits on a flat track or card, and over a flat background blur shows nothing (the guide's first rule: glass needs something behind it). That is why the selected day measured 1.0:1 before the ring. Blur is also the heaviest effect on a phone, and leaving it out keeps one look everywhere.
- **Labels:** semibold or bolder on the pill; thin type loses its edge on glass (the guide).
- **Never glass on glass, and never glass on a poster or photo.** The tab rail sits below the poster's fade, on the page colour.
- **Reduce Transparency:** the fill turns solid (`surface`, or `surfaceAlt` at night) and the shine goes; the ring and depth stay.
- **Movement:** the pill moves with `transform` only. Its layers never change while it moves.
- **Contrast:** tab and day labels on the pill keep 4.5:1 in light and dark. The ring keeps the selected tab or day at 3:1 or better against the track or card around it (light 3.4:1 at worst, dark 4.0:1). Without the ring it was 1.0–1.7:1.

## Date picker

Use the [approved calendar](glass-motion.html) whenever a person chooses a calendar day. The selected day uses the tab slider’s glass finish in light and dark. Swipe or use the month arrows to browse. The chosen day stays selected until another day is picked. Keep the time control and each field’s existing date limits.

The app replaces the system date picker (`@react-native-community/datetimepicker`) for days only, so it must rebuild what that picker gave for free. These are required, not extras:

- **VoiceOver:** each day reads its full date ("Saturday, 19 December 2026"), says when it's selected and when it's unavailable, and the month title is announced when it changes. The month arrows say "Previous month" and "Next month".
- **Keyboard (web and iPad keyboards):** arrows move a day left or right and a week up or down, crossing into the next or previous month; Page Up and Page Down change the month; Enter or Space picks the day. Focus is always visible. The [demo](glass-motion.html) works this way.
- **Targets:** every day and arrow is at least 44pt.
- **Swipe is optional:** everything swipe does can also be done with the arrows.
- **Time stays native:** the time control keeps the system picker.

## Haptics

Use `lib/haptics.ts` (a no-op on the web). Light: answer buttons, swatches, tab changes. Success: I'm in saved (M3), payment confirmed (M13). Error: wrong code (M18). Nothing else: haptics lose meaning when they fire on every tap.

## Checking motion in a PR

- Record the moment on a phone or the simulator and attach it (a short screen recording).
- Turn on Reduce Motion (iOS Settings → Accessibility → Motion) and check the same flow: no confetti, no wobble, no breathing, crossfades only.
- On the web, check the browser pane gotcha: while a tab is hidden, CSS animations pause and React Native Web modals can look stuck (CLAUDE.md). Take `zoom` captures instead of trusting a stale screenshot.
