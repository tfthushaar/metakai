# Contributing to Metakai

Bug reports, ideas and pull requests are welcome.

## Set up

You need Node.js 22 or newer. The quickest way to see your changes is the web version:

```bash
git clone https://github.com/tfthushaar/metakai.git
cd metakai/app
npm install
npx expo start --web
```

No accounts or keys are needed. For Android, iOS, Google sign-in and how the code is organised, see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Before you open a pull request

1. Work on a branch, and keep each pull request to one change. For a large feature, open an issue first.
2. Run `bash scripts/check.sh` from the top folder. Types and tests must pass; lint is advisory. If you changed `cloud/`, also run `npm run typecheck` and `npm test` there.
3. Add a test for new calculations or database queries.
4. Say what you tried on screen, and on which platform. Screenshots help.

## Rules that protect people's data

- **Private and free.** No required accounts, analytics, ads or paid services. Discuss any new network request first, and describe it in `docs/privacy.html`.
- **Never edit or reorder an entry in `MIGRATIONS`** (`app/src/core/db/migrations.ts`). People's phones have already run them. Add a new one at the end.
- **New settings need a safe default for existing users.** Raise `version` in `app/src/core/store/settings.ts` and handle the older version in `migrate`.
- **Three builds share this code:** standard, free-software (`*.foss.ts(x)`) and web (`*.web.ts(x)`). If you change what a file exports, change its twins too.
- **Ask before adding a dependency.** It must be free software all the way down, or the F-Droid build breaks.
- **Don't edit `docs/app/`.** It is built by `scripts/build-web.sh`.
- **Never commit** backup files, API keys, OAuth client secrets or signing keys.

## Making your own version

You're free to. [Making your own version](docs/DEVELOPMENT.md#making-your-own-version) lists what to change.

By contributing, you agree that your work is released under the [MIT License](LICENSE).
