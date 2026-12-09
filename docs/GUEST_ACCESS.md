# Verified guests (#96): design

**Decision (option A):** a guest is a normal account that signs in with a six-digit code sent to their email, with no password. The same account is reused if that address already has one. We never match people by name.

Why: every access rule (`is_event_guest`, RLS, `get_event_addresses`, deletion, PayID privacy) already hangs off `auth.uid()`. A separate "participant" record would need all of those rewritten and kept in step.

## What's built (slice 1)
- `components/EmailCodeSignIn.tsx`: name + email, then the code (`send-code` / `verifyOtp`, 60 s resend).
- `supabase/functions/send-code` + `take_code_slot` (migration `20261209000100`): 5 codes per inbox per hour (a `+tag` or capitals count as the same inbox) and 500 a day for the whole site, checked before Auth sends the email. Tests: `supabase/tests/code_limits.sql`.
- The collection link page (`app/c/[code].tsx`) uses it too; the "I'm in" tap goes through once the code is entered.
- The invite page (`app/invite/[code].tsx`) uses it. A session appearing runs `accept_invite`, so a new guest and an existing account holder both land back on the event.

## Needs setting up in Supabase (both projects)
- Authentication → Email templates: **Magic link** and **Confirm signup** must show `{{ .Token }}` (the code), not only the link. Leave the link out: a forwarded link shouldn't sign anyone in.
- Production: keep "Confirm email" on, so nobody can pre-register someone else's address with a password.

## Money actions
Confirming, rejecting or reporting a payment (`claim_paid`, `confirm_received`, `dispute_payment`, `confirm_receipt_share`) needs a signed-in session as the right person, and the database checks that. Our emails carry a code and no link, so a forwarded email can't sign anyone in. A session exists only after someone types a code (or password) on that device. `rls_check.py` checks that signed-out callers are refused. A fresh code on every confirmation would only help against a stolen, unlocked phone; not built.

## Known gap
- Auth's own `/otp` endpoint still answers if someone calls it directly, skipping `send-code`. Supabase still allows one code per address per minute and the hourly email cap you set in the dashboard. Close it only if it gets abused.

## Not built yet (tracked on #96)
- Linking/upgrading, collisions, deletion and export for guests (#55), and two-device tests.

## Decisions for the founders
1. **Can someone who only used a code host events?** Today yes: a code account is a full account. #96 says organising needs a full account. Options: (a) allow it, since it's the same account; (b) ask for a password, or a name and phone, before the first "Create event". Leaning (a) for the beta.
2. **Same person, two email addresses.** They end up with two accounts, each with its own events and bills. Options: (a) accept it for the beta and merge by hand if someone asks; (b) a "change email" button in Account (verified by a code); (c) automatic merging, which we should not build. Leaning (a), then (b).
3. **Password plus code on one address.** It's one account, so nothing is duplicated. To check before launch: on production (Confirm email on), someone signs up for an address with a password but never confirms it, then the real owner signs in with a code. The pre-set password must not still work. If it does, clear the password when an unconfirmed account is first confirmed by a code.
4. **A guest who gets paid.** Nothing extra is needed: a code account has the Account tab, and "Add your PayID first" already opens it. We only need a test.
