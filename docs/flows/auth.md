# Sign-up and sign-in

How someone gets an account and a session: the emailed code (`send-code`, the main way in since J11 #325, and how new accounts are made), password sign-in for those who set one, forgot and reset, where the root layout sends people afterwards (`returnTo`), app start, losing the session mid-use, links opened signed out, and what a code-only account can do.

Sources: `src/app/_layout.tsx` (`RootLayoutNav`), `src/app/(auth)/login.tsx` (the first screen and sign-in in one, code first; `welcome.tsx` shows the same screen), `src/components/auth/Answers.tsx` (the changing answer), `src/components/auth/CodeBoxes.tsx`, `register.tsx` (now only a redirect to Login), `forgot.tsx`, `src/app/reset-password.tsx`, `src/app/index.tsx`, `src/app/+not-found.tsx`, `src/components/AuthShell.tsx` (the frame of every sign-in page, and Back), `src/components/EmailCodeSignIn.tsx`, `src/components/auth/AskName.tsx` (asks a nameless account for a name), `src/components/auth/useEmailCode.ts` (shared code logic; remembers the last email on the device), `src/hooks/useAuth.tsx`, `src/lib/supabase.ts` (session storage, token refresh), `src/lib/errors.ts`, `supabase/functions/send-code/index.ts`, `supabase/migrations/20261209000100_code_limits.sql` (`take_code_slot`), `20261010000100_fix_handle_new_user.sql` (`handle_new_user`).

Legend, ID scheme and colours: [README](README.md#how-to-read-these).

## 1. Where the root layout sends you

Runs on every route change once the stored session has loaded (`useAuth().loading` is false).

```mermaid
flowchart TD
  %% src: src/app/_layout.tsx RootLayoutNav useEffect
  start(["Any route opens"]) --> loaded{"Session loaded?"}
  loaded -->|"no: still reading storage"| wait["Nothing happens yet"]
  wait -->|"getSession resolves"| loaded
  loaded -->|"yes"| signed{"Signed in?"}

  %% src: src/app/_layout.tsx, list of protected first segments
  signed -->|"no"| prot{"The Money tab, or first segment pay, collect, event, receipt, dues, activity or events?"}
  prot -->|"yes"| toLogin["Login, with returnTo = current path"]
  prot -->|"no"| open{"In (auth), invite, c, reset-password or Page not found?"}
  open -->|"yes"| stay(("Stays on the page"))
  open -->|"no: tabs, index, anything else"| toWelcome["Welcome: the sign-in screen"]

  signed -->|"yes"| inAuth{"On an (auth) page?"}
  inAuth -->|"no"| stay2(("Stays on the page"))
  %% src: src/app/_layout.tsx, returnTo regex
  inAuth -->|"yes"| rt{"returnTo is a path inside wya: one slash, not two?"}
  rt -->|"yes"| back["Goes to returnTo"]
  rt -->|"no, missing, or https://..."| home["Home tab"]

  %% src: src/app/index.tsx
  root(["Opens the site root"]) -->|"Redirect"| toWelcome

  AUTHE1["AUTH-E1: returnTo is an outside URL, like https://evil.example or //evil.example"]:::err
  rt -.->|"crafted link"| AUTHE1
  AUTHE1 -.->|"ignored"| home

  %% src: src/app/_layout.tsx passes usePathname(), which has no ?query
  AUTHE25["AUTH-E25: returnTo keeps the path only: /event/x?tab=chat comes back as /event/x"]:::err
  toLogin -.->|"link had a ?query"| AUTHE25
  %% src: src/app/_layout.tsx, tabs are not in the protected list
  AUTHE24["AUTH-E24: A tab link other than /money, like /chats or /account?payid=1 opened signed out: Welcome, and the target is forgotten"]:::err
  toWelcome -.->|"was a tab page"| AUTHE24

  %% src: src/app/+not-found.tsx
  nf(["Opens a link wya doesn't have, signed in or out"]) --> nfp["AUTH-E26: Page not found"]:::err
  nfp -->|"Go home: / then the redirect above, to Welcome if signed out"| root
  %% src: src/app/index.tsx when signed in
  root -.->|"signed in: Welcome is an (auth) page"| home

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
```

## 2. Sign in or sign up with a code (S1, J11, #426, L1 to L6 #433)

Password registration is gone: `register.tsx` only redirects to Login (keeping `returnTo`), and the same "Send code" button makes a new account. Retired rows: AUTH-H1, AUTH-H2, AUTH-E2, AUTH-E3, AUTH-E4, AUTH-E8 (see Coverage).

```mermaid
flowchart TD
  %% src: src/app/(auth)/welcome.tsx re-exports login.tsx; register.tsx redirects to login
  W(["Welcome, Login or Register"]) -->|"one screen, returnTo kept"| L
  %% src: src/app/(auth)/login.tsx, LAST_EMAIL_KEY in src/components/auth/useEmailCode.ts
  L{"Laptop (1024 and wider)?"}
  L -->|"no"| first["L1: wya. with a changing answer; Continue with email"]
  L -->|"yes"| e
  first -->|"Continue with email"| e["L2 (laptop: L6, the answers beside it): What's your email? The keyboard is up"]
  e -->|"Back, on a phone"| first
  %% src: LAST_EMAIL_KEY in src/components/auth/useEmailCode.ts
  kept[["An email kept on this device"]]:::sys -.-> AUTHH10["AUTH-H10: The box is already filled in"]
  AUTHH10 --> e
  e -->|"Send code"| has{"Email has @ ?"}
  has -->|"no"| AUTHE39["AUTH-E39: Enter your email"]:::err
  has -->|"yes"| fn[["send-code with the email alone (section 4)"]]:::sys
  fn -->|"refused or offline"| sec4["Messages as in section 4: AUTH-E18 to E22, E29"]:::err
  fn -->|"sent"| keep[["Email kept on this device (AsyncStorage), never on a server"]]:::sys
  keep --> c["L3: Enter your code, 8 boxes, no button; the steps crossfade (M20)"]
  c -->|"8th digit"| vo[["verifyOtp type email; the boxes stop taking input"]]:::sys
  vo -->|"ok"| layout(("Root layout: returnTo or Home"))
  vo -->|"wrong: AUTH-E6, boxes empty"| c
  vo -->|"offline: AUTH-E28, digits stay"| again["Try again, under the boxes"]:::err
  again -->|"Try again"| vo
  c -->|"Back: the email stays filled in and editable (M20)"| e
  c -->|"Send a new code, after 60 s"| fn
  first -.->|"came from a link or an invite"| AUTHH12["AUTH-H12: Back arrow to where they were"]
  e -->|"Use a password instead, with an email"| P["L5: password (section 3)"]
  e -.->|"Use a password instead, no email"| AUTHE39
  %% src: send-code makes the account when the address is new
  %% src: src/components/auth/AskName.tsx, mounted once in src/app/_layout.tsx (#361)
  layout -.->|"profile loaded, name blank; not on reset-password"| AUTHE40["AUTH-E40: Required step What's your name? (L4; a dialog on a laptop)"]
  AUTHE40 -->|"Save name, or Return"| nb{"Blank?"}
  nb -->|"yes"| AUTHE41["AUTH-E41: Nothing is sent; Save name stays off"]:::err
  nb -->|"no"| up[["profiles update full_name"]]:::sys
  up -->|"ok"| AUTHH11["AUTH-H11: The step closes for good; the page stays"]
  up -->|"fails"| AUTHE42["AUTH-E42: Why it failed; the typed name stays"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Sign in with a password, and forgot or reset

```mermaid
flowchart TD
  %% src: src/app/(auth)/login.tsx handleLogin
  L(["L5: Enter your password, For the email given on L2"]) -->|"Sign in"| f{"Password filled?"}
  f -->|"no"| AUTHE9["AUTH-E9: Enter your email and password"]:::err
  f -->|"yes"| sp[["signInWithPassword"]]:::sys
  sp -->|"ok"| layout(("Root layout: returnTo or Home"))
  sp -->|"wrong password, unknown email, code-only account"| AUTHE10["AUTH-E10: Auth's message, e.g. Invalid login credentials"]:::err
  L -->|"Email me a code instead"| C["L2: the email step (section 2)"]

  %% src: src/app/(auth)/forgot.tsx send
  L -->|"Forgot password? passes email"| F["Forgot: email"]
  F -->|"Send reset link"| fe{"Contains @ ?"}
  fe -->|"no"| AUTHE11["AUTH-E11: Enter the email you signed up with"]:::err
  fe -->|"yes"| rp[["resetPasswordForEmail, redirect to web /reset-password"]]:::sys
  rp -->|"rate limit (429)"| AUTHE12["AUTH-E12: Reads the same as sent"]:::err
  rp -->|"ok, account or not"| sent["Same notice either way: If X has an account, a link is on its way"]
  sent -->|"Send it again"| rp
  sent -.->|"email link, opens in a browser"| RP

  %% src: src/app/reset-password.tsx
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

  %% src: login.tsx, forgot.tsx, reset-password.tsx use friendlyError since #294
  AUTHE27b["AUTH-E27: No connection on Sign in, Send reset link or Save: Can't reach wya (fixed in #294)"]:::err
  sp & rp & up -->|"offline"| AUTHE27b

  %% src: reset-password.tsx, noLink is checked && !session
  RP -.->|"already signed in, no tokens in the link"| AUTHE36["AUTH-E36: Form shows for the signed-in account: sets a password without asking for the old one"]:::err
  AUTHE36 -->|"Save and sign in"| pl
  ss -.->|"signed in as someone else"| AUTHE35["AUTH-E35: The link's account replaces the current session"]:::err
  AUTHE35 --> newpw

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Sign in with an emailed code (guests, #96)

On an invite, choosing an answer opens “Save your answer”. On a collection link, “I'm in” opens the same sheet with its own heading (`EmailCodeSignIn`, #435). Both create an account if the address is new. Login (section 2) uses the same steps without the name. Every successful send keeps the email on the device for Login (AUTH-H10).

```mermaid
flowchart TD
  %% src: src/components/EmailCodeSignIn.tsx send
  E(["Invite or collection link"]) -->|"choose an invite answer or continue on a collection"| d["Your name, email"]
  d -->|"close the invite sheet"| C(["Return to the invite and clear the held answer"])
  d -.->|"close the collection sheet: what was typed, and the code step, are kept"| AUTHH13["AUTH-H13: Back on the collection; I'm in opens it where it was"]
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
  otp -->|"429 from Auth: once a minute per address, or the hourly email cap"| AUTHE21["AUTH-E21: Can't send a code just yet"]:::err
  otp -->|"other Auth error"| AUTHE22["AUTH-E22: 502 Couldn't send the code"]:::err
  otp -->|"sent"| c["Code step: Sent to X"]

  %% src: EmailCodeSignIn.tsx verify
  c -->|"the eighth digit; there is no button"| len{"8 digits?"}
  len -->|"no"| AUTHE5b["AUTH-E5: Enter the 8-digit code from the email"]:::err
  len -->|"yes"| vo[["verifyOtp type email"]]:::sys
  vo -->|"ok: new or existing account"| sess(("Session appears; the page that holds the form re-runs"))
  vo -->|"fail"| AUTHE6b["AUTH-E6: That code is wrong or has expired"]:::err
  c -->|"Send a new code, after 60 s"| fn
  c -->|"Change email; the steps crossfade both ways (M20); name and email stay filled in"| d
  c -->|"close the invite sheet"| C

  AUTHE23["AUTH-E23: Calling Auth's /otp endpoint directly skips take_code_slot; only Auth's own limits apply"]:::undecided
  otp -.->|"known shortcut in send-code"| AUTHE23

  %% src: EmailCodeSignIn.tsx send: friendlyError now treats a FunctionsFetchError as a connection problem (#285)
  AUTHE29["AUTH-E29: No connection on Email me a code: Can't reach wya (fixed in #285)"]:::err
  ok1 -->|"offline"| AUTHE29
  AUTHE28b["AUTH-E28: No connection when the code is checked: Can't reach wya (fixed in #290)"]:::err
  vo -->|"offline"| AUTHE28b
  AUTHE28b -->|"Try again, the digits are kept"| vo
  %% src: send-code takes the slot before asking Auth
  AUTHE30["AUTH-E30: The slot is used even when Auth then refuses, so a refused resend still counts toward the 5 an hour"]:::err
  AUTHE21 -.-> AUTHE30
  AUTHE22 -.-> AUTHE30
  %% src: handle_new_user runs only for a new auth.users row
  vo -.->|"address already had an account"| AUTHH9["AUTH-H9: Signed in to that account; the typed name is ignored"]
  AUTHH9 --> sess

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
  classDef undecided fill:#fff3cd,stroke:#b8860b,color:#000,stroke-dasharray: 4 3
```

## 5. App start, and losing the session while using the app

```mermaid
flowchart TD
  %% src: src/app/_layout.tsx RootLayout, useFonts and SplashScreen
  A(["App or site opens"]) --> f{"Fonts loaded or failed?"}
  f -->|"no, phone"| splash["Splash stays up"]
  splash -->|"fonts ready or fail"| f
  f -->|"no, web, after 3 s"| sys["Carries on with system fonts"]
  f -->|"yes"| AUTHH8["AUTH-H8: Splash hides; the stored session is read"]
  sys --> AUTHH8
  %% src: src/hooks/useAuth.tsx getSession has no catch
  AUTHH8 -->|"getSession resolves"| nav(("Section 1 decides the page"))
  AUTHH8 -.->|"storage read throws"| AUTHE37["AUTH-E37: loading stays true: blank page, no redirect"]:::err
  %% src: useAuth.tsx fetchProfile ignores errors
  nav -.->|"profile read fails"| AUTHE34["AUTH-E34: No profile: You tab says Set your name; nothing else warns"]:::err

  %% src: useAuth.tsx onAuthStateChange; src/lib/supabase.ts autoRefreshToken
  U(["Signed in, using the app"]) --> ref[["Token refresh, about hourly; phones only while open"]]:::sys
  ref -->|"ok"| U
  ref -->|"refused: signed out on another device, account deleted, token revoked"| out[["SIGNED_OUT: session gone, profile cleared"]]:::sys
  ref -->|"offline"| AUTHE32["AUTH-E32: Session kept; screens show Can't reach wya or Your sign-in has expired; no redirect"]:::err
  AUTHE32 -->|"back online"| ref
  web(["Web: signed out in another tab"]) -->|"tabs share the session"| out
  %% src: src/lib/supabase.ts fetchNoticingBlock; src/components/auth/BlockedScreen.tsx
  U -.->|"the wya team blocks the account: any database request, or signing in, is refused"| AUTHE43["AUTH-E43: Your wya account is blocked, over the whole app"]:::err
  AUTHE43 -->|"Sign out"| welcome
  out --> AUTHE31{"AUTH-E31: Which page?"}
  AUTHE31 -->|"event, pay, collect, receipt, dues, activity"| login["Login with returnTo"]
  AUTHE31 -->|"a tab"| welcome["Welcome"]
  AUTHE31 -->|"invite, c, reset-password"| stay(("Stays; the page shows its signed-out version"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 6. A link opened while signed out

Every route, and where it lands (`src/app/_layout.tsx`).

| Link | Signed out goes to | After signing in |
|---|---|---|
| `/event/<id>`, `/event/manage/<id>`, `/event/edit/<id>` | Login | Back to the path (AUTH-H6); `?tab=chat` is lost (AUTH-E25) |
| `/pay/<id>`, `/collect/<id>`, `/receipt/<id>`, `/dues`, `/activity`, `/money` (emails link to it) | Login | Back to the path (AUTH-H6) |
| `/invite/<code>` | Stays: the public preview (see [invite.md](invite.md)) | Its own sign-in buttons pass `returnTo=/invite/<code>` |
| `/c/<code>` | Stays: the public booking page (see [collections.md](collections.md)) | “I already have an account” passes `returnTo=/c/<code>?go=1`; the laptop's “Sign in” leaves `go=1` off |
| `/reset-password` | Stays (section 3) | n/a |
| `/home`, `/chats`, `/create`, `/photos`, `/account`, `/account?payid=1` | Welcome | Home; the target is lost (AUTH-E24) |
| `/` | Welcome | Home |
| Anything else | Stays: Page not found (AUTH-E26) | Page not found, Go home |

```mermaid
flowchart TD
  %% src: src/app/_layout.tsx protected list; login.tsx stays on the route, so returnTo is kept; register.tsx passes it on
  D(["Signed out, opens /event/x, /pay/x, /collect/x, /receipt/x, /dues, /activity or /money"]) -->|"redirect"| L["Login with returnTo"]
  L -->|"Sign in"| AUTHH6(("AUTH-H6: Back on the page"))
  L -->|"Send code, then the code"| AUTHH6
  L -->|"Forgot password?"| F["Forgot: returnTo is dropped"]
  F -->|"reset on the web"| home(("Home, not the page"))
  AUTHH6 -.->|"page refuses: not your event, removed"| refuse(("That page's own message"))
```

## 7. Code-only accounts

An account made by the emailed code (sections 2 and 4) has no password. It is a normal account: `code_only_account.py` shows it can save a PayID, host, ask to be paid, confirm money, export and delete. Since J11 Login asks for the code first, so AUTH-E38 is fixed.

```mermaid
flowchart TD
  G(["Code-only person, signed out"]) --> where{"Where are they?"}
  where -->|"an invite or collection link"| code["Continue with email: code again"]
  where -->|"Login"| code2["Send code (section 2)"]
  code & code2 -->|"verifyOtp"| in(("Signed in"))
  where -->|"Login, Use a password instead, then a password"| AUTHE10b["AUTH-E10: no password to match"]:::err
  AUTHE10b -->|"Forgot password?"| F[["resetPasswordForEmail: Auth sends a link to any existing account"]]:::sys
  F -->|"link opens on the web"| RP["/reset-password: pick a password"]
  RP -->|"Save and sign in"| AUTHH7(("AUTH-H7: Password set; password sign-in works from now on"))
  %% src: src/app/(tabs)/account.tsx savePassword
  S(["Code-only person, signed in"]) -->|"You, Password, Save password (account.md ACC-H13)"| AUTHH7
  S -.->|"types /reset-password"| AUTHE36b["AUTH-E36: Form sets a password for this account"]:::err
  AUTHE36b --> AUTHH7

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Reset link:** only the web page reads the tokens in the address (`detectSessionInUrl` is off). On iPhone, `/reset-password` shows "Open the link from your reset email on this device". The email link itself opens `https://wya.expo.app` in a browser.
- **Code field:** `textContentType="oneTimeCode"` lets iOS offer the code from Mail; the web gets `autoComplete="one-time-code"`.
- **Fonts and splash:** phones keep the splash up until fonts load or fail; the web waits at most 3 seconds, then draws with system fonts.
- **Token refresh:** phones refresh only while the app is in the foreground (`AppState` in `src/lib/supabase.ts`); the web refreshes all the time, and browser tabs share one session, so signing out in one tab signs out the others.
- **Session storage:** iPhone keeps the session in SecureStore, split into chunks over 2 KB; the web uses `localStorage`.
- **Links into the app:** the iPhone app has the `wya://` scheme but no universal links yet (needs an Apple Developer account), so emailed and shared links open the website.
- **Offline words:** Auth calls (sign in, sign up, forgot, reset) show "Can't reach wya" through `friendlyError` (AUTH-E27, fixed in #294); before that they showed the platform's raw text.
- **Environments:** both projects send a code (Magic link template, #167). The local stack has no `send-code` and no mail catcher, so end-to-end tests stub the send and the check (`tests/e2e/account.spec.ts`, `invite.spec.ts`).
- **Last email:** kept in AsyncStorage (`localStorage` on the web), on this device only. A phone keeps it after sign-out, so the next sign-in is one tap; the web forgets it on sign-out, because browsers get shared. Deleting the account forgets it on both.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| AUTH-H1 | Register with a password | Retired by J11 (#325): registering merged into code sign-in | n/a |
| AUTH-H2 | Register, confirmation on, code | Retired by J11: new accounts come from the code (AUTH-H4) | n/a |
| AUTH-H3 | Sign in with password (Use a password instead) | Session; Home or `returnTo` | `login.test.tsx` ("AUTH-H3: …"); `tests/e2e/host.spec.ts` and every e2e `signIn` (web); every database test signs in through the Auth API (`phase8/_harness.py`) |
| AUTH-H4 | Emailed code sign-in (Login or a link), new or known address | Account created if new; session | `login.test.tsx` ("AUTH-H4/H9: …"); `tests/e2e/account.spec.ts` (sign out, back in with a stubbed code, web); `code_only_account.py` ("a code is enough to sign in"); `tests/e2e/invite.spec.ts`; manual `docs/TWO_DEVICE_TEST.md` §2 |
| AUTH-H5 | Forgot, then reset on the web | New password saved; Home | none |
| AUTH-E1 | `returnTo` is `https://…` or `//…` | Ignored; Home | none |
| AUTH-E2 | Register with a field empty | Retired by J11 | n/a |
| AUTH-E3 | Register with a password under 8 | Retired by J11; You's Password sheet has the same rule (account.md ACC-H13) | n/a |
| AUTH-E4 | Register an address already registered | Retired by J11: the code signs in to it instead (AUTH-H9) | n/a |
| AUTH-E5 | Code under 8 digits | No button: nothing is sent until the 8th digit. On a link, the keyboard's Done on a short code says so, with no request | `EmailCodeSignIn.test.tsx` ("AUTH-E5: …"); `login.test.tsx` ("AUTH-H4/H9: …") |
| AUTH-E6 | Wrong or expired code | "That code is wrong or has expired"; sign-in empties the boxes | `login.test.tsx` ("a wrong code says so and empties the boxes") |
| AUTH-E7 | Resend refused by Auth | Friendly message | none |
| AUTH-E8 | Register an existing address with confirmation on | Retired by J11 | n/a |
| AUTH-E9 | Password sign-in with the password empty | Message, no request | `login.test.tsx` ("L5: the address comes from L2; an empty password asks and sends nothing (AUTH-E9)") |
| AUTH-E10 | Wrong password, or password sign-in on a code-only account | Auth's message | `login.test.tsx` ("AUTH-E10: …"); `code_only_account.py` ("there is no password to guess") |
| AUTH-E11 | Forgot with no `@` | Message, no request | none |
| AUTH-E12 | Forgot refused by a limit | Reads the same as sent, so it never shows that an account exists | `forgot.test.tsx` |
| AUTH-E13 | Reset link carries `error_description` | Shown; no form | none |
| AUTH-E14 | Reset link expired or reused | "This link has expired or was already used" | none |
| AUTH-E15 | New password under 8 | Message | none |
| AUTH-E16 | `updateUser` refused | Auth's message | none |
| AUTH-E17 | Code form with name or email missing | Message, no request | none |
| AUTH-E18 | `send-code` with a bad address | 400 `bad_email` | `unit_edgeFunctions.mjs` ("AUTH-E18 …"); `code_limits.sql` (database half) |
| AUTH-E19 | 6th code for one inbox in an hour, or past 500 a day | 429 `rate_limited` | `code_limits.sql` (the limits and their recovery); `unit_edgeFunctions.mjs` ("AUTH-E19 …"); manual `TWO_DEVICE_TEST.md` §8 |
| AUTH-E20 | `take_code_slot` fails another way | 500 | `unit_edgeFunctions.mjs` ("AUTH-E20 …") |
| AUTH-E21 | Second code within a minute, or the hourly email cap (Auth's rules) | "Can't send a code just yet. Wait a minute…, or try in an hour" | `unit_edgeFunctions.mjs` ("AUTH-E21 AUTH-E22 …") |
| AUTH-E22 | Auth can't send | 502 | `unit_edgeFunctions.mjs` ("AUTH-E21 AUTH-E22 …") |
| AUTH-E23 | Auth `/otp` called directly | Hook off: only Auth's limits apply. Hook on: no email goes without a counted code (section 9) | `unit_authEmail.mjs`; `code_limits.sql` |
| AUTH-H6 | Protected link signed out, then sign in | Back on the same path; `/register` passes `returnTo` on | `tests/e2e/guest.spec.ts` (invite → sign in → back to the invite, web); `register.test.tsx` ("AUTH-H6: keeps returnTo"); `rootRedirect.test.tsx` ("… goes to sign-in with returnTo"); `tests/e2e/signed-out.spec.ts` ("the pages emails link to open after signing in") |
| AUTH-H12 | Sign-in opened from a link or an invite | Back arrow; opened directly, none | `login.test.tsx` ("coming from an invite…", "L1: …") |
| AUTH-H7 | Code-only person sets a password: Forgot and the web reset page, or You → Password | Password set; password sign-in works | `account.test.tsx` ("ACC-H13: …") covers the You route |
| AUTH-H8 | App start | Splash held until fonts (phones) or 3 s (web); session read; section 1 runs | none |
| AUTH-H9 | Emailed code for an address that already has an account | Signed in to it; typed name ignored | `login.test.tsx` ("AUTH-H4/H9: …", the client half); `tests/e2e/account.spec.ts` (stubbed) |
| AUTH-E24 | Tab link (`/chats`, `/account?payid=1`) opened signed out | Welcome; target forgotten after sign-in | `rootRedirect.test.tsx` ("signed out, … goes to Welcome") and `tests/e2e/signed-out.spec.ts` ("a tab link still sends you to Welcome…") cover the redirect |
| AUTH-E25 | Protected link with a `?query` opened signed out | `returnTo` has the path only; query lost | none |
| AUTH-E26 | Unknown link | Page not found, signed in or out; Go home leads to Home or Welcome | `rootRedirect.test.tsx`, `notFound.test.tsx`; `tests/e2e/signed-out.spec.ts` ("an unknown address says Page not found…") |
| AUTH-E27 | No connection on Sign in, Send reset link or Save new password | "Can't reach wya" (fixed in #294) | `login.test.tsx`, `forgot.test.tsx`, `resetPassword.test.tsx` ("AUTH-E27: … offline shows the friendly connection message") |
| AUTH-E28 | No connection when the 8th digit is checked | "Can't reach wya"; "wrong code" only when the server refuses it (fixed in #290). The digits stay, with Try again | `login.test.tsx` ("AUTH-E28: with no connection the digits stay and Try again sends them again"); `EmailCodeSignIn.test.tsx` ("AUTH-E28: offline says the connection failed, keeps the digits and offers Try again") |
| AUTH-E29 | No connection on Send code (on a link: Email me a code) | "Can't reach wya" (fixed in #285) | `EmailCodeSignIn.test.tsx` ("AUTH-E29: offline, Email me a code says the connection failed"); `unit_errors.mjs` ("AUTH-E29 helper …") |
| AUTH-E30 | Resend refused by Auth (once a minute) or Auth fails after the slot is taken | Still counts toward 5 an hour | none |
| AUTH-E31 | Token refresh refused (signed out elsewhere, deleted, revoked), or signed out in another web tab | Protected page: Login with `returnTo`. Tab: Welcome. Invite, `c`, reset: stays | `code_only_account.py` ("the old session can't be refreshed") covers the refusal only |
| AUTH-E32 | Offline when the token needs refreshing | Session kept; screens show offline or expired messages; no redirect | none |
| AUTH-E33 | Sign up or code with the address of a deleted account | New, empty account | `code_only_account.py` ("the same address starts a new account", "...that can't see the old one's data") |
| AUTH-E34 | Profile read fails after sign-in | No profile; "Set your name"; no warning | none |
| AUTH-E35 | Reset link opened on the web while signed in as someone else | Link's account replaces the session | none |
| AUTH-E36 | `/reset-password` opened while signed in, no link | Password form for the current account; no old password asked | none |
| AUTH-E37 | Stored session read throws | `loading` stays true; blank, no redirect | none |
| AUTH-E43 | The wya team blocked the account (#564): a signed-in request, a password, or a code | "Your wya account is blocked" with Sign out; nothing behind it can be used. Auth refuses a blocked address before it checks the password or code | `BlockedScreen.test.tsx`, `blockedFetch.test.tsx` ("AUTH-E43: …"); `rls_check.py` ("Blocking an account from all of wya") |
| AUTH-H13 | Close the collection link's sheet, then open it again | What was typed and the code step are still there | `EmailCodeSignIn.test.tsx` ("closing the sheet and opening it again keeps the code step") |
| AUTH-E38 | Code-only person on Login | Fixed by J11: Login asks for the code first | `login.test.tsx` ("AUTH-H4/H9: …") |
| AUTH-H10 | Login after a code or password sign-in on this device | Email filled in on the email step. Phones keep it after sign-out; the web forgets it on sign-out (shared browsers); Delete account forgets it everywhere | `login.test.tsx`, `useAuth.test.tsx`, `DeleteAccount.test.tsx` ("AUTH-H10: …", "ACC-H4: …"); `tests/e2e/account.spec.ts` (web: empty after sign-out) |
| AUTH-E39 | Send code, or Use a password instead, with no `@` | "Enter your email", no request | `login.test.tsx` ("AUTH-E39: …", "Use a password instead with no email says so and stays") |
| AUTH-E40 | Signed in with a blank name (a new account from Login, or an older one) | A required step asks for it over the page until saved (phone: the sign-in look; laptop: a dialog) | `AskName.test.tsx` ("AUTH-E40: …", "stays away when …"); `tests/e2e/ask-name.spec.ts` |
| AUTH-H11 | Save name | Trimmed name saved; the sheet never returns | `AskName.test.tsx` ("AUTH-H11: …"); `tests/e2e/ask-name.spec.ts` |
| AUTH-E41 | Save name with a blank field | Nothing sent | `AskName.test.tsx` ("AUTH-E41: …") |
| AUTH-E42 | Saving the name fails (offline) | Message in the sheet; typed name kept | `AskName.test.tsx` ("AUTH-E42: …") |
| AUTH-H14 | First screen on a phone | wya. with four answers in turn (3.5 s each); the first one holds with Reduce Motion; screen readers hear "wya" and not the answers; Continue with email opens the email step | `login.test.tsx` ("L1: …", "the answer changes every 3.5 seconds, in order, and comes round again", "with Reduce Motion the first answer stays"); `tests/e2e/signed-out.spec.ts` ("the first screen leads to the email box, and Back returns (#433)") |
| AUTH-H15 | Sign-in on a laptop | No first screen: the answers on the left, the email card on the right | `login.test.tsx` ("L6: …") |

## 9. Every Auth email, with the Send Email hook on (#541)

The hook is off until the owner switches it on in a project ([`supabase/CLAUDE.md`](../../supabase/CLAUDE.md)). Off, Auth sends its own emails as above. Sources: `supabase/functions/auth-email/handler.ts`, `supabase/migrations/20270101000200_auth_email_limits.sql`.

```mermaid
flowchart TD
  %% src: supabase/functions/auth-email/handler.ts
  auth(["Auth has an email to send"]) --> sig{"Signed, and under 5 minutes old?"}
  sig -->|"no"| no["401, nothing sent"]:::err
  sig -->|"yes"| type{"Which email?"}
  type -->|"invite or unknown"| refused["Refused"]:::err
  type -->|"sign-in code"| slot{"Did send-code count one in the last minute?"}
  type -->|"notice of a change"| seen{"Under 5 notices a day for this inbox?"}
  seen -->|"yes, or can't be checked"| real
  seen -->|"no"| skip["Skipped; the change stands"]
  type -->|"reset, password code, address change"| count{"Under 5 of that kind an hour per inbox, 10 changes a day per account, and 500 a day?"}
  slot -->|"no"| ask["429 Ask for a new code from the wya sign-in screen"]:::err
  slot -->|"yes, used up"| real{"Can the address get mail?"}
  real -->|"no, a reserved test domain"| quiet["Nothing sent; answers as if it was"]
  real -->|"yes"| gmail[["Gmail; answer within 3 seconds"]]:::sys
  count -->|"no"| over["429 Too many codes asked for"]:::err
  count -->|"yes"| real
  classDef err fill:#fde8e8,stroke:#c0392b,color:#000
  classDef sys fill:#eef,stroke:#669,color:#000
```

On the reset page a 429 reads the same as "sent", so it never shows whether an address has an account. If the migration isn't applied, the hook sends without the limits rather than block sign-in.
