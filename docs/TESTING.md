# Testing

No test uses a real Supabase project, Google, Gemini, payment provider or your
quota. How Phase 1 was tested is recorded in [PHASE_1_TESTING.md](PHASE_1_TESTING.md).

## Everything without a browser

```bash
npm run check
```

Lint, types, the production build and every test group, side by side. It takes well
under a minute.

| Command                         | Checks                                                                                                          |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm run test:database`         | The real migrations on a real Postgres: ownership, limits, history, versions, upgrade from older data           |
| `npm run test:accounts`         | The app's data code against the stand-in for Supabase: saving, import, export, late and failing requests        |
| `npm run test:studio`           | Prompts, checks and allowances of ideas, scripts and scenes                                                     |
| `npm run test:scripts`          | Script timing, scenes, exports, and the editing session that must not lose text                                 |
| `npm run test:production`       | Shots, takes and notes: scenes that move, two devices, merging, shooting notes                                  |
| `npm run test:calendar`         | Days, time zones, clock changes, Create my week, calendar files                                                 |
| `npm run test:posts`            | Post texts: prompts, checks, platform limits, saving and merging                                                |
| `npm run test:research`         | Reading pages safely, citations, facts, research notes, My Voice in the account                                 |
| `npm run test:results`          | Numbers by day, spreadsheet files of every kind, what may be claimed from how many videos                       |
| `npm run test:results:ai`       | Next steps and reasons for ideas: no figure that isn't in the records                                           |
| `npm run test:results:accounts` | Results in the account only after a yes, moving them back, import                                               |
| `npm run test:client`           | What a guest's browser keeps: ideas, hook sets, results, plan, backup                                           |
| `npm run test:local`            | `npm run dev:local`: only this computer, nothing left running                                                   |
| `npm run test:pages`            | Every address of the built site, and that nothing local was built into it                                       |
| `npm run db:check`              | `src/types/database.ts` matches the migrations                                                                  |
| `npm run test:billing`          | Who has Pro, sign-ins, payment messages in every order, refunds, allowances across accounts                     |
| `npm run test:setup`            | `npm run setup:check`: names what is missing, prints no value                                                   |
| `npm run test:teams`            | Every action as every role in two teams and a private account; invitations, client links, leaving, handing over |
| `npm run test:deals`            | Amounts and currencies, totals, late days, media kit, and who sees money in a team                              |

## In a real browser

Playwright isn't a project dependency because it is large. Install it once without
saving it, or point `PLAYWRIGHT_MODULE` at a copy you have:

```bash
npm install --no-save playwright
export PLAYWRIGHT_CHANNEL=chrome      # the Chrome you already have
npm run test:ui:accounts              # sign-up, projects, two people on one computer
npm run test:ui:journey               # one video, from sign-up to its results
npm run test:ui:studio                # an idea to a finished script
npm run test:ui:film                  # a script to the last take
npm run test:ui:posts                 # a script to a published post
npm run test:ui:plan                  # plan a week, move it, take it along
npm run test:ui:planned               # a planned day on Today and Home
npm run test:ui:results               # a results file, what works, the next idea
npm run test:ui:ask                   # research, checked facts, Ask about a project, My Voice
npm run test:ui:billing               # get Pro, keep it and leave it
npm run test:ui:teams                 # invite, share, review, client link, leave
npm run test:ui:deals                 # a brand's brief to a recorded payment
npm run dev -- --port 5174            # in another window, then:
npm run test:ui                       # everything a guest can do
```

All but the last start the site themselves. From `test:ui:journey` on they answer with
the site's own server code; only the AI and the database are stand-ins. To run one part, add
words from its name: `npm run test:ui:studio -- "phone: idea"`. `TEST_BASE_URL` points
`test:ui` at another address.

Before the first journey starts, each test site builds every page once (`buildPages` in
`scripts/site-with-accounts.mjs`) and keeps a build cache of its own. Without that, the
first page load also waited for the build, and on a busy computer it ran out of time. So
suites can run alone or beside each other; three at a time is a good number for eight cores.

With `AXE_PATH` set to axe-core's `axe.min.js`, they also report
accessibility problems on every screen it photographs.

## By hand

```bash
npm run dev:local
```

The whole app with accounts and sample AI replies, on this computer only. It prints
the address and two accounts to sign in with. Pro can be bought there too: the payment page
is a simulator with buttons for a payment, a renewal, a failed payment, a refund and a
cancellation. Emails the site would send are caught and shown at `/__mail`.
