# Phase 8 manual checklist

What `run.py` can't check: screens, the share sheet, widgets and real devices. Plan and contracts: `docs/PHASE8.md`.
The numbers follow Phase 8's items; the ones missing here are gone from the app (8.4, 8.5, 8.9) or not built (8.10 to 8.17).

**Every UI row:** web at 375 and 1280 wide, light and dark, plus the iOS simulator (iPhone 18 Pro, iOS 27), unless the
row says otherwise. Sign in as `host@wya.test` (Hannah) for host rows and `guest@wya.test` (Gary) or `joiner@wya.test`
(Jo) for guest rows. Tick with the date and who checked.

## 8.0 Foundations
| # | Check | ✓ |
|---|---|---|
| 0.1 | Existing chats look unchanged (text and image messages) | |
| 0.4 | A `bot` reply (`select public.post_bot_message('<event id>', 'Hi from wya', '{"asked_by_name":"Gary Guest"}')` in the SQL editor) shows the logo, "wya · asked by Gary", and counts as unread in Chats | |
| 0.5 | Sending a text message and a photo still works; the Chats tab previews "📷 Photo" | |
| 0.3 | Chats tab previews: 📊 Poll, 💸 Split, "wya: …" | |

## 8.1 Invite hardening
| # | Check | ✓ |
|---|---|---|
| 1.1 | Manage: guest limit, link expiry, max uses, approve joins; saved and shown again | |
| 1.2 | Full event: "I'm in" shows "This event is full" (no crash); Maybe still works | |
| 1.3 | Expired / used-up link: the invite page says so in plain words | |
| 1.4 | Approve joins: the guest sees "Asked to join"; the host sees "Asking to join" with Approve / Decline; Activity on both sides | |

## 8.2 Slash commands and polls
| # | Check | ✓ |
|---|---|---|
| 2.1 | Typing `/` lists only the commands available to you (host vs guest); `/help` explains each | |
| 2.2 | `/poll Thai / Pizza / Sushi` makes a poll card; votes update live on a second device | |
| 2.3 | Closed poll shows the winner and no vote buttons | |
| 2.4 | Mistyped command ("/pol") suggests the right one instead of posting text | |

## 8.3 Bill splitting
| # | Check | ✓ |
|---|---|---|
| 3.1 | `/split 120 dinner` makes a card: payer, total, each share, Marked paid / Owes / Not received | |
| 3.2 | Without a PayID, `/split` explains how to add one (You → PayID) | |
| 3.3 | "Pay Gary $40" opens the pay page; Copy all puts PayID, amount and reference on the clipboard in that order | |
| 3.4 | `wya.expo.app/pay/<id>` logged out → sign in → back to the pay page | |
| 3.5 | After "I've paid", the share waits for the payer: "Not received" puts it back to owing, confirming settles it | |

## 8.6 Nudges
| # | Check | ✓ |
|---|---|---|
| 6.1 | Reminder wording in Activity, and tapping it opens the RSVP card | |
| 6.3 | The Remind tile twice in a row: the second says "Already reminded" | |

## 8.7 Open events
| # | Check | ✓ |
|---|---|---|
| 7.1 | Create offers a fixed time or "Find a time"; no pledge option in either | |
| 7.2 | Home card and event page say "Time TBD"; sorting still sensible | |
| 7.3 | Grid of times with ✓ / ? / ✕ per person; best time highlighted; works at 375 wide | |
| 7.4 | Lock it in → everyone sees "It's on: Sat 7 PM. Are you in?" and the RSVP card | |

## 8.8 Home agent v1
| # | Check | ✓ |
|---|---|---|
| 8.1 | "Invite your people": past people and circles can be picked; nothing happens until you tap Invite | |
| 8.2 | **WhatsApp (real phone):** share opens WhatsApp with the text and link filled in; you pick the group | |
| 8.3 | **SMS (real phone):** composer opens with the text; nothing is sent until you tap send | |

## 8.18 Receipt splits
| # | Check | ✓ |
|---|---|---|
| 18.1 | The event's Money page shows for people on the event, before and after it starts. "Ask for money" (with "Scan a receipt" inside) works for the host, and for people going after the event; `/split` on its own opens it | |
| 18.2 | **iPhone:** a real receipt photo becomes lines in a few seconds; unsure lines are highlighted; the banner says whether it adds up | |
| 18.3 | "Send to the N others who came" stays off until the lines match the subtotal and total | |
| 18.4 | **Two devices:** Gary ticks, Hannah sees the avatars and the claimed bar move live; the Money tab updates | |
| 18.5 | Confirm, then the payer edits a price: only the person whose share changed loses "Confirmed" | |
| 18.6 | Lock → "You owe Gary $39.60" in Activity → pay page → "I've paid" → waiting until Gary confirms, then settled | |
| 18.7 | Reopen works while nobody has paid, and is gone once someone has | |
| 18.8 | **Web:** no scan button; "Receipt scanning is available in the iPhone app. On the web, type or paste your bill instead." An attached photo is shown, not read | |
| 18.9 | **iOS (after `npx expo prebuild --clean`):** "Scan a receipt" asks for camera permission and opens the camera | |

## Bills, photos and desktop
The wallet screens were removed from the app, so there is nothing of it to check by hand.

| # | Check | ✓ |
|---|---|---|
| 11.7 | A new future event: the host can "Ask for money"; "Add photos" works before the start | |
| 11.8 | Photo viewer on a laptop: ←/→, Esc, mouse drag, arrows; sharp full-screen on a retina display | |
| 11.9 | Desktop 1440 and 1920: the event stays on the left and the top bar changes the right side | |
| 11.10 | Errors on web show wya's dialog (not the browser's), in plain words | |

