# Try wya yourself

The things to tap through by hand before launch. Automated tests cover rules and web journeys; this covers how it feels, and what only a real phone and a real inbox can show. Two-device detail: [`TWO_DEVICE_TEST.md`](TWO_DEVICE_TEST.md) (for the verified-guest run on #99).

## Watch the browser tests run

Needs Docker open. Wipes the **local** database only.

```bash
bash scripts/test-e2e.sh -- --ui
```

Pick a test and press play to watch each click. Without `--ui` it runs them all and prints a pass or fail list.

## Put the app on your iPhone

Plug the phone in, unlock it, and turn on Developer Mode (Settings → Privacy & Security). This build uses `wya-dev`, so use test data.

First remake the iPhone project. An old `ios/` folder is reused as it is, and can miss newer permissions, which crashes the app.

Use your own app ID in place of `com.yourname.wya.dev` (one ID belongs to one Apple team).

```bash
IOS_BUNDLE_ID=com.yourname.wya.dev LANG=en_US.UTF-8 npx expo prebuild --clean -p ios
```

```bash
LANG=en_US.UTF-8 npx expo run:ios --device --configuration Release
```

## The checklist

On the iPhone unless it says otherwise. Note anything wrong or confusing, with a screenshot, and open an issue for it.

| # | Do | Expect | ✓ |
|---|---|---|---|
| 1 | Sign in with a new email address | A code arrives within a minute; you're asked your name once | |
| 2 | Create an event with an address and a cover photo | "It's live", with share buttons | |
| 3 | Send the invite link to a second phone, not signed in | It asks "coming?" first; no address shown | |
| 4 | On the second phone, say I'm in and enter the code | Lands on the event with the address | |
| 5 | Repeat 3 with Can't go | No account needed; you see the decline | |
| 6 | Create an event with no fixed time, have both pick times, lock one | Both see the time | |
| 7 | Chat both ways: text, a photo, `/poll` | Arrives without refreshing; the keyboard never hides the box | |
| 8 | Add a PayID, then Ask for money before the event | Your guest sees what to pay and can say "I've paid" | |
| 9 | Ask for money after: snap a real receipt | The camera opens from the sheet; lines are right or easy to fix | |
| 10 | Guest claims items and pays; you say Not received, then Got it | Both see it settled only after you confirm | |
| 11 | Upload, view and save a photo | It's in your iPhone photos | |
| 12 | Open Directions on the event | Maps opens at the address | |
| 13 | Switch the phone to dark mode, then large text | Everything readable, nothing cut off | |
| 14 | Settings → Accessibility → Reduce Motion | No confetti or wobble | |
| 15 | VoiceOver through sign-in and the invite page | Every button is read out sensibly | |
| 16 | Turn on aeroplane mode and try to send a message | A plain message, nothing lost | |
| 17 | Sign out, sign back in | Same events, same bills | |
| 18 | Delete the second (throwaway) account | It can't sign in to its old data again | |
| 19 | Open Home with an invite, a debt and a payment to confirm | One card, a row for each; the next event is a plain card, with its photo beside it if it has one | |
| 20 | From Home open All events, try each tab, swipe back | Past is grouped by month; you land on Home | |
| 21 | Open an event with and without a photo, then Chat, Money and Photos | Each slides up and closes; swipe back stays in the event; nothing sits under the clock | |
| 22 | Scroll a long Home and a long event down, then up | The bottom bar and back arrow hide, then return | |
| 23 | Open an invite link, and publish an event, each with and without a photo | Plain header, no colour or blur behind it; the title's words stay whole | |
| 24 | Use a tall flyer as a cover photo; open the event and its invite | The whole flyer shows, and the invite's answer buttons are on screen without scrolling | |
| 25 | Scroll Home and an event under the bottom bar | Nothing shows through the bar, light or dark | |
