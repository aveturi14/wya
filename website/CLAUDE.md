# website/: notes for Claude

The marketing site (Next.js static export). `README.md` in this folder has the stack, commands and structure; read it first.

- **Separate from the app.** Its own `package.json` and lockfile, no imports from the app, no Supabase client, no keys. Run `npm` commands from `website/`.
- **Copy is out of date.** It still pitches deposits and no-show fines, which the free beta doesn't have. Don't rewrite it until #142 decides what it should say.
- **Its look is a copy** of an older app design (`src/app/globals.css`, `src/lib/fx.ts`). Changing `constants/theme.ts` in the app doesn't change the site.
- **Every animation** sits behind `prefers-reduced-motion: no-preference`; keep it that way.
- **CI** runs `typecheck` and `build` here only when `website/` changes. Vercel deploys it from git.
