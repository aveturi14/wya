# Dues and pay

Paying someone back and being paid: the Money tab (two totals, Needs you, one row per person, and one person's page), the pay page for one debt, PayID transfers made outside wya, and the report → confirm or dispute flow. Only the person being paid can confirm a payment. wya never holds or moves money.

Sources: `src/app/(tabs)/money.tsx`, `src/app/money/[id].tsx`, `src/components/money/` (`people.ts`: grouping, totals, Needs you, history, Remind; `MoneyNeeds`, `PeopleList`, `PersonView`), `src/app/dues.tsx` (redirect), `src/components/dues/ConfirmPayments.tsx` (`ConfirmPaymentSheet`), `src/lib/dues.ts` (`useDues`), `src/app/pay/[id].tsx`, `src/components/dues/PayCard.tsx` (hands split debts to `PayIdCard`), `src/components/collect/PayIdCard.tsx` (`claim`), `src/hooks/useObligations.ts`, `src/lib/payments/payid.ts`, `src/lib/payments/index.ts`, `src/lib/payidPrompt.ts` (`offerPayidSetup`), `src/components/dues/GetPaidCard.tsx`, `src/lib/notifications.ts` (`notificationHref`), `src/app/(tabs)/home.tsx` (Needs you). Database: `get_my_dues` (`20261219000000_dues_include_collections.sql`), `get_my_obligations` (`20261021000000_collections.sql`), `get_payment_instructions`, `obligation_for` (`20261011000000_pledges.sql`), `claim_paid`, `confirm_received` (`20261207000000_payid_confirmation.sql`), `dispute_payment` (`20261210071359_confirmed_payments_final.sql`), `waive_obligation` (`20261210074535_serialize_payment_waivers.sql`), `notify_obligation_change` (`20261021000000_collections.sql`), `log_obligation_event` and `obligation_events` (`20261209000300_payment_history.sql`), `cancel_split` (`20261017000300_splits.sql`), `delete_my_account` (`20261210000100_delete_waiting_requests.sql`), email queue (`20261209000400_email_queue.sql`).

Kinds of debt: `split` (an even split, or a locked bill, which Money calls a bill) and `collect` (a collection; Money counts it, and its confirm and refund steps are in [collections.md](collections.md)). `pledge` debts, `waive_all` (pledges only), excuses and the wallet are switched off and left out.

Legend: [README](README.md#how-to-read-these).

## Who can reach what

| Who | Money tab | Pay page `/pay/<id>` | Money actions |
|---|---|---|---|
| Signed out | Login first (root layout) | Login, then back here | All refused: `claim_paid`, `confirm_received`, `dispute_payment` need a session (PAY-H12) |
| Signed in, not on the debt (third party, stranger) | Only their own rows | "Nothing to pay here" (PAY-E1) | `obligation_for` refuses with 42501 (PAY-E4); no PayID (PAY-H12) |
| The one who owes (debtor) | "you owe" on their row; Pay under Needs you | PayID card while owed or disputed | `claim_paid` |
| The person being paid (payee: split payer, collection organiser) | "owes you" on their row; reports under Needs you with Check; Remind on their page | "Nothing to pay here": the page is only for the debtor | `confirm_received`, `dispute_payment`, `waive_obligation` (API only) |
| Code-only guest account (no password) | Same as any signed-in person | Same | Same (PAY-H14) |

## 1. The Money tab and the pay page

```mermaid
flowchart TD
  %% src: src/app/(tabs)/money.tsx; src/components/money/people.ts groupPeople, moneyTotals, needsYou; src/lib/dues.ts useDues reads get_my_dues plus reported, unconfirmed ids from obligations
  E1(["Money in the phone or desktop bar"]) -->|"tap"| dues
  old(["Saved /dues link, Activity: X says they paid you"]) -->|"redirect"| dues
  dues["Money"] -->|"opens"| ld2[["useDues: get_my_dues (bills, splits, collections), then marks reported, unconfirmed rows as awaiting; reloads on focus"]]:::sys
  ld2 -->|"still loading"| spin["Spinner"]
  ld2 -->|"either read fails on the first load"| PAYE8["PAY-E8: Couldn't load your money, with Try again"]:::err
  ld2 -->|"no rows"| PAYH7["PAY-H7: $0.00 and $0.00, You're all square"]
  ld2 -->|"rows"| grp[["Grouped by person; open and awaiting amounts netted per person; bills being split stay out as estimates"]]:::sys
  grp -->|"open and awaiting amounts added up by direction, not netted"| tot["MON-H1: You owe and Owed to you totals, in Geist Mono"]
  grp -->|"something to do"| need{"Needs you"}
  ask[["get_my_collections: refunds asked for"]]:::sys --> need
  need -->|"Gus asked for $60 back: Answer"| col3(("MON-H4: /collect/id, the answer open"))
  need -->|"I owe, owed or disputed"| r3["Pay X: opens /pay/id"]
  need -->|"X says they paid me, split or bill"| cp(("Did X pay you? sheet: section 3"))
  need -->|"X says they paid me, a collection"| colp(("/collect/id: collections.md"))
  need -->|"bill being split, not confirmed"| tick["What did you have?: opens the receipt"]
  grp -->|"each person"| prow["Row: name, N open or waiting for you, amount with you owe, owes you or square"]
  prow -->|"tap, phone"| pp["MON-H2: /money/id, one person"]
  prow -->|"click, laptop"| side["MON-H3: the person opens on the right; the list stays"]
  pp & side --> pv["Big amount in words; Open and Settled items, each with event, reason and status; short history"]
  pv -->|"they owe me, not reported"| rem["Remind: share sheet with each amount, what for and a pay link; on the web, copied"]
  pv -->|"tap an item"| itm{"Item"}
  itm -->|"a collection"| colp
  itm -->|"X says they paid me"| cp
  itm -->|"a bill"| rcpt["The receipt"]
  itm -->|"I owe"| r3
  pp -->|"id with nothing between us"| MONE1["MON-E1: Nothing between you, Back to Money"]:::err

  %% src: src/app/pay/[id].tsx; root layout sends signed-out visitors to Login with returnTo
  P0(["Link to /pay/id: section 5"]) --> sgn{"Signed in?"}
  sgn -->|"no"| login(("Login, then back here: auth.md"))
  sgn -->|"yes"| ld[["useObligations: get_my_obligations"]]:::sys
  ld -->|"not loaded yet"| spin2["Spinner"]
  ld -->|"read fails"| PAYE12["PAY-E12: Couldn't load this payment; Try again"]:::err
  ld -->|"loaded"| mine{"A debt with this id where I'm the one who owes?"}
  mine -->|"no: not mine, wrong id, I'm the one owed, or a collect share closed after leaving or closing unpaid"| PAYE1["PAY-E1: Nothing to pay here. This link isn't for you, or it's already been dealt with"]:::err
  mine -->|"yes"| st{"Status"}
  st -->|"paid, refunded"| s1["Refunded"]
  st -->|"paid, confirmed"| s2["Confirmed"]
  st -->|"paid, not confirmed"| s3["Waiting for X. It counts once X confirms"]
  st -->|"paid, refund asked, not sent yet"| PAYE9["PAY-E9: Refund asked, or Refund due after a cancel or a missed deadline"]
  st -->|"paid, refund refused"| s5["No refund"]
  st -->|"waived"| s4["Nothing owed. X let you off"]
  st -->|"owed or disputed"| kind{"Kind"}
  kind -->|"collect"| card(("PayID card: section 2"))
  kind -->|"split or bill"| pc["PayCard"] -->|"split debt"| card
  r3 --> P0
  st -.->|"footer"| foot["See the collection for a collect share, otherwise Open the event"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Paying by PayID

```mermaid
flowchart TD
  %% src: src/components/collect/PayIdCard.tsx; get_payment_instructions returns the payee's PayID only while owed or disputed
  C(["PayID card"]) --> gi[["get_payment_instructions, again whenever the status changes"]]:::sys
  gi -->|"loading"| load["Payment details are loading"]
  gi -->|"offline or read fails"| retry["Couldn't load payment details; Try again"]
  gi -->|"payee has a PayID"| info["Amount, PayID, description reference WYA-xxxxxx, a Copy button on each row, bank steps, check the name your bank shows"]
  gi -->|"payee has no PayID, e.g. deleted account"| PAYE2["PAY-E2: Ask X for their PayID"]:::err
  C -.->|"status disputed"| dmsg["X hasn't received your payment. Check the transfer went through"]
  info -->|"tap one row"| one["That value on the clipboard; the row says Copied for 1.5 s"]
  info -->|"pays in their own bank app, outside wya"| bank(("Bank transfer"))
  bank -->|"back in wya: I've paid"| cl[["claim_paid"]]:::sys
  PAYE2 -->|"paid by another method; I've paid (#234)"| cl
  retry -->|"Try again"| gi
  cl -->|"already paid: double tap, two devices"| same(("No change"))
  cl -->|"not owed or disputed, e.g. waived meanwhile"| PAYE3["PAY-E3: Nothing to pay here"]:::err
  cl -->|"not my debt"| PAYE4["PAY-E4: 42501 Not found"]:::err
  PAYE3 & PAYE4 -->|"shown as"| alert1["Alert: Couldn't save that, with the reason"]
  cl -->|"ok"| rep[["status paid, paid_via payid, confirmed_at cleared; history logs reported; payee told: payment_claimed, or collect_paid for a collection; email queued, nothing sends yet"]]:::sys
  rep -->|"then"| waiting(("Waiting for X to confirm"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Confirming or disputing (the person paid)

```mermaid
flowchart TD
  %% src: src/components/dues/ConfirmPayments.tsx ConfirmPaymentSheet, split debts only; collections use their own page. Opened from Money: Needs you, or an item on a person's page
  N(["Activity: X says they paid you, opens Money"]) -->|"tap"| K
  K(["Did X pay you? with what for and the reference"]) -->|"Yes, it's in"| cr[["confirm_received"]]:::sys
  cr -->|"not marked paid: not_claimed"| PAYE5["PAY-E5: They haven't said they've paid yet"]:::err
  cr -->|"not the payee"| PAYE4b["PAY-E4: 42501 Not found"]:::err
  cr -->|"already confirmed"| same(("No change"))
  cr -->|"ok"| ok[["confirmed_at set; history logs confirmed"]]:::sys
  ok -->|"then"| done(("Confirmed for both people"))
  ok -.->|"split or bill"| PAYH11["PAY-H11: The payer gets no notification; their row turns Confirmed on the next load"]

  K -->|"Not yet"| dp[["dispute_payment"]]:::sys
  dp -->|"not marked paid"| PAYE6["PAY-E6: Only a payment marked as paid can be disputed"]:::err
  dp -->|"ok"| dis[["status disputed, paid and confirmed times cleared; history logs disputed; payer told payment_disputed; email queued"]]:::sys
  dis -->|"then"| again(("Payer sees: hasn't received your payment; pays and reports again"))

  dp -->|"already confirmed"| PAYE7["PAY-E7: This payment has already been confirmed"]:::err
  PAYE7 -->|"unchanged; no new history or notification"| done
  PAYE5 & PAYE6 & PAYE7 & PAYE4b -->|"shown as"| alert2["Alert: Couldn't save that, with the reason"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Payment history

```mermaid
flowchart LR
  %% src: 20261209000300_payment_history.sql, trigger obligation_event_log after update on obligations
  o1["owed"] -->|"claim_paid"| o2["paid, not confirmed"]
  o2 -->|"confirm_received"| o3["paid, confirmed"]
  o2 -->|"dispute_payment"| o4["disputed"]
  o4 -->|"claim_paid again"| o2
  o1 -->|"cancel_split, cancel_receipt"| o5["waived"]
  o4 -->|"cancel_split"| o5
  o1 -->|"the person owed deletes their account"| o5
  log[["Each step writes obligation_events: reported, confirmed, disputed, and for a collection refund_requested, refund_refused, refunded, with who and when. Readable by the two people only; nobody writes it directly; it outlives a deleted account. No screen shows it yet"]]:::sys
  o2 -.-> log
  o3 -.-> log
  o4 -.-> log

  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 5. Getting to the pay page, and where Activity items go

```mermaid
flowchart TD
  %% src: src/app/(tabs)/home.tsx needsYou; src/app/(tabs)/money.tsx, src/components/money; src/components/chat/SplitCard, ReceiptCard; src/app/receipt/[id].tsx; src/components/receipts/BillsTab; src/components/collect/CollectCard; src/app/collect/[id].tsx
  n1(["Home, Needs you: You owe X, or Pay X for a collection; disputed says X hasn't received it"]) -->|"Pay"| pay(("/pay/id: section 1"))
  n2(["Money: Pay X under Needs you, or an item I owe on a person's page"]) -->|"tap"| pay
  n3(["Split card in the chat: Pay"]) -->|"tap"| pay
  n4(["Bill card, bill page or Money tab: Pay X"]) -->|"tap"| pay
  n5(["Collection card or page: I'm in, then Pay X"]) -->|"tap"| pay

  %% src: src/lib/notifications.ts notificationHref; notify_obligation_change writes the rows
  a1(["Activity item"]) -->|"tap"| typ{"Type"}
  typ -->|"split_owed, or payment_disputed on a split"| pay
  typ -->|"payment_claimed"| duesp(("Money: Needs you, Check"))
  typ -->|"anything on a collection, including payment_disputed on a share"| col(("/collect/id: collections.md"))
  typ -->|"debt_waived on a split"| ev(("The event page"))
  PAYH10["PAY-H10: Every way in lands on the debtor's pay page, Money, the collection or the event"]
  pay -.->|"all of these"| PAYH10

  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. Letting someone off

```mermaid
flowchart TD
  %% src: cancel_split (20261017000300_splits.sql), cancel_receipt (20261017001000_receipts.sql), delete_my_account (20261210000100_delete_waiting_requests.sql), waive_obligation (20261210074535_serialize_payment_waivers.sql)
  W1(["Payer cancels a split or a bill: chat.md, bills.md"]) -->|"cancel"| cw[["PAY-H13: owed or disputed debts become waived; a reported payment is left waiting for confirmation"]]:::sys
  W2(["The person owed deletes their account: account.md"]) -->|"delete"| dw[["Their open split and bill debts become waived; collect shares aren't touched"]]:::sys
  W3(["waive_obligation through the API: no screen offers it for splits"]) -->|"call"| wo[["waive_obligation, row locked first"]]:::sys
  wo -->|"not the person owed"| e4["PAY-E4: 42501 Not found"]:::err
  wo -->|"a collect share"| PAYE10["PAY-E10: collect_not_waivable: cancel the collection, or mark the share refunded"]:::err
  wo -->|"reported, confirmed or already waived"| PAYE11["PAY-E11: This is already settled"]:::err
  wo -->|"owed or disputed"| wv[["waived"]]:::sys
  cw & dw & wv -->|"status becomes waived"| told[["debt_waived to the one who owed; no history row"]]:::sys
  told -->|"seen as"| off(("Money item: Let off; pay page: Nothing owed"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Clipboard:** `expo-clipboard` on both; the web needs a secure context (https), which `wya.expo.app` is.
- **Bank app:** wya doesn't open a bank app or deep link on either platform (PayID has no `deepLink`); the person switches apps themselves.
- **Money:** phones show the list, and a person on their own page (`/money/<id>`); laptops (≥ 1024px) show people on the left and the selected person on the right. Remind opens the share sheet on iPhone; most desktop browsers have none, so the message is copied instead.
- **Pay page and one person's layout:** desktop keeps the top bar (`WithTopBar`); phones hide the tab bar (`withTabBar={false}`).
- **Alerts:** `showAlert` and `confirmAction` (`src/lib/alert.ts`) use the browser's dialogs on the web and native alerts on iPhone. The only haptic on this path is the success tap when the person being paid confirms (M13), iPhone only.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| PAY-H1 | Guest reports paid, payee confirms | Confirmed for both; history in order | `phase8/test_8_03_splits.py` ("Jo taps I've paid", "Gary confirms it arrived", "the history keeps reports, dispute and final confirmation in order"); `ios/split_bill.py` |
| PAY-H2 | Payee says not received, payer pays again | Disputed, then reported, then confirmed | `test_8_03` ("Gary disputes an unconfirmed payment", "Jo reports the payment again"); `ios/split_bill.py` |
| PAY-H3 | Money lists bills, splits and collections; Needs you offers Pay, Check and Tick | Rows with the right state | `test_8_18_receipts.py` ("Jo's dues…", "Gary's dues…"); `test_s1_1_collections.py` ("Gary's collect share is in his dues…", "…and in Hannah's", "…and not in a stranger's"); `rls_check.py` ("Money tab: collect shares are in get_my_dues"); `tests/components/money/people.test.tsx`, `MoneyTab.test.tsx` (Needs you) |
| PAY-H4 | Payer sees the payee's PayID while owing | Instructions returned | `test_8_03` ("Jo sees Gary's PayID to pay him"); `test_s1_1_collections.py` ("Gary gets Hannah's PayID while he owes") |
| PAY-E1 | Pay link for someone else's debt, as the payee, or for a removed collect share | "Nothing to pay here" | none for the screen; `test_8_03` ("logged-out visitors get nothing") |
| PAY-E2 | Payee has no PayID | "Ask X for their PayID"; I've paid stays available (#234); only the recipient confirms | `test_payment_without_payid.py` (report, pending status, recipient-only confirmation and PayID restoration) |
| PAY-E3 | Report on a waived or settled debt | "Nothing to pay here" | none |
| PAY-E4 | Report, confirm, dispute or waive someone else's debt | 42501 | `rls_check.py` ("only the guest can say they've paid", "only the host can dispute"); `test_s1_1_collections.py` ("Gary can't confirm his own payment") |
| PAY-E5 | Confirm before it's reported, or after a dispute | `not_claimed` | `test_s1_1_collections.py` ("can't confirm before they say they've paid"); `test_8_03` ("a disputed payment can't be confirmed") |
| PAY-E6 | Dispute something not reported | Refused | `test_8_03` ("only the person owed can dispute it") |
| PAY-E7 | Dispute or waive a confirmed payment through the API, including a waiting waiver | Refused; confirmation, history and funding unchanged (#233) | `test_8_03` ("Gary can't dispute a confirmed split payment"); `test_s1_1` ("a confirmed collect payment can't be disputed"); `rls_check.py` ("the recipient cannot reopen a confirmed debt", "the recipient cannot waive a confirmed debt"); `waive_payment_concurrency.py` (waiting waiver preserves the complete debt and history) |
| PAY-H5 | History is private and append-only | Two people read it; nobody writes it | `test_8_03` ("a stranger sees none of it", "nobody can write to the history directly"); `delete_account.py` ("…its history outlives the deleted account") |
| PAY-H6 | "You owe" email queued, no reminder while awaiting | Outbox rules | `email_queue.py` |
| PAY-H7 | Money with nothing on it | $0.00 twice and "You're all square" | `tests/components/money/MoneyTab.test.tsx` |
| PAY-E8 | Money fails to load the first time | "Couldn't load your money" with Try again; a failed reload keeps what's shown | `tests/components/money/MoneyTab.test.tsx`, `tests/components/lib/dues.test.tsx` |
| PAY-H8 | The person being paid opens Money | "owes you" rows; reported payments under Needs you with Check (a collection's opens its page) | `test_8_18_receipts.py` ("Gary's dues: Hannah and Jo owe him $37.40 and $39.60") for the data; `tests/components/money/MoneyTab.test.tsx` |
| PAY-H9 | Open an item on a person's page | The receipt for a bill, the collection, the pay page, or the Did X pay you? sheet | `test_8_18_receipts.py` ("Jo's dues: she owes Gary $39.60 for the bill, with her 2 items and $3.60 of extras") for the data; `tests/components/money/MoneyTab.test.tsx` (opens the receipt) |
| PAY-E9 | Debtor opens the pay page for a collect share after asking for a refund | "Refund asked", "Refund due" after a cancel or a missed deadline, or "No refund"; never Settled | `PayScreen.test.tsx` ("PAY-E9 …") |
| PAY-H10 | Every entry point and Activity item about a debt | Opens the pay page, Money, the collection or the event as drawn | none |
| PAY-H11 | Payee confirms a split or bill payment | Confirmed; the payer isn't notified | none |
| PAY-H12 | Signed-out visitor or stranger tries a money action or asks for a PayID | Refused | `rls_check.py` ("logged-out visitors can't call claim_paid", "…confirm_received", "…dispute_payment", "nobody else gets the PayID"); `test_s1_1_collections.py` ("Jo can't read Gary's payment instructions") |
| PAY-H13 | Payer cancels a split | Open debts waived; the one who owed is told | `test_8_03` ("the payer cancels it", "…and its debts are waived") |
| PAY-E10 | Waive a collect share | `collect_not_waivable` | `test_s1_1_collections.py` ("no 'let off' on a collect debt either") |
| PAY-E11 | Waive a reported, confirmed or already waived debt | "This is already settled" | `waive_payment_concurrency.py` (a stale waiver refuses after confirmation) |
| PAY-E12 | Pay page obligations fail to load | "Couldn't load this payment" with Try again | `tests/components/pay/PayScreen.test.tsx` |
| PAY-H14 | A code-only guest asks to be paid and confirms the money arrived | Works as for any account | `code_only_account.py` ("a code account can ask to be paid", "...and confirm the money arrived") |
| MON-H1 | Totals and people rows | Each person netted, with you owe / owes you in words; the two totals count each direction in full (money both ways with one person is in both), collections included | `tests/components/money/people.test.tsx`, `MoneyTab.test.tsx` ("money both ways with one person counts in full in each total") |
| MON-H2 | One person on a phone | Big amount in words, open and settled items with event and reason, short history; Remind only while they owe you, share sheet or copied on the web | `tests/components/money/MoneyTab.test.tsx`, `people.test.tsx` |
| MON-H3 | Money on a laptop | People left, the selected person right, without leaving the page | `tests/components/money/MoneyTab.test.tsx` |
| MON-H4 | Someone asks for their money back | A row under Needs you with Answer, even when everything else is square; in neither total | `tests/components/money/MoneyTab.test.tsx` ("MON-H4 …") |
| MON-E1 | A person's page with nothing between you | "Nothing between you", Back to Money | `tests/components/money/MoneyTab.test.tsx` |
