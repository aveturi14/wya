# Bills and receipts

Splitting a bill item by item (8.18): the payer starts a bill from a photo or by typing, checks the lines, sends it; everyone on the event ticks what they had and confirms their share; the payer locks it, which turns the shares into debts paid by PayID ([dues.md](dues.md)).

Sources: `components/receipts/BillsTab.tsx`, `app/event/[id].tsx` (`startReceipt`), `app/receipt/[id].tsx` (`runScan`, `send`, `saveClaims`, `confirm`, `payerCall`, `saveLine`), `components/receipts/DraftEditor.tsx`, `ClaimView.tsx`, `components/chat/ReceiptCard.tsx`, `lib/receipts.ts` (`uploadReceiptPhoto`, `scanReceipt`, `saveDraft`), `lib/receiptRows.ts`, `modules/receipt-ocr` (Apple Vision), `lib/billText.ts`, `lib/demoReceipt.ts`, `supabase/functions/scan-receipt/index.ts`. Database: `create_receipt`, `create_split_core` (`20261019000100_wallet.sql`), `create_bill` (`20261207000400_atomic_create.sql`), `save_receipt_draft`, `lock_receipt`, `unlock_receipt`, `cancel_receipt`, `edit_receipt_item`, `can_see_receipt` (`20261017001000_receipts.sql`), `send_receipt`, `confirm_receipt_share`, `is_going`, `bill_people` (`20261019000000_bills_everyone_album_anytime.sql`), `set_receipt_claims`, `receipt_blockers` (`20261019000200_claim_units.sql`), `begin_receipt_scan` (`20261125000000_receipt_scan_daily_cap.sql`), `require_payid` trigger on `receipts` status (`20261208000000_payid_required.sql`).

"On the bill" means `private.is_going`: the host, or any guest whose RSVP isn't `requested` and who isn't marked absent. That includes Maybe, invited and Can't go.

