# Build progress, Phases 2 to 7

The specification is [CLAUDE_PHASES_2_TO_7.md](CLAUDE_PHASES_2_TO_7.md). What the
owner has to set up afterwards is in [PHASE_8_OWNER_CHECKLIST.md](PHASE_8_OWNER_CHECKLIST.md),
step by step, and in [PHASE_8_SETUP.md](PHASE_8_SETUP.md), with the longer lists.

**Rules for this work:** everything stays local, committed on the branch
`feature/hooklab-saas-phases-2-7`. No pushes, deploys, real AI quota, real email or real
payments. Existing migrations are never edited.

Words used below: _implemented_ means the code is there; _verified locally_ means a
test or a browser run on this computer showed it working; _awaiting live check_
means it needs a real service in Phase 8.

## Where things stand

| Phase                                  | State            |
| -------------------------------------- | ---------------- |
| First milestone: `npm run dev:local`   | verified locally |
| 2 Ideas, Hook Studio, Script Studio    | verified locally |
| 3 Production tools                     | verified locally |
| 4 Calendar, repurposing, weekly plan   | verified locally |
| 5 Research, analytics, Creator Copilot | verified locally |
| 6 Subscriptions and entitlements       | verified locally |
| 7 Teams, agencies, brand deals         | verified locally |
| 8A Audit, fixes, Git preparation       | verified locally |

Starting point: `master` at `2ff737a`, all 14 checks passing before any change.

## Next task

Phase 8B: the owner decides the name and the domain, then goes on through
[PHASE_8_OWNER_CHECKLIST.md](PHASE_8_OWNER_CHECKLIST.md). All work is committed on
`feature/hooklab-saas-phases-2-7`. Nothing has been pushed or deployed, and `master` is
still at `2ff737a`.

## First milestone: local development without setup

| Acceptance criterion                                          | State            |
| ------------------------------------------------------------- | ---------------- |
| One command starts the site, accounts and AI                  | verified locally |
| Only listens on 127.0.0.1                                     | verified locally |
| `.env.local` is neither read for settings nor changed         | verified locally |
| Prints the address and test sign-in, says how long data lasts | verified locally |
| Stops cleanly on Ctrl+C, nothing left running                 | verified locally |
| Sample AI is labelled and always gives the same reply         | verified locally |
| Requests to any outside address are refused                   | verified locally |
| Shipped code contains nothing that could switch it on         | verified locally |

- `scripts/local-ai.mjs`: stands where the internet would be and answers in
  Gemini's format, so the site's own prompts, checks, limits, retries and parsing
  run. Any other outside address is refused.
- `scripts/site-with-accounts.mjs`: blanks every setting named in `.env.example`,
  then sets local ones for this process only.
- `scripts/dev-local.mjs`: the command.
- `scripts/local.test.mjs` (`npm run test:local`, part of `npm run check`), and a
  search of the built files in `scripts/pages.test.mjs`.

## Phase 2: ideas, Hook Studio, Script Studio

Migration: `20261223090000_ideas_and_scripts.sql` (`projects.origin_id`,
`saved_ideas`, `scripts`, `script_versions`).

| Acceptance criterion                                                                           | State            |
| ---------------------------------------------------------------------------------------------- | ---------------- |
| Ideas from a topic, a viewer's question, an idea or a series; effort, goal, platform, language | verified locally |
| Write, edit, save, search, filter, dismiss, restore ideas; replace one and keep the others     | verified locally |
| An idea becomes one project, hooks or a script, with its facts, platform and language          | verified locally |
| Hooks: compact view, order, shortlist of two, compare without losing the set                   | verified locally |
| Hooks: edit by hand with live time, undo, own instruction, replace one, lock                   | verified locally |
| Old scores and overlays never shown as if they were about new words                            | verified locally |
| Final hook from Generate, Roast, Compare or an edited line; Write script on it                 | verified locally |
| Script Studio for guests and accounts, one editor, five lengths, three languages               | verified locally |
| Scenes with lasting ids; add, remove, duplicate, move with the keyboard; two views             | verified locally |
| AI changes to one scene are shown first; a late answer can't touch another script              | verified locally |
| Autosave, status, recovery, versions, restore, Markdown and plain text                         | verified locally |
| Works without the AI from start to finish                                                      | verified locally |
| Import, backup, export, deletion and the privacy page cover scripts and ideas                  | verified locally |
| Quality of real AI replies in all three languages                                              | live check       |

