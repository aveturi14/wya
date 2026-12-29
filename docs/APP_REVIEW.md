# App Review notes

The text for **App Store Connect → App Review Information** (#150), and how to set the accounts up.

## Notes to paste

> **Signing in.** The login is in the Sign-In Information fields above. On the first screen tap **Continue with email**, type the email, then tap **Use a password instead** and enter the password. No email or code is needed.
>
> **What to try.**
> - **Sample: rooftop dinner** (you're a guest): change your answer, read and post in the chat, tick what you had on the bill, and join the collection.
> - **Sample: park picnic** (you're the host): share the invite link, and confirm the payment Sam reported on the collection.
> - Make your own event from the + button.
>
> **Money.** wya never holds or moves money. People pay each other by PayID (an Australian bank transfer) in their own bank app, outside wya. wya shows who to pay, lets the payer say they've paid, and lets only the person being paid confirm it. The PayIDs here are made up: don't send anything.
>
> **Deleting an account.** **You → Delete account**, at the bottom of the page. The review login hosts an upcoming sample event, and wya asks a host to finish or delete those first. To see deletion work straight away, sign in with the second login given below, which has nothing attached.
>
> These are demo accounts. They only see each other, and no real person's events.

Add the second login (the spare account, same password) at the end of the notes, **in App Store Connect only**. Never write the password in this repo.

## Before each submission

Run the script against production, so the accounts exist and the sample dates are in the future. It needs the migration `20261229000900_demo_accounts.sql` there first.

```bash
WYA_SUPABASE_URL=... WYA_SUPABASE_ANON_KEY=... WYA_SUPABASE_SERVICE_KEY=... \
WYA_DEMO_PASSWORD=... node scripts/demo-accounts.mjs --production
```

Type the values in your shell or load them from a password manager; don't put them in a file. The script prints the two email addresses. It's safe to re-run, and makes a deleted account again. It doesn't undo what an earlier reviewer did.

Don't use **Change email** or **Send a new code** on these accounts: the addresses receive no mail.
