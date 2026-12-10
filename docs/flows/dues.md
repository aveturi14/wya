# Dues and pay

Paying someone back and being paid: the Your dues list, the pay page for one debt, PayID transfers made outside wya, and the report → confirm or dispute flow. Only the person being paid can confirm a payment. wya never holds or moves money.

Sources: `app/dues.tsx`, `components/dues/DuesPanel.tsx`, `components/dues/ConfirmPayments.tsx`, `app/pay/[id].tsx`, `components/pledges/PayCard.tsx` (hands split debts to `PayIdCard`), `components/collect/PayIdCard.tsx` (`claim`), `hooks/useObligations.ts`, `lib/payments/payid.ts`, `lib/payidPrompt.ts` (`offerPayidSetup`), `components/pledges/GetPaidCard.tsx`. Database: `get_my_dues` (`20261021000000_collections.sql`), `get_my_obligations`, `get_payment_instructions`, `obligation_for` (`20261011000000_pledges.sql`), `claim_paid`, `confirm_received` (`20261207000000_payid_confirmation.sql`), `dispute_payment` (`20261210071359_confirmed_payments_final.sql`), `waive_obligation` (`20261210074535_serialize_payment_waivers.sql`), `log_obligation_event` and `obligation_events` (`20261209000300_payment_history.sql`), email queue (`20261209000400_email_queue.sql`).

Kinds of debt: `split` (an even split or a locked bill) and `collect` (a collection; its confirm and refund steps are in [collections.md](collections.md)). `pledge` debts are switched off and left out.

