# Account

The You tab: profile, photo, changing the sign-in email, PayID, Your dues, appearance, signing out, downloading your data and deleting the account. Email reminders have an opt-out in the database but no screen yet.

Sources: `app/(tabs)/account.tsx` (`pickAvatar`, `saveProfile`, `?payid=1`), `components/ChangeEmail.tsx` (`send`, `verify`), `components/pledges/GetPaidCard.tsx` (set and remove PayID), `lib/payidPrompt.ts` (`offerPayidSetup` sends people here), `components/DeleteAccount.tsx` (`download`, `remove`), `supabase/functions/delete-account/index.ts`, `hooks/useAuth.tsx` (`signOut`). Database: `set_payid`, `normalize_payid` (`20261011000000_pledges.sql`), `remove_payid` (`20261021000000_collections.sql`), `delete_my_account`, `export_my_data` (`20261209000200_delete_export_complete.sql`), `get_email_reminders`, `set_email_reminders`, `notifications_enqueue_email` (`20261209000400_email_queue.sql`), `get_my_phone` (`20261207000300_declined_and_phone.sql`).

Legend: [README](README.md#how-to-read-these).

## 1. Profile, photo, email

```mermaid
flowchart TD
  %% src: app/(tabs)/account.tsx
  Y(["You tab"]) -->|"tap the avatar"| pick["Photo library"]
  pick -->|"cancelled"| Y
  pick -->|"picked"| av[["Upload to avatars/my-id/avatar, replace in place; profiles update avatar_url with a version"]]:::sys
  av -->|"fails, e.g. over 5 MB"| ACCE1["ACC-E1: Could not update photo"]:::err
  av -->|"ok"| Y

  Y -->|"Profile"| prof["Sheet: name, phone optional, email"]
  prof -->|"Save"| sp[["profiles update full_name, phone"]]:::sys
  sp -->|"error"| ACCE2["ACC-E2: Error, with the message"]:::err
  sp -->|"ok"| Y
  sp -->|"phone cleared"| ACCE3["ACC-E3: Phone cleared; hosting stays available"]:::sys
  ACCE3 -->|"continue"| Y

  %% src: components/ChangeEmail.tsx; Supabase secure email change can ask for codes at both addresses
  prof -->|"Change email"| addr["New email"]
  addr -->|"Send codes"| ok1{"Has @ and differs from the current one?"}
  ok1 -->|"no"| ACCE4["ACC-E4: Enter a different email address"]:::err
  ok1 -->|"yes"| uu[["auth.updateUser email"]]:::sys
  uu -->|"429"| ACCE5["ACC-E5: Wait a minute before asking for another code"]:::err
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

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 2. PayID

```mermaid
flowchart TD
  %% src: account.tsx Get paid row, ?payid=1 from offerPayidSetup; components/pledges/GetPaidCard.tsx
  P1(["You tab: Get paid"]) --> card
  P2(["A payid_required or needs_payid refusal: Add PayID"]) -->|"/account?payid=1"| card
  card["Get paid sheet: mobile, email or ABN"] -->|"Save"| sp[["set_payid: normalised, mobile to +61, ABN checksum"]]:::sys
  sp -->|"not a PayID"| ACCE8["ACC-E8: That doesn't look like a PayID. Use your mobile number, email or ABN"]:::err
  sp -->|"ok"| saved(("Saved; bills and collections can now ask to be paid"))
  card -->|"Remove, then confirm"| rp[["remove_payid"]]:::sys
  rp -->|"people still owe you"| ACCE9["ACC-E9: People still owe you money, so your PayID can't be removed yet. You can change it instead"]:::err
  rp -->|"ok"| removed(("Removed; sending a bill or collecting needs one again"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Signing out, your data, deleting the account

```mermaid
flowchart TD
  %% src: account.tsx sign out; components/DeleteAccount.tsx
  Y(["You tab"]) -->|"Sign out, then confirm"| so[["auth.signOut"]]:::sys
  so --> welcome(("Root layout: Welcome"))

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
  files --> out[["signOut"]]:::sys
  out --> welcome

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Email reminders

```mermaid
flowchart TD
  %% src: 20261209000400_email_queue.sql; no app screen calls set_email_reminders yet
  N(["A notification row is written, e.g. split_owed, payment_claimed"]) --> q[["Trigger notifications_enqueue_email"]]:::sys
  q --> opt{"profiles.email_reminders on? default yes"}
  opt -->|"no"| skip(("Nothing queued"))
  opt -->|"yes"| cap{"Type is emailed, and under 3 per person per hour?"}
  cap -->|"no"| skip
  cap -->|"yes"| out[["private.email_outbox, up to 5 attempts"]]:::sys
  out --> ACCE18["ACC-E18: Nothing sends yet: the sender needs a credential, #100 and #154"]:::undecided
  Y(["Turning reminders off"]) --> ACCE19["ACC-E19: set_email_reminders exists, but no screen offers it"]:::undecided

  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## Platform differences

- **Data export:** the web downloads a JSON file; iPhone opens the share sheet with the text.
- **Avatar:** both use the image picker; the web reads `blob:` URLs with `fetch` (`lib/upload.ts`).
- **Appearance** (Light, Dark, Auto) follows the phone's or browser's setting on Auto.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| ACC-H1 | Change name or phone | Saved; own phone readable only by me | `rls_check.py` ("can't read anyone's phone number") |
| ACC-H2 | Change email with codes | New address signs in; events stay | none; manual `TWO_DEVICE_TEST.md` §5 |
| ACC-H3 | Set a PayID | Normalised and saved | `rls_check.py` ("a mobile PayID is saved in +61 format", "a valid ABN is accepted") |
| ACC-H4 | Delete with nothing outstanding | Deleted user; history kept for others | `delete_account.py` ("deletes the account", "the profile reads Deleted user", "the friend still has the payment history"); `code_only_account.py` |
| ACC-H5 | Download my data | JSON with my rows | `delete_account.py` ("export has their email, RSVP and debt", "export also covers collections…") |
| ACC-E1 | Avatar upload fails or too big | Message | none (`20261208000200_image_bucket_limits.sql` sets 5 MB; no test) |
| ACC-E2 | Profile save fails | Message | none |
| ACC-E3 | Phone cleared in Profile | Allowed; hosting stays available (#237) | `code_only_account.py` ("the optional phone can be cleared", "a code account without a phone can host") |
| ACC-E4 | Same or invalid new email | Message, no request | none |
| ACC-E5 | Email change asked again within a minute | "Wait a minute…" | none |
| ACC-E6 | Address already used by another account | Friendly error | none |
| ACC-E7 | Wrong code at either step | Message | none |
| ACC-E8 | Not a PayID, or a bad ABN | Refused | `rls_check.py` ("an ABN with a bad checksum is rejected", "nonsense is rejected") |
| ACC-E9 | Remove PayID while owed | Refused | `rls_check.py` ("a host can't remove their PayID while owed money") |
| ACC-E10 | Export fails | Message | none |
| ACC-E11 | Delete while signed out | 401 | `delete_account.py` ("logged-out visitors can't call it", "…nor the function") |
| ACC-E12 | Function can't read paths | 500, nothing deleted | none |
| ACC-E13 | Delete while hosting an upcoming event | Refused | `delete_account.py` ("refused while hosting an upcoming event") |
| ACC-E14 | Delete with an open collection | Refused | none |
| ACC-E15 | Delete with refunds due | Refused | none |
| ACC-E16 | Delete while owing, or payment unconfirmed | Refused | `delete_account.py` ("refused while they owe money", "…still refused while the payment is unconfirmed") |
| ACC-E17 | File removal fails after delete | Logged, files left | none |
| ACC-E18 | Queued email | Not sent (no sender yet) | `email_queue.py` (queue rules only) |
| ACC-E20 | Delete while a collection request is waiting | The waiting request is removed (fixed in #224) | `delete_account.py` ("their waiting collection request is gone") |
| ACC-E19 | Turn email reminders off | Database only, no screen | `email_queue.py` ("Jo can turn them off", "nothing is queued for someone who opted out") |
