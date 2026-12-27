# Marketing website: brand and design plan (draft 2, 27 December 2026)

For [#142](https://github.com/aveturi14/wya/issues/142). The full handoff is [#447](https://github.com/aveturi14/wya/issues/447). Nothing is built from draft 2 yet; `mockups/index.html` is draft 1 and does not change `website/`.

## 1. The brand

| | |
|---|---|
| Who it's for | The friend who always ends up organising. Guests arrive by invite link, not by this site |
| The enemy | The group chat, where plans go to die |
| Promise | Plans that actually happen |
| Proof | One link, a real headcount, nobody chasing money |
| Voice | A mate who's funny and on time. Short, sentence case, no tech words |
| One action | Join the waitlist |

Every section has to sell one of the three proofs. If it doesn't, it goes.

## 2. The thing that travels

**One phone, plus our pink dot.**

The phone shows real app screens and stays with you from the top to the last chapter, moving side to side and turning. The dot is the full stop from "wya." and is what makes this ours rather than Impulse's: it drops out of the logo, does a job in each chapter, and ends the page.

| Chapter | Phone | Dot | Show-off moment |
|---|---|---|---|
| Hook | Rises up, showing an invite | Drops out of the logo onto "I'm in" | Tap it: confetti, the count goes up |
| The group chat | Waits, screen dark | Is one of 30 guests | 20 of them leave. The dot stays |
| The plan | Make it, send it, they answer, pick a time | Is your finger tapping | The link flies out of the phone into a chat |
| Money | Ask, receipt, confirm | Is the coin | The receipt prints out of the phone |
| The night | Chat, then album | Is the camera shutter | Photos burst out and become the page |
| Close | Leaves | Lands as the full stop of a huge "wya." | The whole word, fully in view |

On phones: the same story, with the phone smaller, in the lower half, and turning less.

## 3. Look

- **No gradient glow.** Flat near-black and off-white, one pink chapter at the end. Photos give the depth.
- **No poster cards.** Draft 1 added them; the app no longer has them.

| Draft 1 | Instead |
|---|---|
| Colour posters round the phone | Real stickers and chat bubbles |
| Four sideways colour cards | One phone, four scenes, big type, a full-width photo |
| Box grid for "the night" | Photos fly from the phone into a photo wall |
| Three money rule cards | Three big numbered lines |
| Fan of seven themes | Cut. The colours show when you pick one inside "make it" |

## 4. Real pictures

**Shoot our own, one evening at a real dinner**, iPhone with flash, nobody posing. Written OK from everyone in frame (the site and repo are public).

1. The long table from above (hero and event cover)
2. Someone at the door with a bag of ice
3. A phone out, reading the invite
4. The receipt on the table
5. Ten loose group shots (the album)
6. The same table, mostly empty chairs (the group chat chapter)

App screens are captured from the real app, using those photos and made-up names. The new sign-in and invite screens are merged, so captures can start. Until the shoot, licensed stock photos can stand in; they don't ship without your OK.

## 5. Motion and cursor

- Cursor on laptops: a pink dot trails the pointer, swells over anything you can press, and reads "I'm in" or "tap" on demos. The normal pointer stays.
- Back from today's site: the cursor ring and pop-up messages. Kept from draft 1: magnetic buttons, confetti, heading reveals, the two tapes, the pinned headcount, coins.
- One big moment per chapter; the rest stays calm.
- With reduced motion on, every chapter shows its finished state.

## 6. Menu and ending

- **Menu:** draft 1 laid a see-through bar over the page, and lost the bar's background completely at the very bottom. New: the header scrolls away with the page. Only a small solid "Join the waitlist" pill stays (corner on laptop, bottom on phone).
- **Ending:** draft 1 pushed the giant word down and cropped it, so it read "wva.". New: the whole word, room under the "y", small links below. On pink, the logo's dot turns black so it doesn't vanish.

## 7. How we know it works

Waitlist clicks and how far people scroll (Vercel analytics is already installed; these two events need adding). The link preview matters too, because most people will see it in a chat first. The same shoot gives App Store screenshots and short videos for social.

No made-up reviews or user numbers. Quotes from testers go in once they've used it and agreed.

## Order

1. You agree this plan.
2. The shoot, and screen captures.
3. The hero and the travelling phone only, for you to judge.
4. The other chapters.
5. Move into `website/`, add `/privacy` and `/support` ([#103](https://github.com/aveturi14/wya/issues/103)), new icon and link preview ([#440](https://github.com/aveturi14/wya/issues/440)). One pull request.