Legend: [README](README.md#how-to-read-these).

## 1. Your dues and the pay page

```mermaid
flowchart TD
  %% src: app/dues.tsx, DuesPanel; entry points listed in each file's code comments
  E1(["You tab: Your dues"]) --> dues
  E2(["Bills tab: All your dues"]) --> dues
  dues["Your dues: who you owe, who owes you, and why"] --> row{"Row state"}
  row -->|"pending bill, not ticked"| r1["Pick what you had: opens the receipt"]
  row -->|"pending bill, ticked, not confirmed"| r2["Confirm amount: opens the receipt"]
  row -->|"owed or disputed, I owe"| r3["Pay: opens /pay/id"]
  row -->|"awaiting: I said I paid"| r4["Awaiting confirmation"]
  row -->|"paid and confirmed"| r5["Confirmed"]
  row -->|"waived"| r6["Let off"]
  dues -->|"someone says they paid me, split debts"| cp(("Check your bank card: section 3"))

  %% src: app/pay/[id].tsx; root layout sends signed-out visitors to Login with returnTo
  P0(["Link to /pay/id: Needs you, Activity, a card, an email"]) --> sgn{"Signed in?"}
  sgn -->|"no"| login(("Login, then back here: auth.md"))
  sgn -->|"yes"| ld[["useObligations: get_my_obligations"]]:::sys
  ld --> mine{"A debt with this id where I'm the one who owes?"}
  mine -->|"no: not mine, wrong id, or I'm the one owed"| PAYE1["PAY-E1: Nothing to pay here. This link isn't for you, or it's already been dealt with"]:::err
  mine -->|"yes"| st{"Status"}
  st -->|"paid, refunded"| s1["Refunded"]
  st -->|"paid, confirmed"| s2["Confirmed"]
  st -->|"paid, not confirmed"| s3["Waiting for X. It counts once X confirms"]
  st -->|"waived"| s4["Nothing owed. X let you off"]
  st -->|"owed or disputed"| card(("PayID card: section 2"))
  r3 --> P0

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Paying by PayID

```mermaid
flowchart TD
  %% src: components/collect/PayIdCard.tsx; get_payment_instructions returns the payee's PayID only while owed or disputed
  C(["PayID card"]) --> gi[["get_payment_instructions"]]:::sys
  gi -->|"payee has a PayID"| info["Amount, PayID, description reference WYA-xxxxxx, Copy all, bank steps, check the name your bank shows"]
  gi -->|"payee has no PayID, e.g. deleted account"| PAYE2["PAY-E2: Ask X for their PayID"]:::err
  C -.->|"status disputed"| dmsg["X hasn't received your payment. Check the transfer went through"]
  info -->|"Copy all"| clip["Clipboard: PayID, amount, description"]
  info -->|"pays in their own bank app, outside wya"| bank(("Bank transfer"))
  bank -->|"back in wya: I've paid"| cl[["claim_paid"]]:::sys
  PAYE2 -->|"paid by another method; I've paid (#234)"| cl
  cl -->|"already paid: double tap, two devices"| same(("No change"))
  cl -->|"not owed or disputed, e.g. waived meanwhile"| PAYE3["PAY-E3: Nothing to pay here"]:::err
  cl -->|"not my debt"| PAYE4["PAY-E4: 42501 Not found"]:::err
  cl -->|"ok"| rep[["status paid, paid_via payid, confirmed_at cleared; history logs reported; payee told; email queued, nothing sends yet"]]:::sys
  rep --> waiting(("Waiting for X to confirm"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Confirming or disputing (the person paid)

```mermaid
flowchart TD
  %% src: components/dues/ConfirmPayments.tsx, split debts; collections use their own page
  K(["Check your bank: X says they paid you"]) -->|"Got it"| cr[["confirm_received"]]:::sys
  cr -->|"not marked paid: not_claimed"| PAYE5["PAY-E5: They haven't said they've paid yet"]:::err
  cr -->|"not the payee"| PAYE4b["PAY-E4: 42501 Not found"]:::err
  cr -->|"already confirmed"| same(("No change"))
  cr -->|"ok"| ok[["confirmed_at set; history logs confirmed"]]:::sys
  ok --> done(("Confirmed for both people"))

  K -->|"Not received, then confirm"| dp[["dispute_payment"]]:::sys
  dp -->|"not marked paid"| PAYE6["PAY-E6: Only a payment marked as paid can be disputed"]:::err
  dp -->|"ok"| dis[["status disputed, paid and confirmed times cleared; history logs disputed; payer told"]]:::sys
  dis --> again(("Payer sees: hasn't received your payment; pays and reports again"))

  dp -->|"already confirmed"| PAYE7["PAY-E7: This payment has already been confirmed"]:::err
  PAYE7 -->|"unchanged; no new history or notification"| done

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
  log[["Each step writes obligation_events: reported, confirmed, disputed, with who and when. Readable by the two people only; nobody writes it directly; it outlives a deleted account"]]:::sys
  o2 -.-> log
  o3 -.-> log
  o4 -.-> log

  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Clipboard:** `expo-clipboard` on both; the web needs a secure context (https), which `wya.expo.app` is.
- **Bank app:** wya doesn't open a bank app or deep link on either platform; the person switches apps themselves.
- **Pay page layout:** desktop keeps the top bar (`WithTopBar`).

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| PAY-H1 | Guest reports paid, payee confirms | Confirmed for both; history in order | `phase8/test_8_03_splits.py` ("Jo taps I've paid", "Gary confirms it arrived", "the history keeps reports, dispute and final confirmation in order"); `ios/split_bill.py` |
| PAY-H2 | Payee says not received, payer pays again | Disputed, then reported, then confirmed | `test_8_03` ("Gary disputes an unconfirmed payment", "Jo reports the payment again"); `ios/split_bill.py` |
| PAY-H3 | Your dues lists bills, splits and collections | Rows with the right state | `test_8_18_receipts.py` ("Jo's dues…", "Gary's dues…"); `test_s1_1_collections.py` ("collect shares stay out of the wallet's dues list") |
| PAY-H4 | Payer sees the payee's PayID while owing | Instructions returned | `test_8_03` ("Jo sees Gary's PayID to pay him"); `test_s1_1_collections.py` ("Gary gets Hannah's PayID while he owes") |
| PAY-E1 | Pay link for someone else's debt, or as the payee | "Nothing to pay here" | none for the screen; `test_8_03` ("logged-out visitors get nothing") |
| PAY-E2 | Payee has no PayID | "Ask X for their PayID"; I've paid stays available (#234); only the recipient confirms | `test_payment_without_payid.py` (report, pending status, recipient-only confirmation and PayID restoration) |
| PAY-E3 | Report on a waived or settled debt | "Nothing to pay here" | none |
| PAY-E4 | Report or confirm someone else's debt | 42501 | `rls_check.py` ("only the guest can say they've paid"); `test_s1_1_collections.py` ("Gary can't confirm his own payment") |
| PAY-E5 | Confirm before it's reported | `not_claimed` | `test_s1_1_collections.py` ("can't confirm before they say they've paid") |
| PAY-E6 | Dispute something not reported | Refused | `test_8_03` ("only the person owed can dispute it") |
| PAY-E7 | Dispute or waive a confirmed payment through the API, including a waiting waiver | Refused; confirmation, history and funding unchanged (#233) | `test_8_03` ("Gary can't dispute a confirmed split payment"); `test_s1_1` ("a confirmed collect payment can't be disputed"); `rls_check.py` ("the recipient cannot reopen a confirmed debt", "the recipient cannot waive a confirmed debt"); `waive_payment_concurrency.py` (waiting waiver preserves the complete debt and history) |
| PAY-H5 | History is private and append-only | Two people read it; nobody writes it | `test_8_03` ("a stranger sees none of it", "nobody can write to the history directly"); `delete_account.py` ("…its history outlives the deleted account") |
| PAY-H6 | "You owe" email queued, no reminder while awaiting | Outbox rules | `email_queue.py` |
