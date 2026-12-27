# Verified guests (#96): design

**Decision (option A):** a guest is a normal account that signs in with a code (8 digits) sent to their email, with no password. The same account is reused if that address already has one. We never match people by name.

Why: every access rule (`is_event_guest`, RLS, `get_event_addresses`, deletion, PayID privacy) already hangs off `auth.uid()`. A separate "participant" record would need all of those rewritten and kept in step.

## What's built (slice 1)
- `src/components/auth/useEmailCode.ts` and `CodeBoxes.tsx`: the shared email-then-code step (`send-code` / `verifyOtp`, 8 boxes, 60 s resend).
- `supabase/functions/send-code` + `take_code_slot` (migration `20261209000100`): 5 codes per inbox per hour (a `+tag` or capitals count as the same inbox) and 500 a day for the whole site, checked before Auth sends the email. Tests: `supabase/tests/code_limits.sql`.
- Sign in (`src/app/(auth)/login.tsx`, which is also welcome and sign-up, #426) is code first; a password is optional.
- The collection link page (`src/app/c/[code].tsx`) opens `src/components/EmailCodeSignIn.tsx` in a sheet; the "I'm in" tap goes through once the code is entered.
- The invite page (`src/app/invite/[code].tsx`) asks for the answer first, then `src/components/invite/SaveAnswerSheet.tsx` takes a name, email and code. `accept_invite` then runs, so a new guest and an existing account holder both land on the event.

## Needs setting up in Supabase (both projects)
- Authentication → Email templates: **Magic link** and **Confirm signup** must show `{{ .Token }}` (the code), not only the link. Leave the link out: a forwarded link shouldn't sign anyone in.
- Production: keep "Confirm email" on, so nobody can pre-register someone else's address with a password.

## Money actions
Confirming, rejecting or reporting a payment (`claim_paid`, `confirm_received`, `dispute_payment`, `confirm_receipt_share`) needs a signed-in session as the right person, and the database checks that. Our emails carry a code and no link, so a forwarded email can't sign anyone in. A session exists only after someone types a code (or password) on that device. `rls_check.py` checks that signed-out callers are refused. A fresh code on every confirmation would only help against a stolen, unlocked phone; not built.

## Known gaps
- **Change email needs only one code.** Tested twice on wya-dev with Secure email change on: the first correct code (new address, then old address) finished the change, and the other code was refused. So someone on a stolen, signed-in phone could move the account to an inbox they control. Closing it means doing the change in an Edge Function that checks both inboxes. Not built; the same phone could already see the person's events and confirm payments.
- Auth's own `/otp` endpoint still answers if someone calls it directly, skipping `send-code`. Supabase still allows one code per address per minute and the hourly email cap you set in the dashboard. Close it only if it gets abused.

## Not done yet (tracked on #362)
- The two-device test: `docs/TWO_DEVICE_TEST.md`. #96 closed with the build done; the run is part of #362. It covers expiry, session recovery and forwarded links, which nothing else tests.
- Linking and upgrading need no work: a code account is a normal account, so there is nothing to merge. Deletion and export for guests are done and tested (#172, #174, #176, `code_only_account.py`).
- Decisions to write down (comment on #362): whether the one-code change-email gap above is acceptable for the beta.

## Decided
1. **A phone number is optional (2026-12-10, #237).** Code-only accounts can host events and collections without adding one. Profile still lets people save or clear their own number; nobody else can read it. This replaces the 2026-12-09 hosting gate.
2. **Same person, two addresses: Account → Profile → Change email** (`src/components/ChangeEmail.tsx`). Codes go to the new address and, with "Secure email change" on, to the old one too. The account (events, bills) stays. Needs the "Change email address" template to show `{{ .Token }}` on both projects.

## Checked
3. **Password plus code on one address: checked on production (2026-12-09).** Someone signed up with a password and never confirmed; when the real owner then signed in with a code, that password stopped working. Supabase handles it.
4. **A guest who gets paid.** Nothing extra is needed: a code account has the Account tab, and "Add your PayID first" already opens it. We only need a test.
