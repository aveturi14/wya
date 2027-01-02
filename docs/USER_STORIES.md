# User stories: what to test, tap by tap

Every job the free beta has to do, written as a story you can follow on the screen. Each one says who you are, what to tap and what you should see. This is the list to work through for [#362](https://github.com/aveturi14/wya/issues/362).

- **How it feels on an iPhone** (notch, keyboard, VoiceOver, haptics) is in [TRY_IT.md](TRY_IT.md), which also says how to put the app on your phone.
- **Every branch and error**, as diagrams, is in [flows/](flows/README.md). The "Paths" line in each story has the IDs.

## Before you start

**Where:** staging, [wya--staging.expo.app](https://wya--staging.expo.app), or the iPhone build from TRY_IT.md.

**Who:** four test accounts. Sign in with **Use a password instead**; the password is `WYA_TEST_PASSWORD` in `.env`.

| Name in the app | Email | Plays |
|---|---|---|
| Hannah Host | `host@wya.test` | The host |
| Gary Guest | `guest@wya.test` | A guest who pays |
| Jo Joiner | `joiner@wya.test` | A second guest |
| Sam Stranger | `stranger@wya.test` | Someone not on the event |

**Set up two people at once:** Hannah in your normal browser or on the iPhone, a guest in a private window or a second browser. Two tabs in one browser share a sign-in, so they won't work.

**Make a fresh event** (US-4). Don't reuse "Seed Dinner Party" on staging: its date has passed, and answers can't change on an event that's over.

**If a step fails:** stop, take a screenshot, and open an issue titled with the story and step, such as "US-14 step 3: …". Say which device and account, and light or dark.

## The order to run them

Later stories use the event and people from earlier ones, so a full pass goes top to bottom. Short on time? Run the **core path**: US-4, US-7, US-13, US-15, US-16, US-20, US-21.

| Part | Stories | Needs |
|---|---|---|
| [A. Getting in](#a-getting-in) | US-1 to US-3 | A real email address for US-1 |
| [B. Making a plan](#b-making-a-plan) | US-4 to US-6 | Hannah |
| [C. Answering an invite](#c-answering-an-invite) | US-7 to US-12 | Hannah and guests |
| [D. Talking and photos](#d-talking-and-photos) | US-13 and US-14 | Hannah, Gary |
| [E. Money before the event](#e-money-before-the-event) | US-15 to US-19 | Hannah, Gary, Jo, Sam |
| [F. Money after the event](#f-money-after-the-event) | US-20 to US-23 | Hannah, Gary, Jo |
| [G. Every day](#g-every-day) | US-24 and US-25 | Anyone |
| [H. Your account](#h-your-account) | US-26 to US-28 | A throwaway account for US-28 |
| [I. Keeping it safe](#i-keeping-it-safe) | US-29 to US-31 | Hannah, Gary, Jo, Sam |

---

## A. Getting in

### US-1. Sign in with an emailed code

**As** someone new, **I want** to get in with just my email, **so that** I don't have to invent a password.

**Start:** signed out, with a real address that has no wya account.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | Open the app | "wya." with a changing answer under it. On a laptop, the email box is already there | |
| 2 | On a phone, tap **Continue with email** | The email box, ready to type in | |
| 3 | Enter the address, tap **Send code** | "Enter your code", "Sent to …" | |
| 4 | Open your inbox | An 8-digit code within about a minute, not in spam | |
| 5 | Type a wrong code | A plain message, and you can try again | |
| 6 | Type the right code | It signs you in by itself, with no button | |
| 7 | Enter your name, tap **Save name** | Home. It never asks again, even after a reload | |

**Also try:** ask for a second code; the first stops working. **Screen parts:** `login.tsx`, `CodeBoxes`, `AskName`. **Paths:** AUTH-H4, AUTH-H11, AUTH-H14.

### US-2. Sign out and come back

**As** someone with an account, **I want** to sign out and back in, **so that** my plans are safe on a shared computer.

**Start:** signed in as Hannah.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | **You** → **Sign out** | "Are you sure you want to sign out?" | |
| 2 | Confirm | The first screen. In a browser, the email box is empty | |
| 3 | Enter the email, tap **Use a password instead**, then **Sign in** | Home, with the same events and money as before | |

**Screen parts:** `account.tsx`, `login.tsx`. **Paths:** ACC-H7, AUTH-H3, AUTH-H10.

### US-3. Open a link while signed out

**As** someone sent a link, **I want** to land on that page after signing in, **so that** I don't have to hunt for it.

**Start:** signed in as Hannah on any event page. Copy its address from the browser bar.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | Open the address in a private window | Sign-in, not the event | |
| 2 | Sign in as Hannah | The same event, not Home | |
| 3 | Open a made-up address, such as `/wallet` | "Page not found" and **Go home** | |

**Paths:** AUTH-H6, AUTH-E26.

---

## B. Making a plan

### US-4. Make an event and send the link

**As** a host, **I want** to make an event in a minute, **so that** I can drop a link in the group chat.

**Start:** Hannah, signed in.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | Tap **+** (**New event** on a laptop) | "Plan something", step 1 of 2 | |
| 2 | Fill in **What's it called?**, a date next week and **Where**. Tap **Next** | Step 2, marked "All optional" | |
| 3 | Add a cover photo, a line in **Visible to anyone with the invite**, and something different in **What's the plan?** | The preview updates as you type (on a laptop, it's beside the form) | |
| 4 | Tap **Create** | "it's live!", with your title, date and place | |
| 5 | Tap **Copy link** | It says "Copied". Pasting gives the title and a link | |
| 6 | Tap **Go to the event** | The event, with the address and **Invite**, **Remind**, **Manage** | |

**Also try:** leave step 1 half done, look at Chats, come back: your words are still there. Leave out the name or address: it says what's missing. **Screen parts:** `EventForm`, `ItsLive`, `EventPoster`, `HostTools`. **Paths:** CRT-H1, CRT-H5, CRT-H6, CRT-H7.

### US-5. Find a time that suits everyone

**As** a host, **I want** people to mark the times they can make, **so that** I can pick the best one.

**Start:** Hannah. Use a new event, not the one from US-4.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | **+**, name it, tap **Let guests pick a time**, add two or three future times, finish | The event says "Time TBD" | |
| 2 | Send the link to Gary. As Gary, say **I'm in** | "Find a time" lists every time | |
| 3 | As Gary, mark each time: can, maybe, can't | Each time shows how many can, and who | |
| 4 | As Hannah, close the event and open it again | Gary's answers, and "Best so far" on the most popular time | |
| 5 | Tap **Lock it in** and confirm | The event shows that date for both. Gary gets it in Activity | |

**Screen parts:** `OpenEventSlots`. **Paths:** CRT-H3, CRT-H4.

### US-6. Change or delete an event

**As** a host, **I want** to fix details or call it off, **so that** nobody turns up at the wrong place.

**Start:** Hannah, on the event from US-5, which has no money on it.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | **Manage** → the event's row (**Edit**). Change the day, **Save** | "Move it to …?", how many people get told, and how many are asked again. **Cancel** changes nothing | |
| 2 | **Save** again, then **Move it** | The new date on the event. Gary's Activity says the new date, with the old one underneath | |
| 3 | As Hannah, open the event, then **Remind 1** | "1 hasn't answered the new date", then "Reminder sent" | |
| 4 | As Gary, open Home | "… moved to …" first under Needs you | |
| 5 | **Answer** | "The date changed", with both dates, where "You're in" was | |
| 6 | **Still in** | "You're in". The row on Home, the button in Activity and Hannah's line are gone | |
| 7 | As Hannah, **Manage** → **Delete event** | It says guests are told and the chat and photos go | |
| 8 | Confirm | Home, and the event is gone for both. Gary is told | |
| 9 | Later, once US-16 has put money on the US-4 event, try **Delete event** there | "Can't delete this event", and why. Nothing is deleted | |

**Screen parts:** `event/manage/[id].tsx`, `event/edit/[id].tsx`, `RsvpBar`, `MovedEvents`. **Paths:** EVT-H5, EVT-H6, EVT-H15, EVT-H16, EVT-H17, HOME-H13, EVT-E14.

---

## C. Answering an invite

### US-7. Say I'm in from a link

**As** a friend with a link, **I want** to answer before signing up, **so that** it takes seconds.

**Start:** the invite link from US-4, in a private window, signed out. For the real thing, use a phone and a new email address. Gary and Jo can use **I already have an account** (**Sign in** on a laptop). Do this for both.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | Open the link | Who invited you, the title, the date, the public line from US-4. **No address**: "The address shows once you're in." | |
| 2 | Tap **I'm in** | "Save your answer", asking for a name and email | |
| 3 | Tap **Email me a code**, enter the code | The event, not Home, with "see you there!" once | |
| 4 | Look at the event | "You're in", the address, and who's going | |
| 5 | Open the same link again | Straight to the event | |
| 6 | As Hannah, open the event | The person is counted as in, and it's in Activity | |

If you signed in first, you pick your answer after signing in, with one tap. **Screen parts:** `InviteView`, `SaveAnswerSheet`, `RsvpBar`, `ArrivalCelebration`. **Paths:** INV-H1, INV-H2, INV-H3, EVT-H2.

### US-8. Say I can't go, without an account

**As** a friend who can't make it, **I want** to say so in two taps, **so that** I don't sign up for nothing.

**Start:** the invite link, signed out, in a fresh private window.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | Tap **Can't go** | "No account needed. Both are optional." | |
| 2 | Add a name and a note, tap **Send** | "Hannah knows you can't make it". No address anywhere | |
| 3 | As Hannah, open **Who's coming** | The name under "Can't make it", marked "no account", with the note | |

**Screen parts:** `DeclineSheet`, `Declined`, `GuestSheet`. **Paths:** INV-H13.

### US-9. Change my answer

**As** a guest, **I want** to change my mind before the day, **so that** the host has the right number.

**Start:** Jo, who said I'm in to the US-4 event.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | On "You're in", tap **Change**, then **Can't go** | "You can't make it". The address is replaced by "Address is for people who are coming" | |
| 2 | Look for Chat, Money and Photos | No Photos, and Chat is closed to you. You can still see who's going | |
| 3 | **Change** → **I'm in** | The address is back | |
| 4 | Tap **Add a note for the host**, save one | Hannah sees it in **Who's coming**. Gary can't | |
| 5 | On a separate event that starts in a few minutes, say **I'm in**, then wait for it to start | "You're in" stays, but **Change** is gone | |

Once an event starts, nobody can back out. Once it's over, only someone who never answered can still answer, once. **Screen parts:** `RsvpBar`, `StatusLine`, `DetailsTab`. **Paths:** EVT-H2, EVT-H7, EVT-H8, EVT-E24.

### US-10. Decide who gets in

**As** a host, **I want** to approve new people, **so that** a forwarded link doesn't bring strangers.

**Start:** Hannah, on the US-4 event.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | **Manage** → turn on **Approve new people** | It stays on after a reload | |
| 2 | As Sam, open the invite link and say **I'm in** | "You asked to join. Hannah will let you know." No address | |
| 3 | As Sam, open Home | "Asked to join" and "Waiting to be let in" | |
| 4 | As Hannah, open the event | "Sam Stranger asked to join", with **Decline** and **Let in** | |
| 5 | Tap **Let in** | The card goes. Sam can open the event and answer | |
| 6 | **Who's coming** → **•••** on Sam → **Remove from event** | Sam can't open the event, and the link doesn't let them back in | |

Turn **Approve new people** off again afterwards. **Screen parts:** `JoinRequests`, `GuestSheet`. **Paths:** INV-H4, INV-H5, EVT-H4.

### US-11. Links that have stopped working

**As** someone with an old link, **I want** to know why it doesn't work, **so that** I know who to ask.

**Start:** Hannah in **Manage** on the US-4 event, and a signed-out private window.

| # | Do | See in the private window | ✓ |
|---|---|---|---|
| 1 | Set **Link uses** to 1, open the link | "This invite is used up", and **I'm already on it: sign in** | |
| 2 | Clear that. Set **Guest limit** to the number already in | "This event is full" | |
| 3 | Clear that. Open the link with a letter changed | "This invite doesn't work" and **Go home** | |
| 4 | As Gary, open the real link with the limit back on | Still gets to the event | |

Clear every limit afterwards. **Paths:** INV-H7, INV-H11.

### US-12. Invite people I've been out with

**As** a host, **I want** to pick people from past events, **so that** I don't have to find everyone again.

**Start:** Hannah, on a new event. The list shows people who were in on an event of yours that's already over, so on staging Gary is there from "Seed Dinner Party". Jo only shows if you've had a past event together.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | **Invite** | "Invite your people": WhatsApp, Text, Copy link, then people you've been out with | |
| 2 | Tick Gary | The button says "Invite Gary". Nothing is sent yet | |
| 3 | Tap the button | Gary is on the event as waiting, and sees "Are you coming?" under Needs you | |
| 4 | Tap **Remind**, then **Remind** again | "Reminder sent", then "Already reminded" | |
| 5 | As Gary, open **•••** on the event → **Stop direct invites from Hannah** | "Done". Undo it from the same place | |

**Also try:** with two or more people ticked, name them as a circle and tap **Save**. It's then under **You** → **Your groups**.

**Screen parts:** `InvitePeople`, `EventMenu`. **Paths:** INV-H8, INV-H9, INV-H10, CHAT-H6, EVT-H14.

---

## D. Talking and photos

### US-13. Chat and vote

**As** a guest, **I want** one chat for the plan, **so that** decisions don't get lost.

**Start:** Hannah and Gary, both in on the US-4 event, side by side.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | Both open **Chat**. Gary sends a message | It appears for Hannah without a reload | |
| 2 | Hannah taps **+** → **Photo** and sends one | Gary sees it. Tapping opens it full screen | |
| 3 | Gary sends `/poll Thai / Pizza / Sushi` | A poll card for both | |
| 4 | Both vote. Gary taps the same choice again | Counts move live. The second tap takes the vote back | |
| 5 | Close the poll | It says "Closed", and nobody can vote | |
| 6 | Hannah goes to Home while Gary sends another message | Chats shows an unread count. Opening the chat clears it | |
| 7 | On a laptop, open **Chats**, half-type a message, switch chat and come back | The half-typed message is still there | |

**Also try:** type `/` to see what you can type. **Screen parts:** `EventChat`, `PollCard`, `ChatPane`. **Paths:** CHAT-H1, CHAT-H2, CHAT-H3, CHAT-H8 to CHAT-H10, CHAT-H19.

### US-14. Share photos

**As** a guest, **I want** everyone's photos in one place, **so that** nobody has to ask for them.

**Start:** Gary, Jo and Hannah, all in on the US-4 event.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | Gary opens **Photos** → **Add photos**, and picks two | They upload. "You can add … more" goes down | |
| 2 | Hannah opens **Photos** | Both photos, which open full screen and swipe | |
| 3 | Tap **Save** | On iPhone, it's in your photos. In a browser, it downloads | |
| 4 | **You** → **Albums** | The event's album, with its photos | |
| 5 | As Jo, open one of Gary's photos | No way to delete it | |
| 6 | Hannah deletes one of Gary's photos | It goes for everyone, because the host can | |
| 7 | Gary deletes the other one | It goes too: you can always delete your own | |

**Screen parts:** `AlbumTab`, `PhotoGrid`, `PhotoViewer`. **Paths:** PHO-H1 to PHO-H7.

---

## E. Money before the event

wya never moves money. In these stories, nobody sends anything: "paying" means tapping **I've paid**.

### US-15. Add my PayID

**As** someone being paid, **I want** to save my PayID, **so that** people know where to send it.

**Start:** Hannah. Use a made-up email address as the PayID.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | **You** → **Get paid by PayID** → add one, **Save** | It shows on the You page | |
| 2 | Type nonsense instead | A plain message, and the old one stays | |
| 3 | As Gary, look at Hannah's event and chat | Hannah's PayID isn't anywhere | |

**Screen parts:** `GetPaidCard`. **Paths:** ACC-H3, ACC-H10.

### US-16. Collect a deposit

**As** a host, **I want** everyone's money before I book, **so that** I'm not left paying.

**Start:** Hannah with a PayID. Gary and Jo are in on the US-4 event.

| # | Who | Do | See | ✓ |
|---|---|---|---|---|
| 1 | Hannah | Event → **Money** → **Ask for money** → **Before: a deposit** | The form. Once it's filled in, it says what happens if the deadline is missed | |
| 2 | Hannah | For "Table deposit", Each 20, Need at least 2, then tap the button, such as **Ask 2 people for $20.00** | The collection, marked "Collecting" | |
| 3 | Gary | Open the event, then the deposit | Each, Need and Pay by, plus who to ask about refunds. He owes nothing yet | |
| 4 | Gary | Tap **I'm in, $20** | The pay page: Hannah's PayID and a `WYA-` reference, both with **Copy** | |
| 5 | Gary | Tap **I've paid Hannah** | "Waiting for Hannah". It isn't settled | |
| 6 | Hannah | Home → **Confirm** | Gary's row, with **Got it** and **Not received** | |
| 7 | Hannah | Tap **Got it** | The total goes up by $20. Gary's pay page says "Settled" | |
| 8 | Jo | Join, then tap **I've paid Hannah**. Hannah leaves it unconfirmed | Still "Collecting": a claim alone doesn't count | |

Go straight on to US-17. **Screen parts:** `AskSheet`, `collect/[id].tsx`, `PayIdCard`, `PayStatus`. **Paths:** COL-H1, COL-H2, PAY-H1, PAY-H4.

### US-17. Ask for a refund, and answer one

**As** a guest, **I want** to ask for my money back. **As** a host, **I want** to say yes, no, or "it never arrived", **so that** we both know where we stand.

**Start:** the end of US-16: Gary's payment is confirmed. Jo's is reported but not confirmed.

| # | Who | Do | See | ✓ |
|---|---|---|---|---|
| 1 | Jo | Collection → **Ask for a refund**, confirm | "You asked Hannah for your $20 back." | |
| 2 | Hannah | Home → **Answer** | "Jo asked for $20.00 back", with **No refund**, **I've sent it back** and **Not received** | |
| 3 | Hannah | **Not received**, confirm | Jo owes again and is told it didn't arrive | |
| 4 | Jo, Hannah | Jo pays again, Hannah taps **Got it** | "Funded" for everyone | |
| 5 | Gary | **Ask for a refund**, confirm | Gary's share stops counting, so it goes back to "Collecting" | |
| 6 | Hannah | **Answer** | No **Not received** this time, because Hannah confirmed it | |
| 7 | Hannah | **No refund**. Read the question, then confirm | Gary is back in, and it's "Funded" again. Gary's row offers **Mark refunded** | |
| 8 | Gary | Collection, then the pay page | "Hannah said no refund.", and "No refund" on the pay page. Gary can't ask again | |
| 9 | Hannah | **Mark as booked**, confirm | "Booked" for everyone | |
| 10 | Hannah | On Gary's row, **Mark refunded**, confirm | Gary sees "Refunded" | |

**Also try:** a deposit with Need at least 2 and **At most** 2, and two people who have paid. While one of them waits for a refund answer, a third person on the event sees "It's full." Once Hannah taps **I've sent it back**, the third person can join.

On an iPhone, check that the question in step 7 appears on top of the sheet. It hasn't been tried there. **Screen parts:** `AnswerRefundSheet`, `MoneyNeeds`, `PayStatus`. **Paths:** COL-H8, COL-H15, COL-H23, COL-H24, COL-E42, PAY-E9.

### US-18. Collect from people who aren't on an event

**As** an organiser, **I want** one link to collect with, **so that** I don't need an event first.

**Start:** Hannah with a PayID. Sam is signed out.

| # | Who | Do | See | ✓ |
|---|---|---|---|---|
| 1 | Hannah | **Money** tab → **Ask for money** → **Before: a deposit**, with **No event: share a link** | The collection, with "Link for your group chat" | |
| 2 | Sam | Open the link signed out | The title, amount, date, and a note to check the name in your bank. No PayID | |
| 3 | Sam | **I'm in, $…**, then sign in | "Waiting for Hannah to let you in. You don't owe anything until then." | |
| 4 | Hannah | **Let in** | Sam's page changes without a reload, and now Sam can pay | |
| 5 | Hannah | **Turn off link** | The link says "This link is turned off" to anyone new | |

**Screen parts:** `c/[code].tsx`, `collect/[id].tsx`. **Paths:** COL-H3, COL-H4, COL-H16.

### US-19. Call a collection off

**As** an organiser, **I want** to cancel and keep track of refunds, **so that** everyone is square.

**Start:** the collection from US-18. Sam taps **I've paid Hannah**, and Hannah taps **Got it**.

| # | Who | Do | See | ✓ |
|---|---|---|---|---|
| 1 | Hannah | **Cancel**, confirm | "Cancelled. Refund anyone who paid." | |
| 2 | Sam | Open the collection, then the pay page | "$… refund due from Hannah.", and "Refund due" | |
| 3 | Hannah | Look at Sam's row | Only **Mark refunded**. There's no way to say no: the money is due back | |
| 4 | Hannah | **Mark refunded**, confirm | Sam sees "Refunded" | |

**Paths:** COL-H8, PAY-E9.

---

## F. Money after the event

### US-20. Split a bill by what each person had

**As** the person who paid, **I want** everyone to tick what they had, **so that** I don't work it out.

**Start:** Hannah with a PayID. Gary and Jo are in on the US-4 event.

| # | Who | Do | See | ✓ |
|---|---|---|---|---|
| 1 | Hannah | Event → **Money** → **Ask for money** → **After: a bill** → **Tick what you had** | On iPhone: **Scan a receipt** and **Type it in**. In a browser: no scan, and it says why | |
| 2 | Hannah | **Type it in**. Under **Type or paste the bill**, put `Pizza 24`, `2 beers 26` and `Salad 10` on separate lines, then **Add these lines**. Set **Total (incl. GST)** to 60 | The three lines. Until they add up to the total, you can't send it | |
| 3 | Hannah | **Send to the 2 others who came** (more if others are on the event) | Gary and Jo see "What did you have?" on Home | |
| 4 | Gary | Tick the pizza, and 1 of the 2 beers. **Confirm my items** | Gary's share is $37.00, and Hannah sees it change live | |
| 5 | Jo | Tick the salad and 1 beer, confirm | $23.00, and "All claimed" | |
| 6 | Hannah | **Lock the split** | Who owes what. Gary and Jo get "You owe" | |
| 7 | Gary | Open the bill | **Pay Hannah $37.00** | |

**On an iPhone,** do it again with **Scan a receipt** and a real receipt: the lines should be right or easy to fix. **Also try:** edit a line after sending; only people whose share changed confirm again. Someone who said Can't go shouldn't see the bill at all. **Screen parts:** `DraftEditor`, `ClaimList`, `ShareCard`, `receipt/[id].tsx`. **Paths:** BILL-H1, BILL-H2, BILL-H4, BILL-H7, BILL-H11, SYS-E15.

### US-21. Pay someone back

**As** someone who owes, **I want** to pay and have it counted, **so that** nobody chases me.

**Start:** Gary owes Hannah $37.00 from US-20.

| # | Who | Do | See | ✓ |
|---|---|---|---|---|
| 1 | Gary | **Money** → **Pay** | Hannah's PayID, the reference, and "Check your bank shows Hannah Host" | |
| 2 | Gary | **I've paid Hannah** | "Waiting for Hannah". Gary has no way to confirm it himself | |
| 3 | Hannah | **Money** → **Check** | "Did Gary pay you?" | |
| 4 | Hannah | **Not yet** | Gary owes again, and it says Hannah hasn't received it | |
| 5 | Gary | **I've paid Hannah** again | Waiting again | |
| 6 | Hannah | **Check** → **Yes, it's in** | Settled for both, with a tick | |
| 7 | Sam | Open the address of Gary's pay page | "Nothing to pay here". No PayID | |

**Screen parts:** `PayCard`, `ConfirmPaymentSheet`, `MoneyNeeds`. **Paths:** PAY-H1, PAY-H2, PAY-H4, PAY-H12.

### US-22. Split a cost evenly from the chat

**As** the person who paid for a taxi, **I want** to split it in one line, **so that** it's done before I forget.

**Start:** Hannah with a PayID, in the event's chat.

| # | Who | Do | See | ✓ |
|---|---|---|---|---|
| 1 | Hannah | Send `/split 60 Taxi` | A sheet to check first, with 60.00 filled in. Nothing is sent yet | |
| 2 | Hannah | Untick Jo, then tap **Ask 1 person for about $30.00** | A card in the chat showing who owes what | |
| 3 | Gary | Tap **Pay Hannah $30** on the card | The pay page for $30 | |
| 4 | Jo | Look at the card | "You're not in this one." | |
| 5 | Hannah | **Cancel split**, confirm | "Cancelled", and Gary owes nothing for it | |

**Screen parts:** `AskSheet`, `SplitCard`. **Paths:** CHAT-H4, CHAT-H11, PAY-H13.

### US-23. See who owes what

**As** anyone, **I want** one page for all my money, **so that** I know where I stand.

**Start:** Jo still owes Hannah $23.00 from US-20.

| # | Who | Do | See | ✓ |
|---|---|---|---|---|
| 1 | Jo | Open **Money** | What Jo owes in total, and Hannah under People | |
| 2 | Jo | Tap Hannah | What's open, what's settled, and the history with dates | |
| 3 | Hannah | **Money** → Jo → **Remind** | A message to share with Jo yourself. wya doesn't send it | |
| 4 | Sam | Open **Money** | "You're all square", if nothing is owed | |

**Screen parts:** `AmountTotal`, `PeopleList`, `PersonView`. **Paths:** PAY-H3, PAY-H7 to PAY-H9.

---

## G. Every day

### US-24. Know what's next and what needs me

**As** someone with a few plans, **I want** Home to tell me what matters, **so that** I don't miss anything.

**Start:** Gary, going to one event and with something to answer or pay.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | Open Home | "Next up" with the soonest event and a countdown | |
| 2 | Look at "Needs you" | One row per kind of job. Each opens the right page | |
| 3 | Finish one job and come back | Its row is gone | |
| 4 | Tap **All events**, and try each of the four tabs | Upcoming, Hosting, Invites, and Past grouped by month. Back returns to Home | |
| 5 | Sign in as someone with nothing planned | "nothing planned" and **Plan something** | |

**Screen parts:** `home.tsx`, `NextUp`, `NeedsYou`, `events.tsx`. **Paths:** HOME-H2, HOME-H3, HOME-H8, HOME-H12.

### US-25. Catch up on what changed

**As** a guest or host, **I want** a list of what happened, **so that** I can catch up later.

**Start:** Hannah, after the stories above.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | Open Activity (the bell on Home, or the top bar on a laptop) | Answers, requests and payments, under Today and Earlier | |
| 2 | Tap a few different kinds | Each opens the event, bill or payment it's about | |
| 3 | **Mark all read** | The badge clears | |

**Screen parts:** `activity.tsx`. **Paths:** HOME-H4, PAY-H10.

---

## H. Your account

### US-26. Make it mine

**As** a user, **I want** to change my name, photo and colours, **so that** friends recognise me.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | **You** → your photo, pick a new one | It changes here and in the chat | |
| 2 | Tap your name, change it, **Save** | The new name everywhere | |
| 3 | **Appearance** → Light, Dark, Auto | It changes at once and stays after a reload | |
| 4 | Turn **Email reminders** off and on | It stays how you left it | |
| 5 | Open **Privacy** and **Support** | Both pages open | |

**Screen parts:** `account.tsx`. **Paths:** ACC-H1, ACC-H6, ACC-H12, ACC-H15.

### US-27. Change my email or set a password

**As** a user, **I want** to change how I sign in, **so that** I can keep my account.

**Start:** a real account, because both send a code. Test accounts get no mail.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | **You** → **Password**, type a new one, **Email me a code**, enter it, **Save password** | "Password set". It works the next time you sign in | |
| 2 | **You** → your name → **Change email**, **Send codes**, enter each code | "Email changed", with the same events and money | |

**Screen parts:** `ChangeEmail`, `account.tsx`. **Paths:** ACC-H2, ACC-H13.

### US-28. Leave and take my data

**As** a user, **I want** to delete my account, **so that** wya keeps nothing it shouldn't.

**Start:** a throwaway account. **Never delete Hannah, Gary, Jo or Sam.**

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | **You** → **Download my data** | A file, or the share sheet on iPhone | |
| 2 | While you host an upcoming event, **Delete account** | "Delete your upcoming events first" | |
| 3 | Delete the event, then **Delete account** and confirm | You're signed out | |
| 4 | Sign in with the same address | A new, empty account | |
| 5 | As someone it chatted or split money with, look again | Payments still show, as "Deleted user" | |

**Screen parts:** `DeleteAccount`. **Paths:** ACC-H4, ACC-H5, ACC-E13 to ACC-E16.

---

## I. Keeping it safe

### US-29. Report something

**As** a guest, **I want** to report a message, photo or person, **so that** the wya team can look at it.

**Start:** Hannah and Gary, both in on the US-4 event, with a message and a photo from each.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | As Gary, open **Chat** and tap **•••** beside Hannah's message, then **Report message** | Types to pick from. It says only the wya team sees this, because Hannah hosts. **Send report** waits for a type | |
| 2 | Pick a type, add a note, **Send report**, **Done** | "Report sent". The message becomes "You reported a message" with **Show** | |
| 3 | Tap **Show**, then **•••** again | The message is back with **Hide**. The menu says "You've reported this" | |
| 4 | Open Hannah's photo → **•••** → **Report photo** and send it | Its tile says "You reported it" | |
| 5 | Turn the network off and report a person from **Who's going** | It says the report hasn't been sent. What you picked stays, with **Try again** | |

**Screen parts:** `SafetySheet`, `CoveredLine`, `PhotoViewer`. **Paths:** CHAT-H22, CHAT-H23, CHAT-E47.

### US-30. Hide someone

**As** a guest, **I want** to stop seeing one person's messages and photos, **so that** I can stay in the plan.

**Start:** as US-29, with Jo in too.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | As Gary, **•••** beside Jo's message → **Hide Jo** → **Hide** | Each of Jo's messages becomes a line with **Show**. Jo isn't told | |
| 2 | Open **Photos** | Jo's tiles say "From Jo", with **Show** | |
| 3 | Open **Who's going** | Jo is marked "Hidden" | |
| 4 | **You** → **Hidden people** → **Stop hiding** | Jo's messages and photos are back, with no question asked | |

**Screen parts:** `SafetySheet`, `account.tsx`. **Paths:** CHAT-H24, CHAT-H25, CHAT-E48.

### US-31. The host removes someone from chat or photos

**As** a host, **I want** to turn off chat or photos for one person, **so that** the rest of us can carry on.

**Start:** Hannah hosting, Sam in, with a message from Sam.

| # | Do | See | ✓ |
|---|---|---|---|
| 1 | As Hannah, **•••** beside Sam's message → **Remove Sam from chat** → **Remove** | Sam's messages stay. **Who's coming** says "Removed from chat" under Sam | |
| 2 | As Sam, open the event | The Chat row says "Off for you", and Chat says Hannah turned it off. The rest of the event works | |
| 3 | As Hannah, do the same for photos from **Who's coming** → **•••** | Sam sees "Photos are off for you" | |
| 4 | As Hannah, **•••** on Sam → **Let Sam back into chat** and into photos | No question asked. Both work again for Sam | |

**Screen parts:** `SafetySheet`, `GuestSheet`, `EventRows`, `EventChat`, `AlbumTab`. **Paths:** CHAT-H26, CHAT-E46, CHAT-E49.

---

## Not testable yet

Don't report these as bugs.

| Story | Waiting for |
|---|---|
| The wya team blocks an account | Nothing to tap: the team does it in the Supabase SQL Editor ([how](../supabase/CLAUDE.md#blocking-an-account-from-all-of-wya-564)) |
| The wya team gets each report by email | [#100](https://github.com/aveturi14/wya/issues/100): built, switched off until the Gmail credential is added ([#167](https://github.com/aveturi14/wya/issues/167)) |
| Get a reminder by email | [#100](https://github.com/aveturi14/wya/issues/100): built, switched off until the Gmail credential is added ([#167](https://github.com/aveturi14/wya/issues/167)) |
| The team hears about a crash | [#56](https://github.com/aveturi14/wya/issues/56): built, waiting for the Sentry account |

## Keeping this true

A pull request that changes what someone taps or sees updates the story here, as well as its diagram in `flows/`. Story numbers don't change: add new ones at the end, and mark old ones "removed".

Written from the code on `main` at `5274d46` (1 January 2027).