Legend: [README](README.md#how-to-read-these).

## 1. Starting a bill

```mermaid
flowchart TD
  %% src: components/receipts/BillsTab.tsx; Bills tab shows for anyone on the bill
  B(["Event Bills tab, or /split or /bill in chat"]) --> plat{"Platform"}
  plat -->|"iPhone"| ip["Scan receipt (camera), Use a photo you took, Type it in"]
  plat -->|"web"| wb["Upload receipt (file), Type it in"]
  ip & wb -->|"photo picked"| up[["Shrink and upload to receipts/event/my-id/"]]:::sys
  ip & wb -->|"picker cancelled"| B
  up -->|"fails"| BILLE1["BILL-E1: Couldn't upload the photo"]:::err
  up -->|"ok"| cr
  ip & wb -->|"Type it in"| cr[["create_receipt, 20 per event per hour"]]:::sys
  cr -->|"not on the bill"| BILLE2["BILL-E2: 42501 Only people on this event can split a bill here"]:::err
  cr -->|"photo path not in my folder"| BILLE3["BILL-E3: That photo isn't yours"]:::err
  cr -->|"error"| rmP[["Removes the uploaded photo"]]:::sys
  rmP --> BILLE4["BILL-E4: Couldn't start the bill"]:::err
  cr -->|"ok: draft, only the payer can see it"| draft(("Receipt page, draft: section 2"))

  %% src: [id].tsx runCommand bill; create_bill makes the draft and its lines in one go
  B -->|"/bill pizza 24, 2 beers 26"| cbill[["create_bill with parsed lines"]]:::sys
  cbill -->|"bad line"| BILLE5["BILL-E5: Couldn't start the bill; no empty draft left"]:::err
  cbill -->|"ok"| draft

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. The payer's draft: reading and checking the lines

```mermaid
flowchart TD
  %% src: app/receipt/[id].tsx runScan, auto-runs once for a fresh draft with a photo and no lines
  D(["Draft with a photo, no lines yet"]) --> where{"ReceiptOcr native module present?"}
  where -->|"yes: iPhone dev or App Store build"| vis[["Apple Vision reads rows on the phone; parseReceiptRows"]]:::sys
  vis -->|"no prices found"| BILLE6["BILL-E6: no_items, Couldn't find any prices. Try a flatter, closer photo"]:::err
  vis -->|"throws, or no signed photo URL"| BILLE7["BILL-E7: Couldn't read it this time"]:::err
  vis -->|"lines"| editor

  where -->|"no: web, Android, Expo Go"| fn[["Edge Function scan-receipt"]]:::sys
  fn -->|"no response: offline, or not deployed on web"| BILLE8["BILL-E8: Couldn't reach the receipt reader"]:::err
  fn -->|"404 not deployed, or not_configured"| BILLE9["BILL-E9: Scanning isn't set up yet. Type the lines in"]:::err
  fn -->|"begin_receipt_scan: 10 per person per hour, 500 a day"| BILLE10["BILL-E10: rate_limited"]:::err
  fn -->|"not the payer"| BILLE11["BILL-E11: 403 forbidden"]:::err
  fn -->|"422 not_a_receipt"| BILLE12["BILL-E12: That doesn't look like a receipt"]:::err
  fn -->|"422 no_items"| BILLE6
  fn -->|"502 scan_failed, today on wya-dev, #93"| BILLE13["BILL-E13: Couldn't read it this time"]:::undecided
  fn -->|"ok: lines saved by the function"| editor

  BILLE6 & BILLE7 & BILLE8 & BILLE10 & BILLE12 & BILLE13 -->|"Try again"| where
  BILLE6 & BILLE7 & BILLE8 & BILLE9 & BILLE10 & BILLE12 & BILLE13 -->|"Type the lines in"| editor
  D2(["Draft with no photo"]) --> editor

  %% src: components/receipts/DraftEditor.tsx; draftCheck
  editor["Draft editor: lines, quantities, surcharges, total; Paste box uses lib/billText"] -->|"Send to the N others who came"| chk{"Lines and total add up in the editor?"}
  chk -->|"no"| fix["Editor shows what's off"]
  fix --> editor
  chk -->|"yes"| sv[["save_receipt_draft, then send_receipt"]]:::sys
  sv -->|"over 100 lines, total outside 0 to 10,000"| BILLE14["BILL-E14: Couldn't send it"]:::err
  sv -->|"no items: receipt_empty"| BILLE14
  sv -->|"items don't match printed subtotal or total: receipt_unbalanced"| BILLE15["BILL-E15: The items add up to X, but the receipt says Y"]:::err
  sv -->|"payer has no PayID: trigger require_payid"| BILLE16["BILL-E16: payid_required, offers to add a PayID"]:::err
  sv -->|"ok"| claiming(("Status claiming; everyone on the bill told: section 3"))
  editor -->|"Cancel, then confirm"| cxd[["cancel_receipt"]]:::sys
  cxd --> backD(("Back to the event"))

  BILLE17["BILL-E17: Use the demo receipt, only in dev builds or for wya.test accounts"]:::undecided
  editor -.-> BILLE17
  BILLE18["BILL-E18: Web and Android scanning without OpenAI is undecided, #139"]:::undecided
  fn -.-> BILLE18

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 3. Claiming, confirming, locking

```mermaid
flowchart TD
  %% src: components/receipts/ClaimView.tsx; [id].tsx saveClaims, confirm
  C(["Receipt page, status claiming"]) --> who{"Who am I?"}
  who -->|"not on the bill, or it's someone else's draft"| BILLE19["BILL-E19: Bill not found. It may have been cancelled, or it isn't shared with you"]:::err
  who -->|"on the bill"| tick["Tick what I had; units for items with quantity over 1"]
  tick --> sc[["set_receipt_claims"]]:::sys
  sc -->|"locked meanwhile"| BILLE20["BILL-E20: This bill is locked"]:::err
  sc -->|"someone took the last units"| BILLE21["BILL-E21: too_many_units, Someone just claimed those"]:::err
  sc -->|"units out of range, or not an item"| BILLE22["BILL-E22: Couldn't save that"]:::err
  sc -->|"ok"| share["My share, surcharges spread by what I ordered"]
  share -->|"Confirm amount"| cf[["confirm_receipt_share with the amount I saw"]]:::sys
  cf -->|"share changed since: payer edited a line, someone ticked"| BILLE23["BILL-E23: share_changed, Your share just changed. Check it and confirm again"]:::err
  cf -->|"nothing ticked"| BILLE24["BILL-E24: Tick what you had first"]:::err
  cf -->|"ok"| waitL["Confirmed; payer told when everyone has"]
  who -->|"ticked nothing"| zero["Share 0: owes nothing, not a blocker"]

  %% src: [id].tsx payer tools; edit_receipt_item, lock_receipt, receipt_blockers
  who -->|"payer"| pt["Progress, blockers list, Edit the bill, Lock the split"]
  pt -->|"Edit a line, add, remove"| el[["edit_receipt_item; shares recalculated"]]:::sys
  el -->|"error"| BILLE25["BILL-E25: Couldn't change the bill"]:::err
  el -->|"ok"| reconf(("Anyone whose share changed must confirm again"))
  pt -->|"Lock the split, disabled while blockers remain"| lk[["lock_receipt"]]:::sys
  lk -->|"blockers: unclaimed items or units, someone with a share hasn't confirmed, total 0"| BILLE26["BILL-E26: receipt_not_ready, Not ready to lock"]:::err
  lk -->|"payer removed their PayID meanwhile"| BILLE16b["BILL-E16: payid_required"]:::err
  lk -->|"ok"| locked[["Split debts made for each share over 0; split_owed sent; card says locked"]]:::sys
  locked --> pay(("Each person sees Pay X: dues.md"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. After locking: reopen or cancel

```mermaid
flowchart TD
  %% src: [id].tsx unlock, cancel; unlock_receipt, cancel_receipt
  L(["Locked bill, payer"]) --> np{"Everyone still owes, nobody reported paying?"}
  np -->|"yes: Reopen the bill shows"| ul[["unlock_receipt"]]:::sys
  ul -->|"someone paid meanwhile"| BILLE27["BILL-E27: receipt_paid, can't be reopened"]:::err
  ul -->|"ok"| reopen[["Debts and split removed; ticks kept; claimers told receipt_reopened"]]:::sys
  reopen --> claiming(("Back to claiming"))
  np -->|"no"| noreopen["No Reopen button"]

  L -->|"Cancel the bill, then confirm"| cx[["cancel_receipt then cancel_split"]]:::sys
  C(["Claiming bill, payer"]) -->|"Cancel the bill"| cx
  cx -->|"ok"| cancelled(("Owed and disputed shares waived; paid shares stay between the people; This bill was cancelled"))

  BILLE28["BILL-E28: Reopen after someone paid returned success on wya-dev; open on #93"]:::undecided
  ul -.-> BILLE28

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## Platform differences

- **Reading the photo:** iPhone builds with `modules/receipt-ocr` read it on the phone (Apple Vision) and parse with `lib/receiptRows.ts`. Web (and Android, Expo Go) call the `scan-receipt` Edge Function, which uses OpenAI and is being replaced (#139, undecided). On wya-dev that function currently answers 502 (#93).
- **Starting:** iPhone offers the camera first plus "Use a photo you took"; the web offers a file upload.
- **Typing a bill** works the same everywhere (`/bill …` or the editor's paste box, both `lib/billText.ts`).

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| BILL-H1 | Payer starts a bill, sends it, everyone claims and confirms, payer locks | Debts for each share; worked example adds up | `phase8/test_8_18_receipts.py` ("a Going guest starts a bill", "…and sends it", "worked example…", "the payer locks it", "lock creates split debts…") |
| BILL-H2 | Item with quantity, units split | Each pays for their units | `test_8_18` ("3 wines: Gary pays for 2…") |
| BILL-H3 | Someone ticks nothing | Share 0, not a blocker | `test_8_18` ("Hannah claimed nothing, so her share is $0…", "the payer locks without Hannah doing anything") |
| BILL-H4 | iPhone scan of a real receipt | Lines filled from Apple Vision | `supabase/tests/receipt_rows.mjs` (parser only); `ios/split_bill.py` (typed bill on the simulator, not the scan) |
| BILL-H5 | Typed bill with `/bill` | Draft with the lines | `atomic_create.py` ("creates the bill", "a retry reuses the draft"); `app_logic.mjs` (parser) |
| BILL-E1 | Photo upload fails | Message | none |
| BILL-E2 | Not on the bill starts one | 42501 | `test_8_18` ("strangers can't start a bill on the event") |
| BILL-E3 | Photo path outside own folder | Refused | `test_8_18` ("the photo has to be in the payer's own folder") |
| BILL-E4 | `create_receipt` fails | Photo removed, message | none |
| BILL-E5 | `/bill` with a bad line | No empty draft | `atomic_create.py` ("a bad line leaves no empty draft") |
| BILL-E6 | No prices found | `no_items`, retry or type | none for the app; `test_8_18` uses `not_a_receipt.jpg` for the function |
| BILL-E7 | Apple Vision throws | "Couldn't read it this time" | none |
| BILL-E8 | Function unreachable | "Couldn't reach the receipt reader" | none |
| BILL-E9 | Function not deployed or not configured | Type the lines in | none |
| BILL-E10 | Over 10 scans an hour or 500 a day | `rate_limited` | none |
| BILL-E11 | Non-payer calls the scan | 403 | `test_8_18` ("only the payer can scan") |
| BILL-E12 | Not a receipt | 422 `not_a_receipt` | `test_8_18` ("the scan answers with lines or a clear error") |
| BILL-E13 | Function fails in the OpenAI step | 502 `scan_failed` | `test_8_18` (currently failing on wya-dev, #93) |
| BILL-E14 | Too many lines, bad total, or no items | Refused | none for the limits |
| BILL-E15 | Items don't match the printed subtotal | `receipt_unbalanced` | `test_8_18` ("a bill whose items don't match the printed subtotal can't be sent") |
| BILL-E16 | Send or lock without a PayID | `payid_required`, offer to add one | `test_8_03_splits.py` ("…but can draft a bill", "…and can't send it") |
| BILL-E17 | Demo receipt button | Only in dev or for `@wya.test` | none |
| BILL-E18 | Web scanning after OpenAI is removed | Undecided (#139) | none |
| BILL-E19 | Stranger or someone else's draft | "Bill not found" | `test_8_18` ("a draft is the payer's alone", "strangers can't see the bill") |
| BILL-E20 | Tick after lock | `receipt_locked` | `test_8_18` ("ticks are refused once locked") |
| BILL-E21 | Claim more units than are left | `too_many_units` | `test_8_18` ("can't claim more wines than are left") |
| BILL-E22 | Bad units or not an item | Refused | `test_8_18` ("surcharges can't be ticked") |
| BILL-E23 | Confirm a stale amount | `share_changed` | `test_8_18` ("confirming a stale amount is refused") |
| BILL-E24 | Confirm with nothing ticked | Refused | none |
| BILL-E25 | Line edit fails | Message | none |
| BILL-E26 | Lock with blockers | `receipt_not_ready` | `test_8_18` ("can't lock before everyone confirms", "with 1 wine unclaimed, locking says so") |
| BILL-E27 | Reopen after someone paid | `receipt_paid` | `test_8_18` ("can't reopen once someone has paid"), failing on wya-dev (#93) |
| BILL-E28 | Reopen after paid succeeds on wya-dev | Bug or stale test: open (#93) | same as above |
