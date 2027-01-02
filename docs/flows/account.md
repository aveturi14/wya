# Account

The You tab: profile, photo, changing the sign-in email, PayID, Albums, appearance, signing out, downloading your data and deleting the account. Email reminders have an opt-out in the database but no screen yet.

Who can reach it: only signed-in people. Signed out, `/account` (and `/account?payid=1`) goes to Welcome and the target is forgotten ([auth.md](auth.md) AUTH-E24). A code-only guest account sees the same tab; differences are in section 6.

Sources: `src/app/(tabs)/account.tsx` (`pickAvatar`, `saveProfile`, `?payid=1`), `src/components/ChangeEmail.tsx` (`send`, `verify`), `src/components/dues/GetPaidCard.tsx` (set and remove PayID), `src/lib/payidPrompt.ts` (`offerPayidSetup` sends people here), `src/components/DeleteAccount.tsx` (`download`, `remove`), `supabase/functions/delete-account/index.ts`, `src/hooks/useAuth.tsx` (`signOut`). Database: `set_payid`, `normalize_payid` (`20261011000000_pledges.sql`), `remove_payid` (`20261021000000_collections.sql`), `delete_my_account`, `export_my_data` (`20261209000200_delete_export_complete.sql`), `get_email_reminders`, `set_email_reminders`, `notifications_enqueue_email` (`20261209000400_email_queue.sql`), `get_my_phone` (`20261207000300_declined_and_phone.sql`), `delete_my_account` latest in `20261210000100_delete_waiting_requests.sql`, `get_my_albums`, `circles` and `circle_members` (Your groups). Theme: `src/hooks/useTheme.tsx`. Avatar upload: `src/lib/upload.ts`.

