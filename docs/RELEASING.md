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

Ask the owner first: a tag changes the live site and applies every new migration to production. What must be true before the first one is in [#105](https://github.com/aveturi14/wya/issues/105).

`git tag v1.0.0 && git push origin v1.0.0`. The iOS build to TestFlight is manual (Actions → Deploy → Run workflow → tick iOS) until the Apple Developer account and an App Store Connect API key exist; then add a `submit` profile with the app's `ascAppId` to `eas.json`.

## Roll back

- **Web:** every deploy is kept. Point the live address back at an earlier one with `npx eas-cli deploy:alias --prod --id=<deployment id>` (ids are on the project's Hosting page at expo.dev). This follows the Expo docs and hasn't been tried here yet.
- **iOS:** a released App Store version can't be pulled back. Stop the bad build reaching testers in App Store Connect, and ship a fixed build.
- **Database:** never edit an applied migration. To reverse a change, add a new migration that undoes it. Check whether your Supabase plan includes backups before relying on a restore.
