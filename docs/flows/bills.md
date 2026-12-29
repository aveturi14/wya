# Bills and receipts

Splitting a bill item by item (8.18): the payer starts a bill from a photo or by typing, checks the lines, sends it; everyone on the event ticks what they had and confirms their share; the payer locks it, which turns the shares into debts paid by PayID ([dues.md](dues.md)).

Sources: `src/components/receipts/BillsTab.tsx`, `src/components/event/MoneyTab.tsx` (the `bills:<id>` Realtime channel), `src/components/money/AskSheet.tsx`, `src/components/money/useStartReceipt.ts`, `src/components/money/AskPeople.tsx`, `src/app/event/[id].tsx` (`onBills`), `src/app/receipt/[id].tsx` (`load`, `runScan`, `fillDemo`, `typeItIn`, `send`, `toggle`, `setUnits`, `saveClaims`, `confirm`, `payerCall`, `saveLine`, the `receipt:<id>` Realtime channel), `src/components/receipts/DraftEditor.tsx` (`draftCheck`, paste box), `src/components/receipts/ClaimView.tsx` (`ClaimList`, `ClaimedBar`, `ShareCard`, `PeopleStatus`), `src/components/chat/ReceiptCard.tsx` (`ReceiptSummary`), `src/components/chat/SplitPeople.tsx`, `src/lib/receipts.ts` (`getReceipt`, `uploadReceiptPhoto`, `receiptPhotoUrl`, `scanReceipt`, `saveDraft`, `parseCents`), `src/lib/receiptRows.ts`, `modules/receipt-ocr` (Apple Vision), `src/lib/billText.ts`, `src/lib/demoReceipt.ts`, `src/lib/notifications.ts`, `src/app/(tabs)/home.tsx` (Needs you), `supabase/functions/scan-receipt/index.ts`. Database: tables, `can_see_receipt`, the `receipts` storage bucket and policies, `receipt_for_payer`, `save_receipt_draft`, `edit_receipt_item`, `recalc_receipt`, `lock_receipt`, `unlock_receipt`, `cancel_receipt`, `get_my_open_receipts` (`20261017001000_receipts.sql`), `create_receipt`, `create_split_core` (`20261019000100_wallet.sql`), `create_bill` (`20261207000400_atomic_create.sql`), `send_receipt`, `confirm_receipt_share`, `is_going`, `bill_people` (`20261019000000_bills_everyone_album_anytime.sql`), `set_receipt_claims`, `receipt_shares`, `receipt_line_status`, `receipt_blockers`, `get_receipt` (`20261019000200_claim_units.sql`), `begin_receipt_scan` (`20261125000000_receipt_scan_daily_cap.sql`), `require_payid` triggers on `receipts` and `split_bills` (`20261208000000_payid_required.sql`), `notify_obligation_change` (`20261019000100_wallet.sql`).

"On the bill" means `private.is_going`: the host, or any guest whose RSVP isn't `requested` and who isn't marked absent. That includes Maybe, invited and Can't go.

