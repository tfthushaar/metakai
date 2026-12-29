---
name: feature
description: Plan, build and verify a feature in the Metakai app, from choosing an idea to passing checks. Use when the user asks to add, build, implement or extend app functionality, asks what to build next, or types /feature. Not for bug fixes, releases or build problems.
argument-hint: "[feature idea, or empty to choose from the backlog]"
---

# Build a Metakai feature

Request: $ARGUMENTS

## 1. Choose

With no request, read [backlog.md](backlog.md), recommend one item and offer two others, then let the user pick.

With a request, search the code first; it may already exist in part. If the user's choice would change what you build, ask about it now, all in one go. Otherwise go ahead.

Run `git status`. Uncommitted work that isn't yours stays untouched; tell the user if your feature needs the same files.

## 2. Scope

State in a few lines: what the user will be able to do, which files change, and what you are leaving out. Build the smallest version that does the whole job.

Extend an existing module when the feature belongs to one. Add a new `ModuleId` only for something a user would want to switch off on its own.

## 3. Build

Work in this order, skipping what the feature doesn't need. `src/modules/habits` is a good small example.

1. **Logic** in `src/lib/<name>.ts`: pure functions, no React or database, with tests in `src/lib/__tests__`.
2. **Schema**: append one entry to `MIGRATIONS` in `src/core/db/migrations.ts`. New tables carry `id`, `user_id`, `created_at`, `updated_at`, `deleted_at` and `synced_at`. Add the table to `TableName` and `SYNCED_TABLES` in `src/core/db/database.ts`; without that it is missing from backups and survives "Erase all data".
3. **Repository** in `src/modules/<name>/repo.ts`: SQL lives here. Use `newId()` and `nowIso()`, soft-delete with `deleted_at`, filter `deleted_at IS NULL`, and call `notify(<table>)` after every write so screens refresh.
4. **Registry**, for a new module: `src/core/features/registry.ts` (`ModuleId`, `MODULES`, and the `PRESETS` that suit it). Set `phoneOnly` if the web can't do it.
5. **Screens** in `src/app/`, built from `src/ui` components and `useTheme()` colours. Read data with `useQuery([tables], fn)`. Compare with a similar screen before inventing a layout.
6. **Entry points**: a card or shortcut goes in `LAYOUTS` in `src/core/store/layouts.ts` with its `module`, and in the screen that renders those ids. Everything must disappear when the feature is off.
7. **Connected features**, only where they fit: reminders (`src/lib/reminders.ts`), achievements (`src/lib/achievements.ts`), widgets (`src/widgets`).

Store metric values and convert for display with `src/lib/units.ts`. Use `src/lib/dates.ts` for day keys. Health figures are estimates: keep the existing safety limits and never present one as a diagnosis.

For Expo APIs, read the v57 docs before writing code.

## 4. Verify

1. Test new logic. Test non-trivial SQL against the real database in `src/testing/sqliteDb.ts`, as `src/modules/recovery/__tests__/repo.test.ts` does.
2. Run `bash scripts/check.sh` from the repo root and fix what you broke.
3. For a visible change, run the web app (`cd app && npx expo start --web`; add `--clear` if edits don't show up) and use the feature: empty state, with data, and switched off. If you can't open a browser, or the feature is phone-only, say it wasn't tried on screen.

## 5. Finish

- Add a line to the README feature list if users would look for it there.
- Remove the finished item from `backlog.md`.
- Report what works, what you verified and how, and what you left out. Don't commit unless asked.