Legend: [README](README.md#how-to-read-these).

## 1. Profile, photo, email

```mermaid
flowchart TD
  %% src: src/app/(tabs)/account.tsx
  Y(["You tab"]) -->|"tap the avatar"| pick["Photo library"]
  pick -->|"cancelled"| Y
  pick -->|"picked"| av[["Upload to avatars/my-id/avatar, replace in place; profiles update avatar_url with a version"]]:::sys
  av -->|"fails, e.g. over 5 MB"| ACCE1["ACC-E1: Could not update photo"]:::err
  av -->|"ok"| Y

  Y -->|"tap your name"| prof["Profile sheet: name, phone optional, email"]
  prof -->|"Save"| sp[["profiles update full_name, phone"]]:::sys
  sp -->|"error"| ACCE2["ACC-E2: Error, with the message"]:::err
  sp -->|"ok"| Y
  sp -->|"phone cleared"| ACCE3["ACC-E3: Phone cleared; hosting stays available"]:::sys
  ACCE3 -->|"continue"| Y

  %% src: src/components/ChangeEmail.tsx; Supabase secure email change can ask for codes at both addresses
  prof -->|"Change email"| addr["New email"]
  addr -->|"Send codes"| ok1{"Has @ and differs from the current one?"}
  ok1 -->|"no"| ACCE4["ACC-E4: Enter a different email address"]:::err
  ok1 -->|"yes"| uu[["auth.updateUser email"]]:::sys
  uu -->|"429"| ACCE5["ACC-E5: Can't send a code just yet, or wya's own limit in its words"]:::err
  uu -->|"other error, e.g. address taken"| ACCE6["ACC-E6: friendlyError"]:::err
  uu -->|"ok"| newc["Code sent to the new address"]
  newc -->|"Continue"| v1[["verifyOtp email_change against the new address"]]:::sys
  v1 -->|"wrong or expired"| ACCE7["ACC-E7: That code is wrong or has expired. Check it, or start again"]:::err
  v1 -->|"ok"| chk{"getUser shows the new address?"}
  chk -->|"yes"| changed(("Email changed. Use your new address to sign in"))
  chk -->|"no: the old address must confirm too"| oldc["Now enter the code sent to the old address"]
  oldc -->|"Continue"| v2[["verifyOtp email_change against the old address"]]:::sys
  v2 -->|"wrong"| ACCE7
  v2 -->|"ok"| chk
  addr & newc & oldc -->|"Cancel"| prof

  %% src: account.tsx header, stats and saveProfile
  Y -.->|"profile didn't load"| hdr["Header says Set your name, avatar from the email"]
  %% Y1 (J11 #325): no Came to / Hosted stats and no owes flag, so ACC-E28 is retired
  prof -->|"name emptied"| ACCE22["ACC-E22: Save is off until there is a name; names are trimmed"]:::err
  sp -->|"offline or signed out"| ACCE23["ACC-E23: Can't reach wya (fixed in #294)"]:::err
  av -->|"offline"| ACCE36["ACC-E36: Could not update photo: Can't reach wya"]:::err
  uu -->|"offline"| ACCE29a["ACC-E29: Can't reach wya"]:::err
  v1 & v2 -->|"offline"| ACCE29["ACC-E29: Can't reach wya (fixed in #290)"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 2. PayID

```mermaid
flowchart TD
  %% src: account.tsx Get paid row, ?payid=1 from offerPayidSetup; src/components/dues/GetPaidCard.tsx
  P1(["You tab: Get paid"]) --> card
  P2(["A payid_required or needs_payid refusal: Add PayID"]) -->|"/account?payid=1"| card
  card["Get paid sheet: mobile, email or ABN"] -->|"Save"| sp[["set_payid: normalised, mobile to +61, ABN checksum"]]:::sys
  sp -->|"not a PayID"| ACCE8["ACC-E8: That doesn't look like a PayID. Use your mobile number, email or ABN"]:::err
  sp -->|"ok"| saved(("Saved; bills and collections can now ask to be paid"))
  card -->|"Remove, then confirm"| rp[["remove_payid"]]:::sys
  rp -->|"people still owe you"| ACCE9["ACC-E9: People still owe you money, so your PayID can't be removed yet. You can change it instead"]:::err
  rp -->|"ok"| ACCH8(("ACC-H8: Removed; sending a bill or collecting needs one again"))

  %% src: GetPaidCard.tsx useMyPayid, Save disabled while provider.normalize fails
  card -.->|"still loading"| blank["Sheet is empty until the PayID loads"]
  card -.->|"read fails"| ACCE25["ACC-E25: Couldn't load your PayID, with Try again. No add form"]:::err
  card -->|"typed value isn't a PayID"| dis["Save stays disabled; same rules as the database"]
  card -->|"Change, then Save"| ACCH10[["ACC-H10: set_payid replaces the old one"]]:::sys
  ACCH10 --> saved
  rp -->|"organising an open or funded collection"| ACCE26["ACC-E26: Same refusal as ACC-E9"]:::err
  sp & rp -->|"offline"| ACCE24["ACC-E24: Could not save or Could not remove, in plain words"]:::err
  P3(["You tab"]) -->|"Albums"| ACCH9(("ACC-H9: Photos page"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Signing out, your data, deleting the account

```mermaid
flowchart TD
  %% src: account.tsx sign out; src/components/DeleteAccount.tsx
  Y(["You tab"]) -->|"Sign out, then confirm"| so[["auth.signOut, every device"]]:::sys
  so --> welcome(("Root layout: Welcome"))
  so -.->|"other devices"| ACCH7["ACC-H7: Signed out at their next token refresh (auth.md AUTH-E31)"]
  so -->|"offline"| ACCE21["ACC-E21: Error ignored: still signed in, no message"]:::err

  Y -->|"Download my data"| ex[["export_my_data"]]:::sys
  ex -->|"error"| ACCE10["ACC-E10: Couldn't get your data"]:::err
  ex -->|"ok"| plat{"Platform"}
  plat -->|"web"| file["Downloads wya-my-data.json"]
  plat -->|"iPhone"| share["Share sheet with the JSON text"]

  Y -->|"Delete account, then confirm"| fn[["Edge Function delete-account: reads my file paths first"]]:::sys
  fn -->|"not signed in"| ACCE11["ACC-E11: 401 Sign in first"]:::err
  fn -->|"reading paths fails"| ACCE12["ACC-E12: 500 Something went wrong"]:::err
  fn --> dm[["delete_my_account"]]:::sys
  dm -->|"hosting an upcoming event"| ACCE13["ACC-E13: Delete your upcoming events first"]:::err
  dm -->|"open or funded collection"| ACCE14["ACC-E14: Book or cancel your open collections first"]:::err
  dm -->|"refunds owed on collections"| ACCE15["ACC-E15: Send the refunds you owe first"]:::err
  dm -->|"I owe money, or my payment isn't confirmed yet"| ACCE16["ACC-E16: Settle what you owe first. A payment counts once the other person confirms it"]:::err
  dm -->|"ok"| wipe[["Profile becomes Deleted user; messages, photos, PayID removed; money owed to me let off; payment history kept"]]:::sys
  wipe --> ACCE20[["ACC-E20: Waiting collection requests are removed; approved, declined and withdrawn ones stay as the record"]]:::sys
  wipe --> files[["Service role removes my files, only paths in my own folder"]]:::sys
  files -->|"some files fail"| ACCE17["ACC-E17: Logged and left behind; no retry"]:::err
  files --> out[["Sign out on this device only"]]:::sys
  out --> welcome
  out -.->|"was: a server sign-out for the deleted user failed, the button spun forever"| ACCE39["ACC-E39: Fixed in #311"]:::err

  ex -->|"offline"| ACCE10
  plat -.->|"web: link revoked right after the click"| ACCE35["ACC-E35: Some browsers may drop the download"]:::err
  fn -->|"offline"| ACCE30["ACC-E30: Can't reach wya (fixed in #285)"]:::err
  fn -->|"function not deployed: production, #216"| ACCE31["ACC-E31: Couldn't delete your account, with the gateway's not-found words"]:::err
  dm -.->|"open event whose earliest time has passed"| ACCE32["ACC-E32: Refused, it counts as upcoming (fixed in #308)"]:::err
  wipe -.->|"other signed-in devices"| ACCE33["ACC-E33: Sessions deleted: they're signed out at the next refresh; the current token works until it expires"]:::sys
  files -.->|"not collected"| ACCE34["ACC-E34: Event covers and venue photos stay"]:::sys

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Email reminders

```mermaid
flowchart TD
  %% src: 20261209000400_email_queue.sql; src/app/(tabs)/account.tsx toggleReminders
  N(["A notification row is written, e.g. split_owed, payment_claimed"]) --> q[["Trigger notifications_enqueue_email"]]:::sys
  q --> opt{"profiles.email_reminders on? default yes"}
  opt -->|"no"| skip(("Nothing queued"))
  opt -->|"yes"| cap{"Type is emailed, and under 3 per person per hour?"}
  cap -->|"no"| skip
  cap -->|"yes"| out[["private.email_outbox, up to 5 attempts"]]:::sys
  %% src: supabase/functions/send-emails/handler.ts linkPath
  out -.->|"once sent, the link opens the page Activity would, after sign-in if needed"| ACCE18["ACC-E18: Nothing sends yet: send-emails is switched off until it is set up, #100 and #154"]:::undecided
  Y(["You: Email reminders switch"]) -->|"opens"| g[["get_email_reminders"]]:::sys
  Y -->|"flip"| ACCH12[["ACC-H12: set_email_reminders; the switch moves at once"]]:::sys
  ACCH12 -.->|"refused or offline"| ACCE40["ACC-E40: Couldn't change email reminders; the switch flips back"]:::err
  ACCH12 --> opt

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000

  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 5. Appearance

```mermaid
flowchart TD
  %% src: account.tsx Appearance row opens a sheet with the Segmented; src/hooks/useTheme.tsx AsyncStorage
  A(["You tab: Appearance row, shows the choice"]) -->|"sheet: Light, Dark or Auto"| set[["Saved on this device"]]:::sys
  set --> ACCH6(("ACC-H6: The whole app switches straight away"))
  set -.->|"Auto"| sys["Follows the phone or browser setting, and changes with it"]
  set -.->|"save fails"| keep["Works until the app restarts, then back to the saved choice"]
  set -.->|"sign out, or another account on this device"| same["The choice stays: it belongs to the device, not the account"]

  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. Groups, Activity, password, and an expired session on the You tab

```mermaid
flowchart TD
  %% src: src/app/(tabs)/account.tsx (Y1, J11 #325)
  Y(["You tab"]) -->|"opens"| cnt[["get_my_albums and circles and circle_members: the numbers on Albums and Your groups"]]:::sys
  Y -->|"Your groups"| ACCH11["ACC-H11: Sheet listing each saved group and how many people; none yet says how to make one"]
  ACCH11 -.->|"groups are made and used in Invite people (InvitePeople)"| inv(("event.md"))
  Y -->|"Activity"| ACCH14(("ACC-H14: Activity page"))
  Y -->|"Privacy or Support"| ACCH15(("ACC-H15: The website page opens"))
  Y -->|"Password, Set or change"| pw["Password sheet: You don't need one"]
  pw -->|"Save password"| len{"8+ characters?"}
  len -->|"no"| short["Too short; nothing sent"]:::err
  len -->|"yes: Email me a code"| re[["auth.reauthenticate: a code to the account's email"]]:::sys
  re -->|"code typed, Save password"| up[["auth.updateUser password and nonce"]]:::sys
  re -->|"error or offline"| ree["Couldn't send a code"]:::err
  up -->|"ok"| ACCH13(("ACC-H13: Password set; Login's Use it instead works (auth.md AUTH-H7)"))
  up -->|"wrong code, error or offline"| ACCE41["ACC-E41: Couldn't set your password; the sheet stays open"]:::err
  C(["Code-only person on the You tab"]) --> ACCE37["ACC-E37: Same page; Password reads Set or change, true either way since the app can't tell whether one is set"]
  ACCE37 --> pw

  X(["Session has expired, tap a button"]) --> which{"Which button?"}
  which -->|"photo, Download my data, Change email"| ACCE38a["ACC-E38: Your sign-in has expired. Sign in again"]:::err
  which -->|"Profile Save, PayID Save or Remove"| ACCE38b["ACC-E38: Profile Save: friendly words (#294); PayID: the raw message"]:::err
  which -->|"Delete account"| ACCE38c["ACC-E38: Sign in first, from the function"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Data export:** the web downloads a JSON file; iPhone opens the share sheet with the text.
- **Avatar:** both use the image picker; the web reads `blob:` URLs with `fetch` (`src/lib/upload.ts`).
- **Appearance** (Light, Dark, Auto) follows the phone's or browser's setting on Auto. The choice is stored on the device (`AsyncStorage`, `localStorage` on the web), not with the account.
- **Download on the web** builds a file link and revokes it straight after clicking (ACC-E35); iPhone shares the whole JSON as message text, which can be long.
- **Confirm dialogs** (sign out, remove PayID, delete) use `confirmAction`: a browser dialog on the web, an alert on iPhone.
- **Sheets** (Profile, Get paid) slide up on phones; on the desktop layout the You tab is the same single column.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| ACC-H1 | Change name or phone | Saved; own phone readable only by me | `rls_check.py` ("can't read anyone's phone number") |
| ACC-H2 | Change email with codes | New address signs in; events stay | none; manual `TWO_DEVICE_TEST.md` §5 |
| ACC-H3 | Set a PayID | Normalised and saved | `rls_check.py` ("a mobile PayID is saved in +61 format", "a valid ABN is accepted") |
| ACC-H4 | Delete with nothing outstanding | Deleted user; history kept for others | `delete_account.py` ("deletes the account", "the profile reads Deleted user", "the friend still has the payment history"); `code_only_account.py`; `unit_edgeFunctions.mjs` ("ACC-H4 …", only the caller's own files) |
| ACC-H5 | Download my data | JSON with my rows | `delete_account.py` ("export has their email, RSVP and debt", "export also covers collections…") |
| ACC-E1 | Avatar upload fails or too big | Message | none (`20261208000200_image_bucket_limits.sql` sets 5 MB; no test) |
| ACC-E2 | Profile save fails | Message | `account.test.tsx` ("ACC-E2: …") |
| ACC-E3 | Phone cleared in Profile | Allowed; hosting stays available (#237) | `code_only_account.py` ("the optional phone can be cleared", "a code account without a phone can host") |
| ACC-E4 | Same or invalid new email | Message, no request | none |
| ACC-E5 | Email change asked again within a minute, or over a limit | "Can't send a code just yet…" or "Too many codes asked for…" | `ChangeEmail.test.tsx` |
| ACC-E6 | Address already used by another account | Friendly error | none |
| ACC-E7 | Wrong code at either step | Message | none |
| ACC-E8 | Not a PayID, or a bad ABN | Refused | `rls_check.py` ("an ABN with a bad checksum is rejected", "nonsense is rejected") |
| ACC-E9 | Remove PayID while owed | Refused | `rls_check.py` ("a host can't remove their PayID while owed money") |
| ACC-E10 | Export fails | Message | none |
| ACC-E11 | Delete while signed out | 401 | `delete_account.py` ("logged-out visitors can't call it", "…nor the function"); `unit_edgeFunctions.mjs` ("ACC-E11 …") |
| ACC-E12 | Function can't read paths | 500, nothing deleted | `unit_edgeFunctions.mjs` ("ACC-E12 …") |
| ACC-E13 | Delete while hosting an upcoming event | Refused | `delete_account.py` ("refused while hosting an upcoming event"); `unit_edgeFunctions.mjs` ("ACC-E13 ACC-E14 ACC-E15 ACC-E16 …") |
| ACC-E14 | Delete with an open collection | Refused | `delete_account.py` ("refused while organising an open collection"); `unit_edgeFunctions.mjs` ("ACC-E13 ACC-E14 ACC-E15 ACC-E16 …") |
| ACC-E15 | Delete with refunds due | Refused | `unit_edgeFunctions.mjs` ("ACC-E13 ACC-E14 ACC-E15 ACC-E16 …", passes the refusal on); `delete_account.py` ("refused while someone waits for a refund", "...and so can the person who said no") |
| ACC-E16 | Delete while owing, or payment unconfirmed | Refused | `delete_account.py` ("refused while they owe money", "…still refused while the payment is unconfirmed"); `unit_edgeFunctions.mjs` ("ACC-E13 ACC-E14 ACC-E15 ACC-E16 …") |
| ACC-E17 | File removal fails after delete | Logged, files left | `unit_edgeFunctions.mjs` ("ACC-E17 …") |
| ACC-E18 | Queued email | Not sent (the sender is off) | `email_queue.py` (queue rules); `unit_sendEmails.mjs` ("off unless the switch and every setting are there") |
| ACC-E20 | Delete while a collection request is waiting | The waiting request is removed (fixed in #224) | `delete_account.py` ("their waiting collection request is gone") |
| ACC-E19 | Turn email reminders off | Fixed by J11: the You tab's switch (ACC-H12) | `email_queue.py` ("Jo can turn them off", "nothing is queued for someone who opted out"); `account.test.tsx` ("ACC-H12: …") |
| ACC-H6 | Pick Light, Dark or Auto (Appearance sheet) | Applies at once; kept on this device across sign-outs | `account.test.tsx` ("ACC-H6: …") |
| ACC-H7 | Sign out | This device to Welcome; other devices signed out at their next refresh (global sign-out) | `account.test.tsx` ("ACC-H7: …"); `tests/e2e/account.spec.ts` (from You, then back in with a code); `tests/e2e/host.spec.ts` (other devices not checked) |
| ACC-H8 | Remove PayID with nothing owed | Removed | `rls_check.py` ("with nothing owed, a PayID can be removed") |
| ACC-H9 | Albums row, with the album count | Opens Photos | `account.test.tsx` ("ACC-H9/PHO-H2: …"), `navigation.spec.ts` |
| ACC-H10 | Change an existing PayID | Replaced (upsert) | `tests/e2e/everyday.spec.ts` (ACC-H10) |
| ACC-E21 | Sign out while offline | Error ignored; still signed in; no message | none |
| ACC-E22 | Save Profile with the name emptied | Refused: Save is off, and a saved name is trimmed | `account.test.tsx` ("ACC-E22: …") |
| ACC-E23 | Profile save offline or with an expired session | Plain words through `friendlyError` (fixed in #294) | `account.test.tsx` ("ACC-E23: offline, the profile save alert says the connection failed") |
| ACC-E24 | PayID save or remove offline | Plain words (`friendlyError`); the PayID typed stays | `tests/components/media/payid.test.tsx` |
| ACC-E25 | PayID read fails | You row and sheet say it couldn't load (Try again), not that there's none; Ask for money keeps its form | `tests/components/media/payid.test.tsx`, `account.test.tsx`, `AskSheet.test.tsx` |
| ACC-E26 | Remove PayID while organising an open or funded collection | Refused, same message as ACC-E9 | none |
| ACC-E28 | `get_host_record` fails | Retired by J11 (#325): Y1 has no Came to / Hosted stats | n/a |
| ACC-E29 | Change email offline | Send and Continue: "Can't reach wya" (Continue fixed in #290) | `ChangeEmail.test.tsx` ("ACC-E29: Continue offline says the connection failed, not that the code is wrong") |
| ACC-E30 | Delete account offline | "Can't reach wya" (fixed in #285) | `DeleteAccount.test.tsx` ("ACC-E30: offline, the alert says the connection failed") |
| ACC-E31 | Delete when `delete-account` isn't deployed (fixed on production; the deploy now checks, #217) | Refused with the gateway's words | none |
| ACC-E32 | Delete while hosting an open event whose earliest candidate time has passed | Refused: it counts as upcoming until a time is locked (fixed in #308) | `delete_account.py` ("refused while hosting an open event whose earliest time has passed") |
| ACC-E33 | Other devices after delete | Signed out at next refresh; current token works until it expires | `code_only_account.py` ("the old session can't be refreshed"); `delete_account.py` ("the old sign-in no longer works") |
| ACC-E34 | Files after delete | Album, chat images, receipts, avatar removed; event covers and venue photos kept | none |
| ACC-E35 | Download my data on the web | File link revoked right after the click | none |
| ACC-E36 | Avatar upload offline | "Can't reach wya" | none |
| ACC-E37 | Code-only person on the You tab | Same page; Password reads Set or change and can be set (ACC-H13); email change, PayID, export and delete work | `code_only_account.py` ("a code account can set a PayID", "their export has the email, the event and the payment", "deletes the account") |
| ACC-E38 | Expired session on a You tab button | Photo, export, email: "Your sign-in has expired". Profile: plain words (#294); PayID: raw words. Delete: "Sign in first." | none |
| ACC-E39 | Sign-out after a successful delete | Signs out on this device only and the button stops spinning (fixed in #311: the deleted user's `infinity` ban made Auth answer 500, so the session stayed) | `DeleteAccount.test.tsx` ("ACC-H4: … signs out on this device only", "ACC-E39: the button stops spinning"); `delete_account.py` ("signing out afterwards doesn't break Auth") |
| ACC-H11 | Your groups | Sheet lists each group and its size; empty says how to make one | `account.test.tsx` ("ACC-H11: …") |
| ACC-H12 | Email reminders switch | `set_email_reminders`; the switch moves at once | `account.test.tsx` ("ACC-H12: …") |
| ACC-H13 | Set a password from You | 8+ characters, then a code emailed by `reauthenticate`; saved with `updateUser` and the code; shorter refused without a request | `account.test.tsx` ("ACC-H13: …") |
| ACC-E41 | Wrong code when setting a password | Message; sheet stays open | `account.test.tsx` ("ACC-E41: …") |
| ACC-H14 | Activity row | Opens Activity | `account.test.tsx` ("ACC-H14: …") |
| ACC-H16 | Hidden people row | Who you hid, with Stop hiding; see chat.md CHAT-H25 | `account.test.tsx` ("CHAT-H25: …") |
| ACC-H15 | Privacy and Support rows | The website page opens | `account.test.tsx` ("ACC-H15: …") |
| ACC-E40 | Email reminders save fails | Message; the switch flips back | `account.test.tsx` ("ACC-H12: … (ACC-E40)") |
