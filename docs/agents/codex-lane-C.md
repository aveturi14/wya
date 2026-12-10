# Codex prompt: lane C, UI kit component tests (#258)

Paste this into Codex, on the branch `docs/overnight-lanes` of aveturi14/wya.

---

Read `docs/agents/README.md` (the shared brief) and follow it exactly. You are lane C.

Task: issue #258. Write Jest component tests for every piece of `components/ui/` that has none (Button and Money already do): TextField, Sheet, Segmented, Switch, Chip, ListSection, EmptyState, PressableScale, Card, Avatar, Sticker, IconButton, ListRow, Poster, ImageLightbox, ScrollBox, Logo. For each: renders without throwing in light and dark (wrap in the app's `ThemeProvider` from `hooks/useTheme`), its states (disabled, loading, error text, selected), and that its callbacks fire. Copy the pattern of `tests/components/Button.test.tsx`.

Only create files under `tests/components/ui/`. Touch nothing else (no app code, no `package.json`, no `jest.config.js`, no `setup.ts`, no docs).

Run `npm ci`, then `npm run test:components`, `npm run typecheck` and `npm run lint`. All must pass (old lint warnings are fine). If a component can't be tested without changing app code, skip it and say why in the PR.

Then: branch `test/ui-kit-258` from `docs/overnight-lanes`, commit, push, open a ready (not draft) PR against `main` with the template in `.github/pull_request_template.md`, `Closes #258`, the line "Merge #255 and the overnight docs PR first.", the real test output under Evidence, and a Coverage rows table if any flow IDs apply. Never merge.
