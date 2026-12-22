# Testing Phase 1

No test uses a real Supabase project, Google, Gemini or your quota. AI replies are
made up in the tests.

## Everything at once

```bash
npm run check
```

Takes about 10 seconds: lint, types, the production build and 12 test groups. New
in Phase 1:

| Command                 | Checks                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:database` | The real migrations on a real Postgres: accounts can't read, change, delete or attach to each other's rows; limits; history off |
| `npm run test:accounts` | The app's own data code: loading and saving, import, Creator DNA, starting values, private addresses in analytics               |
| `npm run db:check`      | `src/types/database.ts` matches the migrations                                                                                  |

## In a real browser

Playwright isn't a project dependency because it is large. Install it once without
saving it, or point `PLAYWRIGHT_MODULE` at a copy you have:

```bash
npm install --no-save playwright
PLAYWRIGHT_CHANNEL=chrome npm run test:ui:accounts
```

`PLAYWRIGHT_CHANNEL=chrome` uses the Chrome you already have. The test starts the
site itself and takes about 30 seconds. To run one part, add a word from its name:
`npm run test:ui:accounts -- phone`.

| Part                                        | Width        | Walks through                                                                                                                                  |
| ------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| computer and phone: guest to second account | 1440 and 375 | Guest hooks, sign-up, email confirmation, onboarding, import, project, hooks, final hook, settings, sign out, a second account sees none of it |
| the right project                           | 1024         | Hooks land in the project they were made for, even when switching while they are written; copy, archive, delete                                |
| signing in                                  | 768          | Wrong password, reset, Google, return address, two tabs, expired session, Supabase down                                                        |

The older test for everything a guest can do still applies: start
`npm run dev -- --port 5174`, then `npm run test:ui`.

GitHub runs both on every push.

## Trying it by hand without Supabase

```bash
npm run supabase:local
```

It prints two settings for `.env.local` and a ready account. It behaves like the
parts of Supabase the app uses, with the real access rules, and forgets everything
when it stops. It sends no email, so sign-up works straight away. Never use it for
a public site.

## When you change an access rule

Try to break it and see the test fail. Two things to know:

- Postgres also applies the _read_ rule to an update or delete that has a filter or
  `returning`. A loose write rule can hide behind it, so the test has statements
  without either.
- The error code matters. "Not allowed" (42501) and "already exists" (23505) both
  stop a write, but only the first means the rule did it.

While finishing Phase 1, each rule, limit and owner check was loosened in turn in a
copy of the migrations, 54 versions in all. The first run showed that 17 weren't
noticed. The test was extended and now catches every one.

## Results for Phase 1 (22 December 2026)

| Check                                                                             | Result                                                                                               |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm run check`                                                                   | passes                                                                                               |
| `npm run test:ui:accounts`                                                        | all four parts pass                                                                                  |
| `npm run test:ui`, with accounts off and on                                       | passes at 375 and 1440 px                                                                            |
| Accessibility scan (axe, WCAG 2.2 AA) of 20 screens at 375, 768, 1024 and 1440 px | no contrast problem, no sideways scrolling; one false alarm about the initials in the account button |
| Keyboard: dialogs, menus, phone menu                                              | focus goes in, stays in and returns                                                                  |

## Not tested

- A real Supabase project: migrations through its own tools, email delivery, limits
- A real Google sign-in
- Vercel's routing for the new addresses, until a preview is deployed
- Real AI replies with Creator DNA
- Safari, Firefox and a physical phone

[SUPABASE_SETUP.md](SUPABASE_SETUP.md) ends with a checklist for the first three.
