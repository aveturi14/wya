# Try wya yourself

How wya feels on a real iPhone, to check by hand before launch. For each flow tap by tap, with what you should see, use [`USER_STORIES.md`](USER_STORIES.md). Automated tests cover rules and web journeys; this covers how it feels, and what only a real phone and a real inbox can show. Two-device detail: [`TWO_DEVICE_TEST.md`](TWO_DEVICE_TEST.md) (part of #362).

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
| 10 | Guest claims items and pays; on Money, you tap Check, then Not yet; they pay again and you tap Yes, it's in | Both see it settled only after you confirm | |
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

## Two testers

For [#456](https://github.com/aveturi14/wya/issues/456), after the checklist above has no open failures. Two people who haven't seen the redesign, each on their own phone, on staging. Read the task out, then stay quiet. A failed task sends that screen back.

| As | Say this | Pass |
|---|---|---|
| Guest | "Open this invite and say you're coming." (signed out) | Unaided, under 60 seconds including the code; the first tap is an answer |
| Guest | "You can't make this other one. Tell the host." | Unaided, 2 taps or fewer, no email asked |
| Guest | "On a laptop, sign back in and find the address of the event you said yes to." | Unaided, no password reset |
| Host | "Make a dinner for Friday at a real address and send it to the group chat." | Unaided, under 2 minutes, no settings opened |
| Host | "Your friends need to put down $20 each before you book. Set it up." | Finds Ask for money, and picks "before" without asking the difference |
| Guest | "You paid $90 for pizza for four. Get everyone to pay you back." | Finds Ask for money unaided, without trying Chat first |
| Guest | "You typed `/split 60 taxi` in the chat. What happens next?" | Says they'll see a sheet to check before anything is sent |
| Anyone | "How much do you owe altogether, and to whom?" | Right, within 2 taps of opening the app |
| Anyone | "Pay Hana for the taxi and mark it paid." | Unaided; says it's done only once "I've paid" is tapped |
| Anyone | "What are you doing next, and when?" | Right within 5 seconds |
| Anyone | "Open something you went to last week, and show me a photo from it." | Within a minute, one wrong turn at most |

Write down what each person did, what they said, and your reading of it, separately. If either gets lost finding a past event, add a "Past" link on Home.
