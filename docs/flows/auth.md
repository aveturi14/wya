# Sign-up and sign-in

How someone gets an account and a session: password sign-up, the emailed code (`send-code`), password sign-in, forgot and reset, and where the root layout sends people afterwards (`returnTo`).

Sources: `app/_layout.tsx` (`RootLayoutNav`), `app/(auth)/welcome.tsx`, `login.tsx`, `register.tsx`, `forgot.tsx`, `app/reset-password.tsx`, `components/EmailCodeSignIn.tsx`, `hooks/useAuth.tsx`, `supabase/functions/send-code/index.ts`, `supabase/migrations/20261209000100_code_limits.sql` (`take_code_slot`).

Legend, ID scheme and colours: [README](README.md#how-to-read-these).

## 1. Where the root layout sends you

Runs on every route change once the stored session has loaded (`useAuth().loading` is false).

```mermaid
flowchart TD
  %% src: app/_layout.tsx RootLayoutNav useEffect
  start(["Any route opens"]) --> loaded{"Session loaded?"}
  loaded -->|"no: still reading storage"| wait["Nothing happens yet"]
  wait -->|"getSession resolves"| loaded
  loaded -->|"yes"| signed{"Signed in?"}

  %% src: app/_layout.tsx, list of protected first segments
  signed -->|"no"| prot{"First segment is pay, collect, event, receipt, dues or activity?"}
  prot -->|"yes"| toLogin["Login, with returnTo = current path"]
  prot -->|"no"| open{"In (auth), invite, c or reset-password?"}
  open -->|"yes"| stay(("Stays on the page"))
  open -->|"no: tabs, index, anything else"| toWelcome["Welcome"]

  signed -->|"yes"| inAuth{"On an (auth) page?"}
  inAuth -->|"no"| stay2(("Stays on the page"))
  %% src: app/_layout.tsx, returnTo regex
  inAuth -->|"yes"| rt{"returnTo is a path inside wya: one slash, not two?"}
  rt -->|"yes"| back["Goes to returnTo"]
  rt -->|"no, missing, or https://..."| home["Home tab"]

  %% src: app/index.tsx
  root(["Opens the site root"]) -->|"Redirect"| toWelcome

  AUTHE1["AUTH-E1: returnTo is an outside URL, like https://evil.example or //evil.example"]:::err
  rt -.->|"crafted link"| AUTHE1
  AUTHE1 -.->|"ignored"| home

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
```

## 2. Sign up with a password

```mermaid
flowchart TD
  %% src: app/(auth)/welcome.tsx
  W(["Welcome"]) -->|"Get started"| R["Register: name, email, password, phone optional"]
  W -->|"I already have an account"| L["Login"]
  R -->|"Already have an account? keeps returnTo"| L

  %% src: app/(auth)/register.tsx handleRegister
  R -->|"Create account"| v1{"Name, email and password filled?"}
  v1 -->|"no"| AUTHE2["AUTH-E2: Fill in your name, email and a password"]:::err
  v1 -->|"yes"| v2{"Password 8+ characters?"}
  v2 -->|"no"| AUTHE3["AUTH-E3: Your password needs at least 8 characters"]:::err
  v2 -->|"yes"| su[["supabase.auth.signUp with full_name and phone in metadata"]]:::sys
  %% src: migrations handle_new_user trigger makes the profile row
  su --> tr[["Trigger handle_new_user creates the profile"]]:::sys
  su -->|"Auth error, e.g. already registered, weak password"| AUTHE4["AUTH-E4: Auth's message shown as is"]:::err
  su -->|"session returned: email confirmation off, as on wya-dev"| sess[["Session appears"]]:::sys
  su -->|"no session: confirmation on, as planned for production"| code["Check your email: code step"]
  sess --> layout(("Root layout moves on: returnTo or Home"))

  %% src: register.tsx handleConfirm
  code -->|"Continue"| c1{"Code 6+ digits?"}
  c1 -->|"no"| AUTHE5["AUTH-E5: Enter the code from the email"]:::err
  c1 -->|"yes"| vo[["verifyOtp type signup, then type email if that fails"]]:::sys
  vo -->|"ok"| sess
  vo -->|"both fail"| AUTHE6["AUTH-E6: That code is wrong or has expired"]:::err
  AUTHE6 -->|"retype"| code
  code -->|"Send a new code, after a 60 s wait"| rs[["auth.resend type signup"]]:::sys
  rs -->|"error"| AUTHE7["AUTH-E7: friendlyError, e.g. rate limit"]:::err
  rs -->|"ok"| code
  code -->|"Use a different email"| R

  AUTHE8["AUTH-E8: Register with an address that already has an account while confirmation is on: Auth hides it, so no code arrives"]:::undecided
  su -.->|"production only, unverified"| AUTHE8

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 3. Sign in with a password, and forgot or reset

```mermaid
flowchart TD
  %% src: app/(auth)/login.tsx handleLogin
  L(["Login, maybe with returnTo"]) -->|"Sign in"| f{"Email and password filled?"}
  f -->|"no"| AUTHE9["AUTH-E9: Enter your email and password"]:::err
  f -->|"yes"| sp[["signInWithPassword"]]:::sys
  sp -->|"ok"| layout(("Root layout: returnTo or Home"))
  sp -->|"wrong password, unknown email, code-only account"| AUTHE10["AUTH-E10: Auth's message, e.g. Invalid login credentials"]:::err
  L -->|"New here? keeps returnTo"| R["Register"]

  %% src: app/(auth)/forgot.tsx send
  L -->|"Forgot password? passes email"| F["Forgot: email"]
  F -->|"Send reset link"| fe{"Contains @ ?"}
  fe -->|"no"| AUTHE11["AUTH-E11: Enter the email you signed up with"]:::err
  fe -->|"yes"| rp[["resetPasswordForEmail, redirect to web /reset-password"]]:::sys
  rp -->|"error, e.g. rate limit"| AUTHE12["AUTH-E12: Auth's message"]:::err
  rp -->|"ok, account or not"| sent["Same notice either way: If X has an account, a link is on its way"]
  sent -->|"Send it again"| rp
  sent -.->|"email link, opens in a browser"| RP

  %% src: app/reset-password.tsx
  RP(["/reset-password with tokens in the hash"]) --> plat{"Web?"}
  plat -->|"no: the app reads no hash"| noLink
  plat -->|"yes"| hash{"Hash has error_description?"}
  hash -->|"yes"| AUTHE13["AUTH-E13: Link error shown, e.g. expired"]:::err
  hash -->|"no"| tok{"access and refresh tokens present?"}
  tok -->|"no"| noLink["Open the link from your email on this device: Send a new link"]
  tok -->|"yes"| ss[["setSession, tokens wiped from the address bar"]]:::sys
  ss -->|"error"| AUTHE14["AUTH-E14: This link has expired or was already used"]:::err
  ss -->|"ok"| newpw["Pick a new password"]
  noLink -->|"Send a new link"| F
  newpw -->|"Save and sign in"| pl{"8+ characters?"}
  pl -->|"no"| AUTHE15["AUTH-E15: Your password needs at least 8 characters"]:::err
  pl -->|"yes"| up[["auth.updateUser password"]]:::sys
  up -->|"error"| AUTHE16["AUTH-E16: Auth's message"]:::err
  up -->|"ok"| home(("Home"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Sign in with an emailed code (guests, #96)

Used on the invite page and the collection link page, never on Login. The account is created if the address is new.

```mermaid
flowchart TD
  %% src: components/EmailCodeSignIn.tsx send
  E(["Invite or collection link: Continue with email"]) --> d["Your name, email"]
  d -->|"Email me a code"| ok1{"Name filled and email has @ ?"}
  ok1 -->|"no"| AUTHE17["AUTH-E17: Fill in your name and email"]:::err
  ok1 -->|"yes"| fn[["Edge Function send-code"]]:::sys

  %% src: supabase/functions/send-code/index.ts
  fn --> b{"Email present and at most 254 chars?"}
  b -->|"no"| AUTHE18["AUTH-E18: 400 bad_email"]:::err
  b -->|"yes"| slot[["take_code_slot: 5 per inbox per hour, plus-tags folded; 500 a day site-wide"]]:::sys
  slot -->|"hint bad_email"| AUTHE18
  slot -->|"hint rate_limited"| AUTHE19["AUTH-E19: 429 Too many codes asked for. Try again in an hour"]:::err
  slot -->|"other database error"| AUTHE20["AUTH-E20: 500 Something went wrong"]:::err
  slot -->|"ok"| otp[["Auth signInWithOtp, shouldCreateUser, full_name"]]:::sys
  otp -->|"429 from Auth: once a minute per address"| AUTHE21["AUTH-E21: Wait a minute before asking for another code"]:::err
  otp -->|"other Auth error"| AUTHE22["AUTH-E22: 502 Couldn't send the code"]:::err
  otp -->|"sent"| c["Code step: We sent a code to X"]

  %% src: EmailCodeSignIn.tsx verify
  c -->|"Continue"| len{"6+ digits?"}
  len -->|"no"| AUTHE5b["AUTH-E5: Enter the code from the email"]:::err
  len -->|"yes"| vo[["verifyOtp type email"]]:::sys
  vo -->|"ok: new or existing account"| sess(("Session appears; the page that holds the form re-runs"))
  vo -->|"fail"| AUTHE6b["AUTH-E6: That code is wrong or has expired"]:::err
  c -->|"Send a new code, after 60 s"| fn
  c -->|"Use a different email"| d

  AUTHE23["AUTH-E23: Calling Auth's /otp endpoint directly skips take_code_slot; only Auth's own limits apply"]:::undecided
  otp -.->|"known shortcut in send-code"| AUTHE23

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## Platform differences

- **Reset link:** only the web page reads the tokens in the address (`detectSessionInUrl` is off). On iPhone, `/reset-password` shows "Open the link from your reset email on this device". The email link itself opens `https://wya.expo.app` in a browser.
- **Code field:** `textContentType="oneTimeCode"` lets iOS offer the code from Mail; the web gets `autoComplete="one-time-code"`.
- **Environments:** `wya-dev` has email confirmation off, so password sign-up gives a session straight away and the code step never shows. Production is set up to send a code (Confirm signup template), so step 2's code branch is the production path.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| AUTH-H1 | Register with name, email, 8+ char password (confirmation off) | Session; profile row from metadata; Home or `returnTo` | none (accounts are made by the seed and test helpers, not the screen) |
| AUTH-H2 | Register, confirmation on, correct code | Session after `verifyOtp` | none |
| AUTH-H3 | Sign in with password | Session; Home or `returnTo` | none for the screen; every database test signs in through the Auth API (`phase8/_harness.py`) |
| AUTH-H4 | Emailed code sign-in, new address | Account created with the typed name; session | `code_only_account.py` ("a code is enough to sign in"); manual `docs/TWO_DEVICE_TEST.md` §2 |
| AUTH-H5 | Forgot, then reset on the web | New password saved; Home | none |
| AUTH-E1 | `returnTo` is `https://…` or `//…` | Ignored; Home | none |
| AUTH-E2 | Register with a field empty | Message, no request | none |
| AUTH-E3 | Register with a password under 8 | Message, no request | none |
| AUTH-E4 | Register with an address already registered (confirmation off) | Auth's "already registered" message | none |
| AUTH-E5 | Code shorter than 6 digits | Message, no request | none |
| AUTH-E6 | Wrong or expired code | "That code is wrong or has expired" | none |
| AUTH-E7 | Resend refused by Auth | Friendly message | none |
| AUTH-E8 | Register an existing address with confirmation on | No session, no code (Auth hides that the address exists); user stuck on the code step | none; behaviour unverified |
| AUTH-E9 | Sign in with a field empty | Message, no request | none |
| AUTH-E10 | Wrong password, or password sign-in on a code-only account | Auth's message | `code_only_account.py` ("there is no password to guess") |
| AUTH-E11 | Forgot with no `@` | Message, no request | none |
| AUTH-E12 | Forgot refused by Auth (rate limit) | Auth's message | none |
| AUTH-E13 | Reset link carries `error_description` | Shown; no form | none |
| AUTH-E14 | Reset link expired or reused | "This link has expired or was already used" | none |
| AUTH-E15 | New password under 8 | Message | none |
| AUTH-E16 | `updateUser` refused | Auth's message | none |
| AUTH-E17 | Code form with name or email missing | Message, no request | none |
| AUTH-E18 | `send-code` with a bad address | 400 `bad_email` | `code_limits.sql` (database half only) |
| AUTH-E19 | 6th code for one inbox in an hour, or past 500 a day | 429 `rate_limited` | `code_limits.sql`; manual `TWO_DEVICE_TEST.md` §8 |
| AUTH-E20 | `take_code_slot` fails another way | 500 | none |
| AUTH-E21 | Second code within a minute (Auth's rule) | "Wait a minute…" | none |
| AUTH-E22 | Auth can't send | 502 | none |
| AUTH-E23 | Auth `/otp` called directly | Only Auth's limits apply (known shortcut) | none |
