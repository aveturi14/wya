# Budget and limits for the free beta

Service pages checked 31 December 2026, prices in US dollars. We can't see the accounts, so this **assumes the free plan everywhere** (Apple has none).

**Short version:** US$99 a year (Apple) is the only fixed cost. 3 to 5 friend groups fit. In a busy hour, sign-in emails run out first (30 an hour, if the dashboard is on its default). Over time, photo storage does (about 45 events).

## Plans

| Service | Free plan | Next step | Source |
|---|---|---|---|
| Supabase (database, sign-in, files) | 2 active projects (staging and production), 500 MB database, 1 GB files, 5 GB egress plus 5 GB cached a month, 50,000 monthly users, 500,000 function calls, 200 live connections. No backups | Pro from $25 a month, extra project from $10: 8 GB disk, 100 GB files, 250 GB egress, 7 days of daily backups, no pausing | [pricing](https://supabase.com/pricing) |
| Expo (web hosting, iPhone builds) | 100,000 requests a month, 1 GB hosting, 15 iPhone builds a month | Starter $19 a month plus usage | [pricing](https://expo.dev/pricing), [monthly reset](https://docs.expo.dev/billing/faq/) |
| Vercel (marketing site) | 100 GB transfer, 50,000 analytics events a month. [Personal or non-commercial use only](https://vercel.com/legal/terms) | Pro, $20 per user a month | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| Sentry (crash reports) | 5,000 errors a month, 1 user, 30 days kept, 1 uptime monitor | Team $29 a month ($26 yearly) | [pricing](https://sentry.io/pricing/) |
| GitHub Actions | Free: public repo, standard runners | - | [billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |
| Apple Developer Program | None: $99 a year. TestFlight: 10,000 outside testers, builds last 90 days | - | [price](https://developer.apple.com/programs/whats-included/), [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview) |
| Gmail (sends the codes) | About 500 emails a day | Another sender (not priced here) | [limits](https://support.google.com/mail/answer/22839) |
| Supabase email cap | [30 an hour](https://supabase.com/docs/guides/auth/auth-smtp) by default with our own sender (Gmail) | Raise it in the dashboard | [rate limits](https://supabase.com/docs/guides/auth/rate-limits) |

## What wya enforces

| Limit | Where (`supabase/migrations/` unless a link) |
|---|---|
| Sign-in codes: 5 an hour per inbox, 500 a day in all | `20261209000100_code_limits.sql` |
| With the [Send Email hook](../supabase/CLAUDE.md) on (**off until switched on**): password reset, password-setting and email-change emails are limited too: each kind 5 an hour per inbox, all inside the 500 a day. Also 10 password and address change requests a day per account. Notices about a changed password or address: 5 a day per inbox, not counted in the 500 | `20270101000200_auth_email_limits.sql` |
| Reminder emails (**sending is off**): 3 per person an hour, 5 tries, nothing over 3 days old | `20261231000000_email_links.sql`, `20261209000400_email_queue.sql` |
| Pictures: 5 MB each. The app shrinks them first | `20261208000200_image_bucket_limits.sql`, `20261012000000_album.sql`, `20261017001000_receipts.sql`, [`upload.ts`](../src/lib/upload.ts) |
| Album: 30 photos per person, 300 per event, adding closes 30 days after | `20261012000000_album.sql` |
| Files stored per person: 20 profile pictures; 300 each of covers, venue photos, chat pictures and receipts | `20261231000300_fair_use_limits.sql` |
| Chat: 30 messages a minute per person in each event, 4,000 characters each | `20261231000300_fair_use_limits.sql` |
| Invites to people already on wya: 50 a day; personal links: 50 a day | `20261222000000_invite_limit_counts_invites.sql`, `20261207000300_declined_and_phone.sql` |
| "Can't go" without an account: 10 per link per 10 minutes, name 60 and note 280 characters | `20261230000200_host_decides_who_joins.sql` |
| Guests per event and uses per invite link: only if the host sets one | `20261017000100_invite_hardening.sql` |
| Collections: $1 to $200 each, up to 200 people, 10 started an hour, 30 join requests an hour | `20261223000000_host_only_collect.sql`, `20261022000000_collection_links.sql`, `20261209000000_collections_back_to_approval.sql` |
| Per event: 10 polls, 20 splits and 20 receipts an hour; 1 reminder to all per 12 hours | `20261017000200_polls.sql`, `20261017001000_receipts.sql`, `20261017000600_nudges.sql` |

**No limit:** events per person, guests or link uses unless the host sets them, and total stored files for the whole project (the per-person limits don't protect the 1 GB). Old photos are never removed automatically. Receipts are read on the iPhone, so reading them costs nothing.

## What fits

All the "assume" figures are guesses, not measurements. An event is a host and 12 guests.

| What | Sum | Fits |
|---|---|---|
| Sign-in emails | Assume all 12 guests are new: 30 ÷ 12 | 2 events signing in the same hour; 41 a day (500 ÷ 12) |
| File storage | Assume 20 album photos at 1 MB each (with thumbnail) plus 1 MB of other pictures: 1,000 ÷ 21 | **About 45 events in total** |
| Egress | Assume each of 13 people loads 20 thumbnails (0.1 MB) and 5 full photos (0.9 MB): 13 × 6.5 = 85 MB; 5,000 ÷ 85 | About 55 events a month |
| Web hosting | Assume 50 visits of 30 requests: 100,000 ÷ 1,500 | About 65 events a month |
| Database | Assume 0.2 MB per event: (500 - 60 empty) ÷ 0.2 | About 2,000 events |

Three full albums (300 photos each) would fill the storage alone. Staging shares Supabase's organisation quotas and, if it uses the same Gmail, the daily emails.

## When a limit is hit

| Limit | What people see | What to do |
|---|---|---|
| 5 of one kind of code or sign-in email per inbox, or 500 a day | "Too many codes asked for. Try again in an hour." (the daily one can take until the next day) | Wait |
| Supabase's hourly email cap | "Can't send a code just yet. Wait a minute and try again, or try in an hour if that doesn't work." | Raise the cap |
| Gmail's daily limit | Probably "Couldn't send the code. Try again in a moment." (not tried) | Wait 1 to 24 hours |
| Other wya limits | "You're doing that a lot. Try again a bit later.", or a message naming the limit | Wait |
| Supabase quota | A warning and grace period, then [requests refused or the database read-only](https://supabase.com/docs/guides/platform/billing-faq) | Delete files or go Pro |
| Database disk nearly full | [Saving stops working](https://supabase.com/docs/guides/platform/database-size) | Delete data or go Pro |
| Quiet for 7 days | [The project may pause](https://supabase.com/docs/guides/platform/free-project-pausing) and the app stops working | Resume it in the dashboard, or go Pro |
| Expo builds used up | No new builds [until next month](https://docs.expo.dev/billing/faq/) | Wait, build locally or go Starter |
| Expo hosting | Expo's pages don't say | Go Starter |
| Vercel | The site [can pause](https://vercel.com/docs/limits/fair-use-guidelines), usually for 30 days, and needs restoring | Restore it or go Pro |
| Sentry | [Extra errors are dropped](https://docs.sentry.io/pricing/quotas/) | Wait or go Team |

## Founders to confirm

- Which plan each service is on, and whether both Supabase projects share one organisation.
- The hourly email cap on each Supabase project (Authentication → Rate limits), and whether both send through the same Gmail.
- That Vercel's non-commercial rule covers the wya site.
- Who takes backups while Supabase is free: there are none.
