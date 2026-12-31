# Environments, releases and rollback

| | Staging | Production |
|---|---|---|
| Supabase project | `wya-dev` | `wya-production` |
| Web | `https://wya--staging.expo.app` (the `staging` alias) | `https://wya.expo.app` |
| iOS app | "wya Staging" (`.staging` bundle ID) | "wya" |
| EAS environment | `preview` | `production` |
| Deploys when | a PR merges to `main` | someone pushes a tag like `v1.0.0` |
| New migrations | applied by hand after the merge, until `STAGING_DB_URL` is set (#167) | applied by the tag's deploy |

CI (`.github/workflows/deploy.yml`) does the deploys, so nothing ships from a laptop. The Supabase URL, publishable key and web URL for each environment live in EAS (Expo → project → Environment variables), not in `.env`. `EXPO_TOKEN` is set as a GitHub secret. A repo admin can also add `STAGING_DB_URL` and `PRODUCTION_DB_URL` so deploys apply new migrations first. A step with no secret is skipped with a warning. For `STAGING_DB_URL`, run `npm run db:migrate` by hand once first: staging has no migration record yet, and the script asks before recording the baseline.

## Release

What each service allows and costs, and wya's own limits: [BUDGET.md](BUDGET.md).

Ask the owner first: a tag changes the live site and applies every new migration to production. What must be true before the first one is in [#105](https://github.com/aveturi14/wya/issues/105).

`git tag v1.0.0 && git push origin v1.0.0`. The iOS build to TestFlight is manual (Actions → Deploy → Run workflow → tick iOS) until the Apple Developer account and an App Store Connect API key exist; then add a `submit` profile with the app's `ascAppId` to `eas.json`.

## Crash reports and uptime (Sentry)

Until this is done, the app sends nothing.

1. Create a Sentry account and one React Native project.
2. In Sentry, Project settings → Security & Privacy → turn on **Prevent Storing of IP Addresses**.
3. In EAS, add `EXPO_PUBLIC_SENTRY_DSN` (the project's DSN, visibility plain text) to the `preview` and `production` environments. The web picks it up at the next deploy, iOS at the next build.
4. Optional, for readable iOS stack traces: add `SENTRY_AUTH_TOKEN` (secret), `SENTRY_ORG` and `SENTRY_PROJECT` to the same environments. With all three the build uploads source maps; without them it skips that. Web stack traces stay minified: nothing uploads the web's source maps yet.
5. In Sentry, add an uptime monitor for `https://wya.expo.app` and an alert to the team.
6. Force one error: open the staging site, then run `setTimeout(() => { throw new Error('wya test error') })` in the browser console. It should appear in Sentry, environment `staging`. On a phone, check once that an error in a test build arrives too. Native iPhone crashes aren't sent to Sentry, because they can carry text from the app's memory: look in App Store Connect → TestFlight → Crashes, or Xcode → Organizer.

## Roll back

- **Web:** every deploy is kept. Point the live address back at an earlier one with `npx eas-cli deploy:alias --prod --id=<deployment id>` (ids are on the project's Hosting page at expo.dev). This follows the Expo docs and hasn't been tried here yet.
- **iOS:** a released App Store version can't be pulled back. Stop the bad build reaching testers in App Store Connect, and ship a fixed build.
- **Database:** never edit an applied migration. To reverse a change, add a new migration that undoes it. Check whether your Supabase plan includes backups before relying on a restore.