Legend: [README](README.md#how-to-read-these). The OpenAI scan is drawn only as it exists today (#139); it isn't extended.

## 1. Starting a bill

```mermaid
flowchart TD
  %% src: src/components/money/AskSheet.tsx (after), src/components/event/MoneyTab.tsx; only the host or someone going gets the button
  A(["Event Money: Ask for money, After: a bill; or /split, /bill, chat +"]) --> can{"Host or going?"}
  can -->|"no"| say["Say you're in to add a bill here"]
  can -->|"yes"| how{"Tick what you had, or Split evenly?"}
  how -->|"Split evenly"| ev["Total and who had it; Ask N people: create_split (chat.md)"]
  how -->|"Tick what you had"| B["Scan, upload, photo or type"]
  B --> plat{"Platform"}
  plat -->|"iPhone"| ip["Scan a receipt (camera), Use a photo you took, Type it in"]
  plat -->|"web"| wb["Upload receipt (file), Type it in"]
  ip -->|"camera: asks for permission first"| cam{"Allowed, and the camera opens?"}
  cam -->|"no"| BILLE47["BILL-E47: Camera is off for wya (allow it in Settings), or Couldn't open the camera"]:::err
  cam -->|"yes, photo taken"| up
  ip & wb -->|"photo picked"| up[["Shrink to 2000 px JPEG and upload to receipts/event/my-id/"]]:::sys
  ip & wb -->|"picker cancelled"| B
  up -->|"fails: offline, or storage refuses someone not on the bill"| BILLE1["BILL-E1: Couldn't upload the photo"]:::err
  up -->|"ok"| cr
  ip & wb -->|"Type it in"| cr[["create_receipt, 20 per event per hour"]]:::sys
  cr -->|"not on the bill"| BILLE2["BILL-E2: 42501 Only people on this event can split a bill here"]:::err
  cr -->|"photo path not in my folder"| BILLE3["BILL-E3: That photo isn't yours"]:::err
  cr -->|"error"| rmP[["Removes the uploaded photo"]]:::sys
  rmP --> BILLE4["BILL-E4: Couldn't start the bill"]:::err
  cr -->|"ok: draft, only the payer can see it; no PayID needed yet"| draft(("Receipt page, draft: section 2"))

  %% src: useEventChat runCommand bill, then AskSheet: the typed lines are shown first
  A -->|"/bill pizza 24, 2 beers 26: lines shown, Check the bill"| cbill[["create_bill with parsed lines; a retry within 10 min reuses the draft"]]:::sys
  cbill -->|"bad line"| BILLE5["BILL-E5: Couldn't start the bill; no empty draft left"]:::err
  cbill -->|"ok"| draft

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. The payer's draft: reading and checking the lines

```mermaid
flowchart TD
  %% src: src/app/receipt/[id].tsx runScan, auto-runs once for a fresh draft with a photo, no scan_source and no lines
  D(["Draft with a photo, no lines yet"]) --> where{"ReceiptOcr native module present?"}
  where -->|"yes: iPhone dev or App Store build"| vis[["Apple Vision reads rows on the phone; parseReceiptRows"]]:::sys
  vis -->|"no prices found"| BILLE6["BILL-E6: no_items, Couldn't find any prices. Try a flatter, closer photo"]:::err
  vis -->|"throws, or no signed photo URL"| BILLE7["BILL-E7: Couldn't read it this time"]:::err
  vis -->|"lines, kept on the phone until Send"| editor

  where -->|"no: web, Android, Expo Go"| fn[["Edge Function scan-receipt"]]:::sys
  fn -->|"no response: offline, or not deployed on web"| BILLE8["BILL-E8: Couldn't reach the receipt reader"]:::err
  fn -->|"404 not deployed, or 503 not_configured"| BILLE9["BILL-E9: Scanning isn't set up yet. Type the lines in"]:::err
  fn -->|"begin_receipt_scan: 10 per person per hour, 500 a day"| BILLE10["BILL-E10: rate_limited"]:::err
  fn -->|"not the payer"| BILLE11["BILL-E11: 403 forbidden"]:::err
  fn -->|"photo won't download: 404; not a draft or no photo: 409"| BILLE34["BILL-E34: 404 shows Scanning isn't set up; 409 shows Couldn't read it"]:::err
  fn -->|"422 not_a_receipt"| BILLE12["BILL-E12: That doesn't look like a receipt"]:::err
  fn -->|"422 no_items"| BILLE6
  fn -->|"502 scan_failed, today on wya-dev, #139"| BILLE13["BILL-E13: Couldn't read it this time"]:::undecided
  fn -->|"ok: lines saved by the function"| editor

  BILLE6 & BILLE7 & BILLE8 & BILLE10 & BILLE12 & BILLE13 -->|"Try again"| where
  BILLE6 & BILLE7 & BILLE8 & BILLE9 & BILLE10 & BILLE12 & BILLE13 -->|"Type the lines in"| editor
  D2(["Draft with no photo, or lines already there"]) --> editor

  %% src: src/components/receipts/DraftEditor.tsx; draftCheck
  editor["Draft editor: lines, quantities, surcharges, subtotal, total; Paste box uses src/lib/billText"] -->|"Send to the N others who came"| chk{"Lines and total add up in the editor, and someone else is on the bill?"}
  chk -->|"lines off"| fix["Banner says what's off; Send disabled"]
  fix --> editor
  chk -->|"nobody else on the bill"| BILLE32["BILL-E32: Nobody else is going yet, Send disabled"]:::err
  chk -->|"yes"| sv[["save_receipt_draft, then send_receipt"]]:::sys
  sv -->|"over 100 lines, total outside 0 to 10,000"| BILLE14["BILL-E14: Couldn't send it"]:::err
  sv -->|"no items: receipt_empty"| BILLE14
  sv -->|"items don't match printed subtotal or total: receipt_unbalanced"| BILLE15["BILL-E15: The items add up to X, but the receipt says Y"]:::err
  sv -->|"payer has no PayID: trigger require_payid"| BILLE16["BILL-E16: payid_required, offers to add a PayID"]:::err
  sv -->|"payer marked absent since"| BILLE35["BILL-E35: 42501 Only people on this event can split a bill here"]:::err
  sv -->|"ok"| claiming(("Status claiming; everyone on the bill told: section 3"))
  editor -->|"Cancel, then confirm"| cxd[["cancel_receipt"]]:::sys
  cxd --> backD(("Back to the event"))
  editor -->|"leaves the page without sending"| BILLE33["BILL-E33: Typed or phone-read lines are lost; the empty draft stays in Bills"]:::err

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
  %% src: src/components/receipts/ClaimView.tsx; [id].tsx toggle, setUnits, saveClaims, confirm
  C(["Receipt page, status claiming"]) --> who{"Who am I?"}
  who -->|"not on the bill, or it's someone else's draft"| BILLE19["BILL-E19: Bill not found. It may have been cancelled, or it isn't shared with you"]:::err
  who -->|"on the bill"| tick["Tick what I had, shown at once; quantity over 1: Shared or I had N"]
  tick -->|"N above what's left"| BILLE39["BILL-E39: That number is greyed and does nothing"]:::err
  tick --> sc[["set_receipt_claims with my ticks and units"]]:::sys
  sc -->|"locked meanwhile"| BILLE20["BILL-E20: This bill is locked"]:::err
  sc -->|"someone took the last units"| BILLE21["BILL-E21: too_many_units, Someone just claimed those"]:::err
  sc -->|"units out of range, or not an item"| BILLE22["BILL-E22: Couldn't save that"]:::err
  BILLE20 & BILLE21 & BILLE22 --> reloadC[["Reloads the bill"]]:::sys
  sc -->|"ok"| share["My share, surcharges spread by what I ordered"]
  share -->|"Confirm my items, disabled until I tick"| cf[["confirm_receipt_share with the amount I saw"]]:::sys
  cf -->|"share changed since: payer edited a line, someone ticked"| BILLE23["BILL-E23: share_changed, Your share just changed. Check it and confirm again"]:::err
  cf -->|"nothing ticked, API only"| BILLE24["BILL-E24: Tick what you had first"]:::err
  cf -->|"ok"| waitL["Confirmed. Payer locks it once everyone has"]
  who -->|"ticked nothing"| zero["Share 0: owes nothing, not a blocker"]

  %% src: [id].tsx payer tools; lock_receipt, receipt_blockers
  who -->|"payer"| pt["Ticks too; progress, Who's confirmed, Lock the split, Edit the bill, Cancel"]
  pt -->|"Edit the bill"| edit(("Section 7"))
  pt -->|"Lock the split, disabled while blockers remain; Not yet: reasons"| lk[["lock_receipt"]]:::sys
  lk -->|"blockers: unclaimed items or units, someone with a share hasn't confirmed, total 0"| BILLE26["BILL-E26: receipt_not_ready, Not ready to lock"]:::err
  lk -->|"payer removed their PayID meanwhile"| BILLE16b["BILL-E16: payid_required"]:::err
  lk -->|"over 20 splits on the event this hour"| BILLE43["BILL-E43: Couldn't lock it: rate_limited"]:::err
  lk -->|"a claimer was marked absent or removed"| BILLE36["BILL-E36: Their ticks come off; the freed lines need ticking and changed shares confirming"]:::err
  lk -->|"ok"| locked[["Split debts made for each share over 0; split_owed sent; status locked"]]:::sys
  locked --> pay(("Each person sees Pay X: dues.md"))
  pay -.->|"share 0, or not in the split"| BILLE40["BILL-E40: No shares card; the list is read only"]:::err

  CAPI["BILL-E45: Writing claims, items or receipts directly through the API"]:::err
  sc -.->|"API only"| CAPI

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. After locking: reopen or cancel

```mermaid
flowchart TD
  %% src: [id].tsx unlock, cancel; unlock_receipt, cancel_receipt
  L(["Locked bill, payer"]) --> np{"Everyone still owes, nobody reported paying?"}
  np -->|"yes: Reopen the bill, then confirm"| ul[["unlock_receipt"]]:::sys
  ul -->|"someone paid meanwhile"| BILLE27["BILL-E27: receipt_paid, can't be reopened"]:::err
  ul -->|"ok"| reopen[["BILL-H8: Debts, split and their split_owed notes removed; ticks kept; claimers told receipt_reopened"]]:::sys
  reopen --> claiming(("Back to claiming; locks again without re-confirming if no share moved"))
  np -->|"no"| noreopen["No Reopen button"]

  L -->|"Cancel the bill, then confirm"| cx[["cancel_receipt then cancel_split"]]:::sys
  C(["Claiming bill, payer"]) -->|"Cancel the bill, then confirm"| cx2[["cancel_receipt"]]:::sys
  cx -->|"ok"| cancelled(("BILL-H9: Owed and disputed shares waived and those people told debt_waived; paid shares stay"))
  cx2 -->|"ok: nobody is told"| cancelled2(("BILL-H9: Cancelled"))
  cancelled & cancelled2 --> page["BILL-E41: Page says This bill was cancelled. Nobody owes anything, or nothing more if some had paid"]:::err
  L & C -.->|"not the payer, or wrong state"| BILLE46["BILL-E46: 42501 Only the person who paid; or receipt_wrong_status"]:::err

  BILLE28["BILL-E28: Reopen after someone paid returned success on wya-dev; the check passed on 2026-12-08"]:::undecided
  ul -.-> BILLE28

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 5. Who sees bills

```mermaid
flowchart TD
  %% src: [id].tsx onBills; private.is_going, can_see_receipt
  W(["Event page"]) --> role{"Who am I?"}
  role -->|"signed out or stranger"| none(("No event page: event.md; get_receipt returns nothing"))
  role -->|"host or Going"| on["Money with one button, Ask for money; can start, claim, confirm; told when a bill is sent"]
  role -->|"Maybe, invited, Can't go"| other["BILL-H12: Money without the button; can claim and confirm; the database would still let them start one"]
  role -->|"asking to join, or marked absent"| BILLE29["BILL-E29: No Money tab; /split or /bill opens the sheet with nothing to do; every bill RPC refuses"]:::err
  on & other --> rec{"Which bill?"}
  rec -->|"my draft"| mine["Draft, only you can see it: section 2"]
  rec -->|"someone else's draft"| hidden["Not listed; opening it says Bill not found"]
  rec -->|"sent, locked or cancelled"| seen["Listed and opens: sections 3 and 4"]
  on -.->|"storage read policy"| BILLE42["BILL-E42: Others read or list a receipt photo only once its bill is sent; draft, unused and cancelled ones are the uploader's alone"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. Money tab, Needs you and notifications

```mermaid
flowchart TD
  %% src: src/components/receipts/BillsTab.tsx load
  T(["Event Money tab"]) --> ld[["receipts, split_bills and collections for the event, by row security"]]:::sys
  ld -->|"error"| BILLE30["BILL-E30: Couldn't load the bills, Try again"]:::err
  ld -->|"nothing"| empty["No bills yet"]
  ld -->|"rows"| list["BILL-H10: one card per ask: deposits, bills, and even splits that aren't bills"]
  list -->|"bill summary button"| rp(("Receipt page"))
  list -->|"even split, I owe and it's open"| payS(("Pay page: dues.md"))
  list -->|"even split, payer"| status["N still to pay you or Everyone has settled up, then each person: paid, Check (the Did they pay you? sheet), or Remind (share sheet, copied on web)"]
  list -->|"deposit"| dep(("Collect card: collections.md section 9"))
  ld -->|"Realtime: receipts, claims, confirmations change"| ld

  %% src: src/app/(tabs)/home.tsx; get_my_open_receipts
  H(["Home, Needs you"]) --> open[["get_my_open_receipts: claiming bills I'm on, not mine, not confirmed at my current share"]]:::sys
  open -->|"Pick or Confirm"| rp

  %% src: send_receipt, confirm_receipt_share, notify_obligation_change, unlock_receipt; src/lib/notifications.ts
  N(["Activity"]) --> types{"BILL-H11: which note?"}
  types -->|"receipt_to_claim on send, to everyone on the bill but the payer"| rp
  types -->|"receipt_ready, to the payer, once a round, when a confirm clears the last blocker"| rp
  types -->|"receipt_reopened, to claimers"| rp
  types -->|"split_owed on lock"| payS
  types -.->|"the last blocker clears by the payer's own tick or an edit"| BILLE44["BILL-E44: No receipt_ready note"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 7. Editing a sent bill, and loading the page

```mermaid
flowchart TD
  %% src: src/app/receipt/[id].tsx load, saveLine; edit_receipt_item, recalc_receipt
  P(["Opens /receipt/id"]) --> gr[["get_receipt"]]:::sys
  gr -->|"loading"| spin["Spinner"]
  gr -->|"error and nothing on screen"| BILLE31["BILL-E31: Couldn't load this bill, Try again"]:::err
  gr -->|"error on a refresh"| keep["Keeps what's on screen"]
  gr -->|"null"| BILLE19r["Bill not found: BILL-E19"]:::err
  gr -->|"bill"| st{"Status"}
  st -->|"draft"| s2(("Section 2"))
  st -->|"claiming"| s3(("Section 3"))
  st -->|"locked"| s4(("Section 4"))
  st -->|"cancelled"| BILLE41r["This bill was cancelled: BILL-E41"]:::err

  E(["Payer, claiming: Edit the bill"]) --> pick["Tap a line, or Add an item"]
  pick -->|"Never mind, or Done"| E
  pick -->|"Save or Remove"| v{"Name and an amount; items above 0?"}
  v -->|"no"| BILLE38["BILL-E38: Almost, A line needs a name and an amount"]:::err
  v -->|"yes"| ei[["edit_receipt_item, always with quantity 1 and no percentage"]]:::sys
  ei -->|"error"| BILLE25["BILL-E25: Couldn't change the bill"]:::err
  ei -->|"ok"| rc[["BILL-H7: Percent surcharges recalculated, total updated, ready note reset; removed lines drop their ticks"]]:::sys
  rc --> reconf(("Anyone whose share changed must confirm again"))
  ei -.->|"line had quantity over 1, or was a percent surcharge"| BILLE37["BILL-E37: Quantity is kept; a surcharge keeps its percentage unless a new amount is typed"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Reading the photo:** iPhone builds with `modules/receipt-ocr` read it on the phone (Apple Vision) and parse with `src/lib/receiptRows.ts`; that path doesn't call `begin_receipt_scan`, so it has no scan limit, and its lines stay on the phone until Send. Web (and Android, Expo Go) call the `scan-receipt` Edge Function, which uses OpenAI, saves the lines itself and is being replaced (#139, undecided). On wya-dev that function currently answers 502 (#93).
- **Starting:** iPhone offers the camera first plus "Use a photo you took"; the web offers a file upload.
- **Typing a bill** works the same everywhere (`/bill …` or the editor's paste box, both `src/lib/billText.ts`).
- **Desktop (`isWide`):** Money is a tab in the top bar and sits in the right column; phones open it as a full page over the event. The receipt page is a single column under the top bar on both.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| BILL-H1 | Payer starts a bill, sends it, everyone claims and confirms, payer locks | Debts for each share; worked example adds up | `phase8/test_8_18_receipts.py` ("a Going guest starts a bill", "…and sends it", "worked example…", "the payer locks it", "lock creates split debts…") |
| BILL-H2 | Item with quantity, units split | Each pays for their units | `test_8_18` ("3 wines: Gary pays for 2…") |
| BILL-H3 | Someone ticks nothing | Share 0, not a blocker | `test_8_18` ("Hannah claimed nothing, so her share is $0…", "the payer locks without Hannah doing anything") |
| BILL-H4 | iPhone scan of a real receipt | Lines filled from Apple Vision | `supabase/tests/receipt_rows.mjs` (parser only); `ios/split_bill.py` (typed bill on the simulator, not the scan) |
| BILL-H5 | Typed bill with `/bill` | Draft with the lines | `atomic_create.py` ("creates the bill", "a retry reuses the draft"); `app_logic.mjs` (parser) |
| BILL-H6 | Payer ticks too; odd cents | Payer's share is what's left, shares add up exactly | `test_8_18` ("shares add up to the total exactly, payer covers the odd cents") |
| BILL-H7 | Payer edits a line after sending | Surcharge follows; only changed shares confirm again | `test_8_18` ("the payer corrects the lasagne to $30", "the surcharge follows…", "Hannah has to confirm again; Jo doesn't") |
| BILL-H8 | Reopen while nobody paid, then lock again | Debts gone; relocks without re-confirming | `test_8_18` ("the payer reopens it while nobody has paid", "…the debts are gone", "…and it locks again without anyone re-confirming") |
| BILL-H9 | Payer cancels a bill | Cancelled; owed shares waived | `test_8_18` ("the payer cancels it") for a claiming bill; none for a locked one |
| BILL-H10 | The event's Money page and Needs you list the bills | One card per ask with one action each | `test_8_18` ("Jo sees the sent bill (the Bills tab lists it)", "Jo sees the new bill under Needs you"); `Bills.test.tsx` |
| BILL-H11 | Notes on send, all confirmed, lock, reopen | Each opens the receipt or pay page | `test_8_18` ("Hannah and Jo are asked to pick what they had", "Gary hears everyone's confirmed", "Jo is told she owes"); none for `receipt_reopened` |
| BILL-H12 | A guest going starts a bill; Maybe, invited and Can't go are not offered it | Draft; no buttons for the others | e2e `money-bills.spec.ts`; `AskSheet.test.tsx` |
| BILL-E1 | Photo upload fails | Message | none (`test_8_18` "strangers can't upload to the event" covers the storage refusal only) |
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
| BILL-E13 | Function fails in the OpenAI step | 502 `scan_failed` | `test_8_18` (currently failing on wya-dev, #139) |
| BILL-E14 | Too many lines, bad total, or no items | Refused | none for the limits |
| BILL-E15 | Items don't match the printed subtotal | `receipt_unbalanced` | `test_8_18` ("a bill whose items don't match the printed subtotal can't be sent") |
| BILL-E16 | Send or lock without a PayID | `payid_required`, offer to add one | `test_8_03_splits.py` ("…but can draft a bill", "…and can't send it"); `billPayid.test.tsx` (the prompt on send and lock) |
| BILL-E17 | Demo receipt button | Only in dev or for `@wya.test` | none |
| BILL-E18 | Web scanning after OpenAI is removed | Undecided (#139) | none |
| BILL-E19 | Stranger or someone else's draft | "Bill not found" | `test_8_18` ("a draft is the payer's alone", "strangers can't see the bill") |
| BILL-E20 | Tick after lock | `receipt_locked` | `test_8_18` ("ticks are refused once locked") |
| BILL-E21 | Claim more units than are left | `too_many_units` | `test_8_18` ("can't claim more wines than are left") |
| BILL-E22 | Bad units or not an item | Refused | `test_8_18` ("surcharges can't be ticked") |
| BILL-E23 | Confirm a stale amount | `share_changed` | `test_8_18` ("confirming a stale amount is refused") |
| BILL-E24 | Confirm with nothing ticked | Refused; the button is disabled, so API only | none |
| BILL-E25 | Line edit fails | Message | none |
| BILL-E26 | Lock with blockers | `receipt_not_ready` | `test_8_18` ("can't lock before everyone confirms", "with 1 wine unclaimed, locking says so") |
| BILL-E27 | Reopen after someone paid | `receipt_paid` | `test_8_18` ("can't reopen once someone has paid"), passing since 2026-12-08 |
| BILL-E28 | Reopen after paid succeeds on wya-dev | Not seen since 2026-12-08 | same as above |
| BILL-E29 | Asking to join or marked absent | No Money tab; RPCs refuse | e2e `money-bills.spec.ts` (asking to join) |
| BILL-E30 | Money tab fails to load | "Couldn't load the bills", Try again | none |
| BILL-E31 | Receipt page fails to load | "Couldn't load this bill", Try again | none |
| BILL-E32 | Only the payer is on the event | Send disabled, "Nobody else is going yet" | none |
| BILL-E33 | Payer leaves the draft before sending | Unsaved lines lost; iPhone reads the photo again on return | none |
| BILL-E34 | Scan answers 404 `no_photo` or 409 | 404 shown as "not set up" with no Try again (possible bug); 409 as "Couldn't read it" | none |
| BILL-E35 | Payer marked absent after starting | Send and lock refused | none |
| BILL-E36 | A claimer is marked absent or removed | Their ticks and confirmation come off a bill being claimed (on reopening, if it was locked); freed lines block until ticked, changed shares confirm again (fixed in #472) | `test_8_18` ("the payer can lock the bill", "only Hannah owes") |
| BILL-E37 | Edit a line with quantity over 1, or a percent surcharge | Quantity kept; percentage kept unless a new amount is typed (fixed in #472) | `billFixes.test.tsx` |
| BILL-E38 | Edit a line with no name or amount | "Almost…"; a cleared or unreadable amount counts as missing (fixed in #286) | `receipts.test.tsx` ("BILL-E38 clearing a line amount, or typing a non-number, makes the draft not ok until corrected"); `money.test.tsx` (`parseCents` cases, including a decimal comma: "12,50" is $12.50, fixed in #302) |
| BILL-E39 | Pick more units than are left on screen | Greyed, does nothing | none for the app (database side: BILL-E21) |
| BILL-E40 | Locked bill, person with a $0 share | No shares card, read-only list | none |
| BILL-E41 | Cancelled bill page | "Nobody owes anything", or with paid or reported shares, "Nothing more is owed" and who to sort payments out with (fixed in #472) | `billFixes.test.tsx` |
| BILL-E42 | Receipt photos readable by anyone on the bill | Draft photos too (possible bug) | none |
| BILL-E43 | Lock over the 20 splits an hour limit | `rate_limited` | none |
| BILL-E44 | Last blocker cleared by the payer's tick or an edit | No `receipt_ready` note | none |
| BILL-E45 | Writing claims, items or receipts directly | Refused | `test_8_18` ("claims can't be written directly") |
| BILL-E46 | Non-payer or wrong state for a payer action | 42501 or `receipt_wrong_status` | `test_8_18` ("only the payer edits the draft", "only the payer can lock", "only the payer can cancel a bill"); none for wrong state |
| BILL-E47 | iPhone camera off, or it won't open | Says why; no bill is started | `useStartReceipt.test.tsx` |
