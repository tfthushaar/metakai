# Metakai

Private, offline-first fitness app: Expo 57, React Native, TypeScript, SQLite. App code is in `app/`, the optional leaderboard Worker in `cloud/`.

- To add or extend a feature, use the `feature` skill (`/feature <idea>`, or `/feature` to pick from the backlog).
- Architecture, builds and releases: `docs/DEVELOPMENT.md`. Read the section you need.
- `docs/PLAN.md` is the original product plan. Its feature ideas are useful, but its stack (Supabase, Drizzle, required accounts) was never built. Trust the code.

## Check your work

`bash scripts/check.sh` typechecks, runs every test and lints the files you changed, all at once (about 20 s). Types and tests must pass, as in CI. Lint is advisory: older files have known errors, so fix only what you introduced.

If you touch `cloud/`, also run `npm run typecheck` and `npm test` there.

## Rules

- **Private and free to run.** No accounts, analytics, ads or paid services. Data stays on the device. A new network call or data use needs the user's OK and an update to `docs/privacy.html`.
- **Three targets from one tree.** Standard Android/iOS, the free-software Android build (`*.foss.ts(x)` twins) and the web (`*.web.ts(x)` twins). If you change what a file exports, change its twins too.
- **Ask before adding a dependency.** It must be free software all the way down (no Play services, Firebase or ML Kit) or it breaks the F-Droid build.
- **`MIGRATIONS` is append-only.** Never edit or reorder an entry; phones have already run them.
- **`docs/app/` is build output** from `scripts/build-web.sh`. Never edit it by hand.
- Commit, push, tag, build a release or deploy only when the user asks. Pushing `main` publishes the website; a `v*` tag builds a release.