My Voice, week plans and results still stay in the browser; the specification
gives them until Phase 5.

## Phase 3: production tools

Migration: `20261224090000_productions.sql` (`script_productions`, and
`duplicate_project` also copies the shot plan).

| Acceptance criterion                                                                   | State            |
| -------------------------------------------------------------------------------------- | ---------------- |
| Filming page for a finished script, everything linked to scene ids                     | verified locally |
| 9:16 preview: text placed by dragging, keys or buttons; size, box, platform guides     | verified locally |
| Own photo or video as background: only in the tab, no upload                           | verified locally |
| Preview plays in time, scene after scene                                               | verified locally |
| Storyboard, shot list by place, B-roll, kit and limits, checklist, take notes          | verified locally |
| Shot suggestions that fit the kit, shown before they are added; all of it also by hand | verified locally |
| Teleprompter: pace, size, mirror, pause, go on, scenes, keyboard, logging takes        | verified locally |
| Shooting notes to print and to download                                                | verified locally |
| Moving, deleting and restoring scenes keeps the right notes; leftovers can be given on | verified locally |
| Two devices merge; no connection, reload and reopening lose nothing                    | verified locally |
| Guests have all of it; import, backup, export and the privacy page include it          | verified locally |
| Screen stays on, Bluetooth remote and camera-roll videos on a real phone               | live check       |
| Quality of real AI shot ideas                                                          | live check       |

## Phase 4: calendar, repurposing, weekly plan

Migration: `20261225090000_calendar_and_posts.sql` (`calendar_entries`, `publish_sets`,
`user_preferences.time_zone`).

| Acceptance criterion                                                                    | State            |
| --------------------------------------------------------------------------------------- | ---------------- |
| List, week and month with drafts, projects, days, times and status                      | verified locally |
| Moving a video with the menu, the keyboard or by dragging; undo                         | verified locally |
| Midnight, week and month edges, clock changes, another time zone                        | verified locally |
| Create my week from own scripts, projects, ideas; shown first; only ticked videos added | verified locally |
| An interrupted week can be finished; nothing arrives twice                              | verified locally |
| New ideas for free places (Pro)                                                         | verified locally |
| Titles, captions, hashtags, short scripts, slides and checklist for each platform       | verified locally |
| From a finished script or a pasted transcript; all of it also by hand                   | verified locally |
| AI texts never replace own words without a yes; a changed script is pointed out         | verified locally |
| Copy, Markdown file, marked as posted with a link, marked in the plan too               | verified locally |
| Today, Home, projects and ideas show and change the same plan                           | verified locally |
| The old weekly plan moves over once; an account is asked first                          | verified locally |
| Calendar file and spreadsheet                                                           | verified locally |
| Import, backup, export, deletion and the privacy page include the plan                  | verified locally |
| The calendar file opened in Google, Apple and Outlook calendars                         | live check       |
| Quality of real AI post texts; platform limits tried in the apps                        | live check       |
| Safari, Firefox, real phones                                                            | live check       |

## Phase 5: research, results, Ask

Migrations: `20261226090000_research.sql` (`research_sources`, `voice_profiles`) and
`20261226100000_results.sql` (`posted_videos`, `metric_snapshots`).

| Acceptance criterion                                                                            | State            |
| ----------------------------------------------------------------------------------------------- | ---------------- |
| Notes, dated excerpts and links for a project, a script or a topic, for guests and accounts     | verified locally |
| Pasting works fully without the page reader, and the form says so                               | verified locally |
| Page reader: public https pages only, limited, counted, off unless switched on                  | verified locally |
| "Read by HookLab" only for text our server signed                                               | verified locally |
| Every citation is a real quote from the named source; the rest says "No source for this"        | verified locally |
| Ask sees a project, script or topic only when picked, and lists what is sent                    | verified locally |
| Ask suggests an idea, a scene, a planned video or another day; accept, decline, undo            | verified locally |
| Late answers and ids that aren't the creator's change nothing                                   | verified locally |
| My Voice in the account only after a yes; scripts and chats never                               | verified locally |
| Posted videos with numbers per day, tied to project, script, plan and the exact first line      | verified locally |
| Typing in, correcting, deleting with undo; spreadsheet import with preview, columns, duplicates | verified locally |
| What works: same age, same platform, number of videos beside each claim, chart and table        | verified locally |
| Weekly review; each line names its records; AI steps can't add a figure                         | verified locally |
| An imported result shapes the next idea, and the idea says so (Pro)                             | verified locally |
| Results in the account only after a yes, and back again                                         | verified locally |
| Real exports of YouTube Studio, Instagram and TikTok                                            | live check       |
| Reading real websites from Vercel; how well real AI quotes                                      | live check       |

