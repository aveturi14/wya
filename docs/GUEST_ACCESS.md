# Verified guests (#96): design

**Decision (option A):** a guest is a normal account that signs in with a six-digit code sent to their email, with no password. The same account is reused if that address already has one. We never match people by name.

Why: every access rule (`is_event_guest`, RLS, `get_event_addresses`, deletion, PayID privacy) already hangs off `auth.uid()`. A separate "participant" record would need all of those rewritten and kept in step.

## What's built (slice 1)
- `components/EmailCodeSignIn.tsx`: name + email, then the code (`signInWithOtp` / `verifyOtp`, 60 s resend).
- The invite page (`app/invite/[code].tsx`) uses it. A session appearing runs `accept_invite`, so a new guest and an existing account holder both land back on the event.

## Needs setting up in Supabase (both projects)
- Authentication → Email templates: **Magic link** and **Confirm signup** must show `{{ .Token }}` (the code), not only the link. Leave the link out: a forwarded link shouldn't sign anyone in.
- Production: keep "Confirm email" on, so nobody can pre-register someone else's address with a password.

## Not built yet (tracked on #96)
- Per-address (5/hour) and global (500/day) limits. Supabase only gives one code per address per 60 s and a global hourly email cap, so the per-address limit needs a small Edge Function in front.
- Fresh code before confirming or rejecting a payment.
- A guest who becomes a payment recipient adding a PayID without a full profile.
- Linking/upgrading, collisions, deletion and export for guests (#55), and two-device tests.
- The collection link page (`app/c/[code].tsx`) still uses the password sign-up.
