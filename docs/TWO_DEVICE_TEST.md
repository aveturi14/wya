# Two-device test for verified guests (#96, run under #362)

The one verified-guest item that was still open when #96 closed (it now lives on #362): a guest takes an invite link on one device, signs in with an emailed code, and sees the event, the chat and a bill on a second device. This covers what the scripts can't: the real email, the sign-in screen, and the `delete-account` edge function removing files.

Run it once on the build you plan to ship, then tick the matching row on #362 with the date, the commit and who ran it.

## Before you start

| Need | Detail |
|---|---|
| **Device A (host)** | iPhone with the app, or a laptop browser. Signed in as an account that already has a PayID (You → PayID). |
| **Device B (guest)** | A different phone, ideally mobile Safari (no app installed). Signed out. |
| **Inbox** | A real address that has **no wya account yet**, that you can open on a third screen. Not a `+tag` of the host's address. |
| **Supabase email templates** | On the project you test: *Magic link* and *Confirm signup* show `{{ .Token }}` and carry no link. (`docs/GUEST_ACCESS.md`) |
| **Sender** | Custom SMTP is on. Supabase's built-in sender is capped very low and may never send the code. |
| **Environment** | `wya-dev` / https://wya--staging.expo.app. Tick production (https://wya.expo.app) again after the first `v*` tag (#167). |

Tick each row with a ✓ or write what went wrong. A row that fails is a bug: open an issue and link it here.

## 1. Host sets up (device A)

| # | Do | Expect | ✓ |
|---|---|---|---|
| 1.1 | Create an event "Two-device test" with an address. Post a text message in its chat. | Event and message show. | |
| 1.2 | Add a bill: type 3 lines (for example `Pizza 24`, `Beer 12`, `Salad 9`). Send it so people can claim. Don't lock it yet. | Bill shows on the event's Money page. | |
| 1.3 | Copy the invite link. Send it to device B in a chat app (not email). | | |

## 2. Guest joins (device B, signed out)

| # | Do | Expect | ✓ |
|---|---|---|---|
| 2.1 | Open the link. | Invite preview: title, date, host. **No address.** | |
| 2.2 | Tap "I'm in". Under "Save your answer", enter a name and the real email. | "Check your email", "Sent to …". | |
| 2.3 | Open the inbox. | Email from the wya address within about a minute, with an 8-digit code and **no sign-in link**. Not in spam. | |
| 2.4 | Type a wrong code. | "That code is wrong or has expired." No crash. | |
| 2.5 | Type the right code. | Lands on the event (not the home screen), already Going. | |
| 2.6 | Look at the event. | Address now visible. Host (A) sees the guest in the guest list and an Activity item. | |

## 3. Chat, live, both ways

| # | Do | Expect | ✓ |
|---|---|---|---|
| 3.1 | B opens chat. | A's earlier message is there. | |
| 3.2 | B sends a message and a photo. | Appears on A within a few seconds, no refresh. | |
| 3.3 | A replies. | Appears on B live. | |

## 4. The bill, across both devices

| # | Do | Expect | ✓ |
|---|---|---|---|
| 4.1 | B opens the event's Money row, then the bill. | The same lines A typed. | |
| 4.2 | B ticks the pizza and confirms. A sees the claim, then taps **Lock the split**. | B sees what they owe A. Nothing is owed before the lock. | |
| 4.3 | B taps "I've paid". | A sees "awaiting confirmation". The share is **not** settled yet. | |
| 4.4 | A opens Money, taps **Check**, then **Not yet**. | Back to owing on both. | |
| 4.5 | B reports paid again. A taps **Check**, then **Yes, it's in**. | Settled on both. B can't confirm their own claim (no button). | |

## 5. Codes, links and sessions

| # | Do | Expect | ✓ |
|---|---|---|---|
| 5.1 | On B, close the tab or app fully. Reopen the site. | Still signed in, same event. | |
| 5.2 | Open the pay page link (`/pay/<id>`) in a **third**, signed-out browser. | Asks to sign in. Shows nothing and does nothing. A forwarded link does not grant access. | |
| 5.3 | On B, sign out. Sign in again with the same email and a fresh code. | Same account: same event, same bill, same claim. No second profile. | |
| 5.4 | Ask for a code, then ask for a second one. Use the **first** code. | Refused (a new code replaces the old one). Use the second: works. If the first still works, note it. | |
| 5.5 | Ask for a code and leave it for longer than its expiry. | "Wrong or has expired", with a way to ask again. | |
| 5.6 | Tap resend before 60 seconds. | The button is disabled with a countdown. | |

## 6. Guest rules

| # | Do | Expect | ✓ |
|---|---|---|---|
| 6.1 | B opens the Create tab without a profile phone number. | Event form opens. B can create an event, and ask for money on it, without adding a phone (#237). | |
| 6.2 | B pays a bill and becomes the person owed: B opens You → PayID. | B can add a PayID without any other setup. A sees it only on a bill where A owes B. | |
| 6.3 | A second device or tab signs in with the **host's** email using a code. | Signs into the host's existing account, not a new one. | |
| 6.4 | B declines the event (Change → Can't go). | B no longer sees the address or photos. B still sees who is going. | |

## 7. Deleting the guest (run last)

| # | Do | Expect | ✓ |
|---|---|---|---|
| 7.1 | B: set a profile photo and send one chat photo (done in 3.2). Note both image addresses. | | |
| 7.2 | B: You → Delete account → confirm. | Signed out. | |
| 7.3 | Open both image addresses. | Both gone (404). The `delete-account` function removed the files. | |
| 7.4 | A: open the event and the bill. | Bill history and the payment record are still there (write down how B's name shows). Other guests' balances unchanged. | |
| 7.5 | B: sign in again with the same email and a code. | A new, empty account. None of the old events. | |

## 8. Rate limit (only on a throwaway address)

This uses up the hourly allowance for that address, so run it last and use another inbox.

| # | Do | Expect | ✓ |
|---|---|---|---|
| 8.1 | Ask for 6 codes for one address inside an hour. | The 6th is refused with a plain message. The address in any capitals or `+tag` form counts as the same inbox. | |

## Result

Date: ____  Commit: ____  Environment: ____  Devices: ____  Run by: ____

Failures and the issues opened for them: ____