## Phase 6: subscriptions and entitlements

Migration: `20261227090000_billing.sql` (`billing_customers`, `billing_subscriptions`,
`billing_payments`, `billing_events`).

| Acceptance criterion                                                        | State            |
| --------------------------------------------------------------------------- | ---------------- |
| Free use and signed Pro keys work as before                                 | verified locally |
| One place decides who has Pro: key, then subscription, then free            | verified locally |
| Sign-ins checked on the server; forged, expired and foreign ones refused    | verified locally |
| No second daily allowance by signing in or changing accounts                | verified locally |
| Compare plans, get Pro, see its state, cancel, see payments                 | verified locally |
| Coming back from the payment page gives nobody Pro; only signed messages do | verified locally |
| Messages twice, late, in any order, forged, or about other amounts          | verified locally |
| Renewals, failed payments, days of grace, refunds, the end of a period      | verified locally |
| Prices, plan ids and keys are settings; live payments need an extra switch  | verified locally |
| Without settings the page says Pro isn't open, and the rest works           | verified locally |
| `npm run billing:check` names what is missing and shows no value            | verified locally |
| Razorpay's real service in test mode, then live                             | live check       |

## Phase 7: teams, client reviews, brand deals

Migrations: `20261228090000_teams.sql` (eight tables, and a team as owner of projects, hooks,
ideas, scripts, plans, post texts, research and Creator DNA) and `20261228100000_deals.sql`
(six tables). How it works: [ARCHITECTURE.md](ARCHITECTURE.md).

| Acceptance criterion                                                                               | State            |
| -------------------------------------------------------------------------------------------------- | ---------------- |
| Teams with several creators; one's own workspace stays as it was                                   | verified locally |
| Owner, admin, editor, viewer: one list of permissions, tried as every role against the database    | verified locally |
| Invitations: one address, seven days, once, taken back, sent by mail (caught locally) or as a link | verified locally |
| Personal projects are shared only by copying or moving them, and can come back                     | verified locally |
| Tasks, comments, asking for a review, approval that ends when a word changes                       | verified locally |
| Client links without an account: one project or script, ends by itself or when turned off          | verified locally |
| Removal, a smaller role, handing over, leaving, deleting an account: access ends at once           | verified locally |
| Two teams and a private account can't read or change each other's rows, or link to them            | verified locally |
| Late saves and answers never land in another workspace                                             | verified locally |
| Deals from brief to approved script, deliverable and recorded payment, alone and in a team         | verified locally |
| One total per currency; fees and payments only for admins                                          | verified locally |
| Media kit holds only what was ticked: preview, print, text, HTML                                   | verified locally |
| Existing accounts and guests work as before                                                        | verified locally |
| Real invitation emails, a client on a real phone, printing the media kit                           | live check       |

## Phase 8A: audit, fixes, Git preparation

Migration: `20261229090000_ask_for_team_work.sql` (three rules, so that a version of the site
from before teams doesn't show team work).

| What was wrong                                                                                            | Now                                                                                           |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| After going back to an old version, people in a team would see its projects among their own               | The database hides team work from versions that don't know teams                              |
| Two people who wrote in the same project, deal or research note: the later save replaced the other's text | Both texts stay                                                                               |
| A script's page, the project and Home could each point to another next step                               | One function decides, for all of them                                                         |
| The posted day, link and app had to be typed again for the results                                        | They are carried along from the post                                                          |
| On a new device, the first question or week went to the AI without what did well                          | The results are loaded first                                                                  |
| Leaving a script lost the result of a fact check, which costs one of the day's requests                   | It is kept until the page is closed                                                           |
| "Undone" was said before the deletion had worked                                                          | Only afterwards                                                                               |
| On a phone, a message could lie over Send or Save for nine seconds                                        | Messages move to the top there                                                                |
| "Back to top" could be reached with the keyboard while hidden; a button did nothing in an empty list      | Fixed                                                                                         |
| The first download held every big page                                                                    | Create, Ask, Plan and Library load on demand: 156 KB became 80 KB                             |
| Browser tests ran out of time now and then: the first page load also waited for the site to be built      | Each test site is built before its test starts, with a cache of its own; no time limit raised |
| `npm run setup:check` counted a value copied from the example file as set                                 | It says so                                                                                    |
| On GitHub all browser tests ran in a row, with ten minutes for work that takes about nine here            | Six parts side by side                                                                        |

**Production readiness,** looked at in the code, the built files and the database:

- All 35 tables have access rules, visitors have no rights on any table, and only four
  functions are open to them: opening an invitation, and opening, commenting on and deciding
  on a client link.
- The simulators for sign-in, AI, payments and email aren't part of the shipped code, and
  the build holds no secret and no test data.
- Only Razorpay's signed messages start Pro. Live keys do nothing without
  `ALLOW_LIVE_PAYMENTS`, and test keys do nothing on the production site.
- Analytics get categories, never content. Logs hold error codes.
- `npm run setup:check` still names what is missing: Supabase, the Redis pair (only on this
  computer; the live site has it) and the contact address.

## Assumptions the owner may want to change

| Assumption                                                                                                | Where                                                |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| A script costs the same as an outline: 2 a day free, 100 with Pro                                         | `studioAllowance` in `src/types/studio.ts`           |
| Changing one scene or replacing one idea costs a rewrite: 5 a day free, 200 with Pro                      | `studioAllowance` in `src/types/studio.ts`           |
| Shot ideas for a whole script cost one rewrite                                                            | `studioAllowance` in `src/types/studio.ts`           |
| The edges each app covers are cautious estimates and are labelled approximate                             | `coveredEdges` in `src/data/production.ts`           |
| Comparing the shortlist costs a cut, like Compare always did                                              | `src/pages/Create.tsx`                               |
| An account holds 1,000 ideas, 1,000 scripts and 50 versions of each script                                | the migration, `limit_rows`                          |
| Texts for all platforms cost a script, one text written again costs a rewrite                             | `studioAllowance` in `src/types/studio.ts`           |
| Text limits of each platform; more than 5 hashtags gives a hint                                           | `src/data/publishing.ts`                             |
| A script has to be marked final before its first post texts                                               | `src/components/posts/`                              |
| Weeks start on Monday; Create my week plans up to 7 videos                                                | `src/utils/timeZone.ts`, `weekBuilder.ts`            |
| Filming takes 30, 90 or 180 minutes by effort, else 60; a script 15 plus 5 a scene                        | `src/utils/planEntries.ts`, `weekBuilder.ts`         |
| An account holds 3,000 planned videos and 1,000 sets of post texts                                        | the migration, `limit_rows`                          |
| A guest's browser holds 100 ideas, 50 scripts and 10 versions of each                                     | `src/utils/guestScripts.ts`, `workspace.ts`          |
| Reading a page costs a question, a fact check a rewrite                                                   | `src/server/research.ts`, `src/types/studio.ts`      |
| Page reader: 10 seconds, 1.5 MB, 4 redirects                                                              | `readerLimits` in `src/server/pageReader.ts`         |
| A source has up to 12,000 characters; 1,000 for an account, 40 for a guest; 12 go with a question         | `src/types/research.ts`                              |
| Ask looks 21 days ahead for free days                                                                     | `src/types/ask.ts`                                   |
| Nothing is claimed under 4 videos; 1.25 and 0.75 times the usual count as better and worse                | `src/utils/insights.ts`                              |
| Learning from results is Pro; import, insights and review are free; next steps cost a question            | `src/utils/workspace.ts`, `src/types/studio.ts`      |
| Files up to 2 MB and 1,000 rows; a browser holds 500 videos                                               | `src/utils/csv.ts`, `src/types/results.ts`           |
| No price is set anywhere; the page says so until the owner sets one                                       | `BILLING_*_AMOUNT`                                   |
| Pro stays 3 days after a failed renewal; cancelling keeps the paid period                                 | `BILLING_GRACE_DAYS`, `src/server/entitlements.ts`   |
| A full refund ends Pro, a partial one doesn't                                                             | `src/server/entitlements.ts`, the billing migration  |
| Monthly and yearly can't be swapped in the middle of a period                                             | `src/server/billing/service.ts`                      |
| A team has up to 50 people, 30 creators, 3,000 projects and 3,000 scripts; a person starts up to 10 teams | the teams migration                                  |
| Teams and brand deals are free; everyone uses their own daily allowance                                   | `src/types/plans.ts`                                 |
| An invitation lasts 7 days, 20 a day for a team, three mails each; a client link 1 to 90 days             | the teams migration                                  |
| Viewers can copy a project to their own workspace, because they can read it anyway                        | `src/config/teamPermissions.ts`                      |
| Editors work on deals; only admins see money and delete a deal                                            | `src/config/teamPermissions.ts`, the deals migration |
| "Due soon" is 14 days                                                                                     | `dueWithin` in `src/utils/deals.ts`                  |

## Results

| Date       | Command                                                                                                        | Result                                                         |
| ---------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 2026-12-22 | `npm run check` before any change                                                                              | 14 of 14 ok                                                    |
| 2026-12-22 | `npm run dev:local`, open pages, Ctrl+C                                                                        | works; no process left; `.env.local` unchanged                 |
| 2026-12-22 | `npm run test:local`                                                                                           | passes                                                         |
| 2026-12-22 | `npm run check` after Phase 2                                                                                  | 16 of 16 ok, 36 s                                              |
| 2026-12-22 | `npm run test:ui:studio`, axe on                                                                               | 5 of 5 journeys, no accessibility problem                      |
| 2026-12-22 | `npm run test:ui:accounts`                                                                                     | 4 of 4                                                         |
| 2026-12-22 | `npm run test:ui`, accounts on and off                                                                         | all six walks pass in both                                     |
| 2026-12-22 | Each new database rule broken once                                                                             | 27 of 27 noticed by `test:database`                            |
| 2026-12-22 | Screens at 375, 768, 1024, 1440                                                                                | looked at; no sideways scrolling                               |
| 2026-12-22 | `npm run check` after Phase 3                                                                                  | 17 of 17 ok, 22 s                                              |
| 2026-12-22 | `npm run test:ui:film`, axe on                                                                                 | 5 of 5 journeys, no accessibility problem                      |
| 2026-12-22 | `npm run test:ui:studio`, axe on                                                                               | 5 of 5                                                         |
| 2026-12-22 | `npm run test:ui:accounts`                                                                                     | 4 of 4                                                         |
| 2026-12-22 | `npm run test:ui`, accounts on and off                                                                         | all six walks pass in both                                     |
| 2026-12-22 | Each new Phase 3 database rule broken                                                                          | 15 of 15 noticed by `test:database`                            |
| 2026-12-25 | `npm run check` after Phase 4                                                                                  | 19 of 19 ok, 33 s                                              |
| 2026-12-25 | `npm run test:ui:plan`, axe on                                                                                 | 8 of 8 journeys, no accessibility problem                      |
| 2026-12-25 | `npm run test:ui:posts`, axe on                                                                                | 5 of 5 journeys, no accessibility problem                      |
| 2026-12-25 | `npm run test:ui:planned`, axe on                                                                              | 4 of 4                                                         |
| 2026-12-25 | `test:ui:film`, `test:ui:studio`, `test:ui:accounts`                                                           | 5 of 5, 5 of 5, 4 of 4                                         |
| 2026-12-25 | `npm run test:ui`, accounts on and off                                                                         | all six walks pass in both                                     |
| 2026-12-25 | Database and storage rules of the calendar broken                                                              | 66 of 66 and 24 of 24 noticed                                  |
| 2026-12-25 | `npm run check` with research                                                                                  | 20 of 20 ok                                                    |
| 2026-12-25 | `npm run test:ui:ask`, axe on                                                                                  | 8 of 8 journeys, no accessibility problem                      |
| 2026-12-25 | `test:ui:studio`, `test:ui:accounts`, `test:ui:plan`                                                           | 5 of 5, 4 of 4, 8 of 8                                         |
| 2026-12-25 | `npm run test:ui`, accounts off                                                                                | all six walks pass                                             |
| 2026-12-25 | `npm run check` with all of Phase 5                                                                            | 23 of 23 ok                                                    |
| 2026-12-25 | `npm run test:ui:results`, axe on                                                                              | 6 of 6 journeys, no accessibility problem                      |
| 2026-12-25 | All other browser suites; `test:ui` with accounts off and on                                                   | all pass                                                       |
| 2026-12-25 | `npm run check` with Phase 6                                                                                   | 24 of 24 ok                                                    |
| 2026-12-25 | `npm run test:ui:billing`, axe on                                                                              | 4 of 4 journeys, no accessibility problem                      |
| 2026-12-25 | Each payment and sign-in rule broken once                                                                      | 25 of 25 noticed by `test:billing`                             |
| 2026-12-25 | All other browser suites; `test:ui` with accounts off and on                                                   | all pass                                                       |
| 2026-12-25 | Phase 1's code on the finished database: its account tests, database rules and browser walk                    | all pass, except three fixed lists that are longer now         |
| 2026-12-25 | `npm run check` with Phase 7                                                                                   | 27 of 27 ok                                                    |
| 2026-12-25 | `npm run test:ui:teams`, `test:ui:deals`, axe on                                                               | 7 of 7, 9 of 9, no accessibility problem                       |
| 2026-12-25 | All eleven other browser suites, `test:ui` with accounts off and on                                            | all pass                                                       |
| 2026-12-25 | `test:ui:teams` beside `test:ui:film`, in the last full round                                                  | failed once: every sign-in met an empty page                   |
| 2026-12-25 | The same pair on one shared Vite cache, then on a cache each                                                   | 3 of 4 rounds fail; 0 of 4 fail. Test sites fixed              |
| 2026-12-25 | After the fix: `npm run check`                                                                                 | 27 of 27 ok                                                    |
| 2026-12-25 | After the fix: that pair three times, then all other browser suites, axe on                                    | all pass                                                       |
| 2026-12-25 | Each screen as guest, new and returning creator, Pro, owner, editor, viewer and client, 375 to 1440 px, axe on | no accessibility problem, no sideways scrolling                |
| 2026-12-25 | Every button and link pressed as guest, creator and owner, 1440 px                                             | about 450; no page error, no dead link; two small faults fixed |
| 2026-12-26 | A fresh copy of the branch: `npm ci`, `npm run check`                                                          | 27 of 27 ok, 26 s                                              |
| 2026-12-26 | All 13 browser suites on that copy, `test:ui` with accounts off and on, three at a time, axe on                | all pass, no accessibility problem                             |
| 2026-12-26 | `test:ui:results` beside `npm run check`, three times                                                          | 3 of 3 pass                                                    |
| 2026-12-26 | `test:ui:teams`, `test:ui:film` and `test:ui:results` side by side, twice                                      | all pass                                                       |
| 2026-12-26 | Every new commit searched for secrets, values from `.env.local`, personal data                                 | none                                                           |

## Open issues

**Before launch**

- Nothing has been tried against a real Supabase, Google, Resend, Razorpay or Upstash from
  this branch. The checklist's step 8H does that.
- The privacy and terms pages are drafts. Pages for prices, refunds, contact and "about us"
  don't exist; Razorpay asks for them before real payments.
- On Google's free tier, texts may be used to improve its products. The privacy page doesn't
  say that, so switch to paid use first.

**Known limits**

- There is no button to delete an account. The owner does it in Supabase.
- Spreadsheets with one row per day for a whole channel can't be used; the rows are left out
  and the page says why.
- A personal brand deal can't be moved to a team. When its project moves, the deal loses the
  link.
- Nothing is sent or reminded for due days, tasks, comments and reviews. They are shown in
  HookLab, and due days in the calendar file.
- Two people who change the same short field at the same moment (a title, a day, an amount):
  the later save wins.
- The result of a fact check is gone after the page is closed or reloaded.
- The sign-up form has no CAPTCHA.
- `api/` has exactly the 12 functions that Vercel's free plan allows.
