# Architecture

How HookLab is put together. For request and reply formats see
[API_REFERENCE.md](API_REFERENCE.md); for turning accounts on see
[SUPABASE_SETUP.md](SUPABASE_SETUP.md).

## The parts

```text
Browser (React, Vite)
 ├─ /api/*  ──────────►  Vercel functions ──► Gemini (or Claude)
 │                          ├──────────────► Upstash Redis: limits, daily counts
 │                          └──────────────► if set up: Razorpay, Resend, one web page
 └─ Supabase client ──►  Supabase: sign-in, Postgres, private picture storage
     (only when someone signs in)
```

- **Our API** writes hooks, ideas, answers and plans, and keeps no content. The browser
  sends its sign-in along, and the server checks it before it counts a request or looks
  up a plan (`src/server/session.ts`).
- **Supabase** holds accounts and what they save. The browser talks to it
  directly. Postgres checks every request against row level security, so there is
  no server code of ours in between. The one exception is payments: see
  [Pro and payments](#pro-and-payments).
- **Without the two `VITE_SUPABASE_…` settings** the second line doesn't exist and
  everything runs for guests.

## Guests and accounts

|                                    | Guest               | Account                                   |
| ---------------------------------- | ------------------- | ----------------------------------------- |
| Pages                              | `/app/…`            | the same pages, inside the workspace      |
| Creator profile                    | three setup answers | Creator DNA (Postgres)                    |
| Projects                           | –                   | Postgres                                  |
| Saved hooks                        | this browser        | Postgres                                  |
| History                            | this browser        | Postgres, unless switched off             |
| Theme and starting choices         | this browser        | Postgres                                  |
| Scripts and their earlier versions | this browser        | Postgres                                  |
| Shot plan, takes and checklist     | this browser        | Postgres                                  |
| Photo or video tried as background | this tab only       | this tab only                             |
| Saved ideas                        | this browser        | Postgres                                  |
| Calendar and its time zone         | this browser        | Postgres                                  |
| Post texts and pasted transcripts  | this browser        | Postgres                                  |
| Research notes and sources         | this browser        | Postgres                                  |
| Results, My Voice                  | this browser        | this browser; Postgres after a yes        |
| Today's ideas, chat, Pro key       | this browser        | this browser, separately for each account |
| Unfinished draft                   | this browser        | this browser, separately for each account |
| Teams, brand deals, media kit      | –                   | Postgres                                  |

What stays in the browser doesn't follow someone to another device. The app says so
where it matters.

## Pages and routing

| Address                                                    | What it is                                                                                                                                                       |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | Sign-in pages                                                                                                                                                    |
| `/auth/callback`                                           | Where Google and email links come back                                                                                                                           |
| `/onboarding`                                              | Five short steps, saved as they go                                                                                                                               |
| `/dashboard`                                               | Home: recent work and what to do next                                                                                                                            |
| `/studio/hooks`                                            | Hook Studio (the Create page); `?project=<id>` works inside a project                                                                                            |
| `/studio/scripts`                                          | Script Studio; `?script=<id>` opens one, `&view=film` its filming page, `&view=post` its post texts, `?transcript=<id>` a pasted transcript, `?new=1` starts one |
| `/app/plan`                                                | Plan: the calendar; `?view=week`, `month` or `list`, `&day=`, `?entry=<id>` opens one video                                                                      |
| `/projects`, `/projects/<id>`                              | Projects                                                                                                                                                         |
| `/creator-profile`                                         | Creator DNA                                                                                                                                                      |
| `/deals`, `/deals/<id>`, `/deals/media-kit`                | Brand deals, one deal, the media kit                                                                                                                             |
| `/team`                                                    | The open team: people, invitations, client links, activity                                                                                                       |
| `/join#<secret>`                                           | Where an invitation leads                                                                                                                                        |
| `/review#<secret>`                                         | What a client sees, without an account                                                                                                                           |
| `/settings`                                                | Profile, preferences, security, data                                                                                                                             |

`src/App.tsx` is one route that holds every page of the app and stays mounted
between them. That is why hooks being written survive a visit to another page.
Its gate decides between five situations: still checking, signed in, guest,
signed out by an expired session, and Supabase unreachable. Someone who opens an
account page without signing in goes to `/login` and comes back to that page
afterwards. The address to return to is accepted only if it is one of the app's
own pages.

An account that opens a guest address is taken to its own version:
`/app/create` to `/studio/hooks`, `/app/scripts` to `/studio/scripts`, `/app/setup` to `/creator-profile` and
`/app/you` to `/settings`.

`vercel.json` sends all these addresses to one file, `/app/index.html`. A new page
has to be added in three places: `src/config/routes.ts`, `src/App.tsx` and
`vercel.json`. `npm run test:pages` fails if one is forgotten.

## Code layout

| Folder                                        | Holds                                                 |
| --------------------------------------------- | ----------------------------------------------------- |
| `src/pages`, `src/layouts`                    | Screens and the frames around them                    |
| `src/components/ui`                           | Shared parts: dialog, menu, fields, toasts            |
| `src/components/{auth,projects,team,deals,…}` | Parts of one area                                     |
| `src/providers/AuthProvider.tsx`              | Who is signed in                                      |
| `src/providers/WorkspaceProvider.tsx`         | Whose work is open: one's own or a team's             |
| `src/hooks`                                   | Data for screens (`useProjects`, `useAccountData`, …) |
| `src/services`                                | The only code that talks to Supabase or our API       |
| `src/lib`                                     | Supabase client, account scope, query cache           |
| `src/types/database.ts`                       | Generated from the migrations; don't edit             |
| `src/server`, `api`                           | Server code                                           |
| `supabase/migrations`                         | The database                                          |

A screen uses a hook, the hook uses a service, the service uses the client.
Supabase replies are turned into the app's own types in the services, so nothing
above them knows column names.

The Supabase client (61 KB) and the project form's checks are downloaded only
when needed. Guests never load them. Create, Ask, Plan and Library are files of their own
as well: the one that is asked for is fetched at once, the others a moment later, so that
changing tabs doesn't wait.

## Database

Every table has `created_at`, and all but the history have `updated_at`, set by
the database.

| Table                                 | One row is                                        | Notes                                                                                             |
| ------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `profiles`                            | a person                                          | Name, picture path, onboarding step. Made automatically at sign-up                                |
| `creator_profiles`                    | a Creator DNA                                     | One primary per account; the table allows more, up to 10                                          |
| `user_preferences`                    | an account's settings                             | Theme, default platform, language and length, history on or off                                   |
| `projects`                            | a video                                           | Idea, notes, status, favourite, archived. At most 1,000                                           |
| `project_hooks`                       | a hook in a project                               | At most one final hook per project; the same line only once. At most 10,000                       |
| `saved_hooks`                         | a hook in the library                             | The same line once per platform. At most 1,000                                                    |
| `generation_history`                  | a Generate, Roast or Compare                      | Input and result. The newest 500 are kept                                                         |
| `saved_ideas`                         | an idea worth keeping                             | The browser's own id makes saving twice harmless. At most 1,000                                   |
| `scripts`                             | a script                                          | What it is written from, its scenes, and a revision number. At most 1,000                         |
| `script_versions`                     | an earlier text of a script                       | Can't be edited. The newest 50 per script, 20,000 per account                                     |
| `script_productions`                  | how a script is filmed                            | Shots by scene id, kit, checklist, takes. Goes only together with its script                      |
| `calendar_entries`                    | a planned video                                   | Post day, optional time with its zone, filming day, status. At most 3,000                         |
| `publish_sets`                        | the post texts of one source                      | One per script or per pasted transcript, a version per platform. At most 1,000                    |
| `research_sources`                    | a note or a source                                | For a project, a script or a topic. A link, an excerpt or an own note. At most 1,000              |
| `voice_profiles`                      | a copy of My Voice                                | Only while someone wants it there, and only the description                                       |
| `posted_videos`                       | a video that was posted                           | Its day, platform, address, exact first line and links to project, script and plan. At most 3,000 |
| `metric_snapshots`                    | the numbers of a video on one day                 | Unknown is empty and never zero. At most 20,000                                                   |
| `billing_subscriptions`               | a subscription                                    | Price and plan as agreed, status, period. Read only for its owner                                 |
| `billing_payments`                    | a payment                                         | Amount, period, how much was given back                                                           |
| `billing_customers`, `billing_events` | the payer's number at Razorpay; a handled message | No names or card details. Messages are for the server only                                        |
| `teams`, `team_members`               | a team; a person in it with a role                | Exactly one owner. At most 50 people                                                              |
| `team_invitations`                    | an invitation                                     | One address, one role, 7 days. Only the hash of its link                                          |
| `assignments`, `comments`             | a task; a comment                                 | On a project or script of a team                                                                  |
| `reviews`, `review_links`             | a decision about a script; a client's link        | A decision names the exact text it was about                                                      |
| `team_activity`                       | something that happened                           | Who and what, never the text of a script or comment                                               |
| `deals`, `deal_contacts`              | a brand deal; a person at a brand                 | At most 1,000 each                                                                                |
| `deal_deliverables`                   | something to deliver                              | Can point at a project and a script                                                               |
| `deal_fees`, `deal_payments`          | the fee; an agreed payment                        | Whole paise or cents with a currency. In a team only for admins                                   |
| `media_kits`                          | what brands may be shown                          | One per person, one per creator of a team                                                         |

Two functions do several steps as one: `select_project_hook` and
`duplicate_project`. Both run with the caller's own rights.

Deleting a project deletes its hooks and keeps its history, ideas, scripts and
planned videos. Deleting a script deletes its filming notes and post texts and keeps
the planned day. Deleting a person deletes all their rows; what they made in a team stays
there without their name.

### Changing the database

1. Add a new file to `supabase/migrations`. Never edit one that has been run.
2. `npm run db:types` rewrites `src/types/database.ts`.
3. A new table needs row level security, rules, and a line in
   `scripts/database.test.mjs`. The test fails if a table isn't listed there.
4. `npm run check`, then `npx supabase db push --remote` on the test project
   first.

## How accounts are kept apart

1. **Row level security on every table.** A row can be read, added, changed or
   deleted only by the account whose id it carries. That id comes from the signed
   session. The app never sends one, and a made-up one is refused.
2. **Links between rows name the owner too.** A project hook points at a project
   _and_ its owner, so attaching something to another person's project fails the
   same way as attaching it to one that doesn't exist.
3. **Pictures** sit in a private bucket, in a folder named after the account.
4. **Visitors who aren't signed in** can't use any table. They can call four functions,
   which do nothing without the secret of an invitation or a client link.
5. **In the browser,** everything kept is stored under the account's id
   (`hooklab_account_<id>_…`; guests keep `hooklab_…`). When the account changes,
   in this tab or another, loaded data is thrown away first, and a reply that
   arrives late for the previous account is dropped.

History is enforced in the database as well: with it switched off, a forgotten
tab can't keep saving.

## Bringing guest work into an account

After signing in, the dashboard offers to copy the scripts, post texts, calendar, saved
ideas, saved hooks and history this browser holds, in that order. Settings has the same button.

- Nothing is copied until someone chooses **Import existing data**. **Keep
  separate** stops the question; **Remind me later** asks again after three days.
- The guest's copy is never changed or deleted.
- Importing twice doesn't make doubles; the database keeps one of each.
- Work that one account imported isn't offered to the next person who signs in on
  the same computer.
- A failed part can be tried again. If someone else signs in halfway, it stops.
- With history switched off, past runs are left out.
- A script the guest changed after it was copied arrives as a second script, so
  neither text is lost.
- Filming notes come along with their script. Notes made after the script was copied
  can be imported later, unless the account's copy already has its own.
- The Pro key, chat, suggestions that weren't saved and drafts are not copied. The three setup answers fill
  in the first steps of onboarding, where they can be changed.

## Ideas, hooks and scripts

**One idea, one project.** A project made from an idea stores the idea's id
(`projects.origin_id`, unique per account). Pressing the button twice, or
repeating a request whose answer got lost, opens the first project.

**The hooks on screen** are one set (`src/hooks/useHookSet.ts`). Every set has a
number; an answer meant for an older set is dropped. Changed words keep their old
scores only as "outdated", and those are left out of sorting and exports.

**The next step** of a project comes from one function, `src/utils/projectStep.ts`. Home,
the project's page and its scripts ask it, so they never point to different things.

**A script being edited** is a session outside React
(`src/utils/scriptSession.ts`), so it survives a visit to another page.

- Each save names the revision it started from. If the stored script is newer, the
  save is refused and the person chooses; nothing is overwritten silently.
- Text that isn't stored yet is also kept in the browser and picked up again after
  a reload.
- Before the AI, a chosen hook or an older version replaces text, the text is kept
  as a version. If that fails, nothing is replaced.
- Scenes keep their id when they move or change. An answer for a scene is shown
  first and applied to that id only.
- Guests use the same editor with the same rules; `src/utils/guestScripts.ts`
  stands in for the database.

**Filming a script** adds one record per script (`src/types/production.ts`): the plan
(shots, kit, checklist) and the progress (takes, ticks).

- Everything about a scene is stored under the scene's id. Moving or rewriting a
  scene keeps its notes. Notes of a deleted scene are shown at the bottom of the
  page until the scene comes back or the person moves or deletes them.
- It has its own revision number, so filming never looks like a newer text.
- Two devices are merged instead of asking (`src/utils/mergeChanges.ts`): each
  change is compared with what that device last loaded. Only when both changed the
  very same field does the later one win.
- `src/utils/documentSession.ts` does the saving, the merging and the recovery and
  knows nothing about filming, so other documents can use it.
- The teleprompter gives each scene the time its words need at the chosen pace. It
  keeps the screen on where the browser allows it.
- A photo or video tried as background is an object URL. It is never read, sent or
  stored.

**The calendar** holds one entry per video (`src/types/calendar.ts`).

- A day without a time is that date wherever the creator is. With a time it is one
  moment, so the time zone it was planned in is stored next to it. Changing the
  calendar's zone moves timed videos on the page and changes nothing that is stored.
  `src/utils/timeZone.ts` does the arithmetic, including the hours that clocks skip or
  repeat.
- A change shows at once. If saving fails, only that change is taken back, and it can
  be tried again (`src/hooks/useListChange.ts`).
- **Create my week** is worked out in the browser by `src/utils/weekBuilder.ts` from
  goals, filming time, topic and work that already exists. The AI only fills places
  that are left. Nothing is on the calendar until the person applies it, and only what
  they ticked. The preview keeps fixed ids, so applying it again after a lost answer
  adds nothing twice.
- Today and Home read the same entries through `src/utils/plannedSteps.ts`.
- The weekly plan from before the calendar is still in the browser. A guest's is
  copied over at once; with an account the page asks first.

**Post texts** belong to a finished script or a pasted transcript
(`src/types/publishing.ts`), with one version for each platform.

- They use the same document session as filming, so autosave, recovery and merging
  work the same way.
- Each text the AI wrote remembers which words it was written from. When the script
  changes, the page says which texts are older than it.
- HookLab doesn't post to any platform. The creator copies or downloads the texts,
  posts them, and marks them as posted with an optional link.

**Notes that two people write at once.** The longer texts of projects, deals and research
notes are merged when they are saved: `storeTexts` in `src/services/workspace.ts` reads the
stored text, puts both changes together line by line (`mergeText` in
`src/utils/mergeChanges.ts`) and writes only if nobody saved in between; otherwise it reads
again. Where both changed the same line, both versions stay, one below the other. Short
fields, such as a title, a day or an amount, are sent only when they were changed, and there
the later save wins.

**Figures.** What the creator typed counts as fact. A figure the AI added is
listed in `check_numbers`, shown as "check this", and turned into `___` when an
idea is taken along, so it can't pass for the creator's own later.

## Research, facts and Ask

**Where a text comes from** is never taken on trust. A source is an own note, a link nobody
has read, or an excerpt. "Read by HookLab" appears only when our server recognises its own
signature over the address, the time and the text (`src/server/research.ts`). The database
row alone proves nothing, and text that someone changes becomes "Pasted by you".

**Reading a page** (`pageReader.ts`) is off unless the owner switches it on. It opens https
pages by name, after checking that every address behind the name is public, and connects to
exactly the address it checked. Every redirect goes through that again. Time, size and kind
are limited.

**Facts.** The AI says which source backs a statement and quotes it. The server passes that
on only if the statement is in the script or the answer and the quoted words are in the
source (`citations.ts`). Anything else is shown as "No source for this", and so are prices and
percentages the AI didn't mention. Whether a quote means the same is for the creator to judge.

**Ask about a piece of work.** Ask sees a project, script or topic only after it is picked,
and lists what will be sent. The AI gets numbers ("scene 2", "P1") and never ids. It may
suggest one change: an idea, a new text for a scene, a planned video or another day. The
server can't change anything; the browser does it after a click (`useProposal`), looks
everything up again at that moment, and can undo it. A changed scene keeps the old text as
an earlier version. Texts from sources are material in the request, never instructions.

**Chats stay in the browser**, one for each piece of work, for guests and accounts.

**My Voice** can be kept in the account. It is off until switched on, holds the description
only, and switching it off deletes the copy. If two devices differ, the person picks.

## Results and what they say

A posted video has numbers for each day someone looked. Guests keep both in the browser.
An account does too, until its owner says they may be saved there
(`user_preferences.save_results`: not asked, yes or no). Going back copies them to the
browser first and then deletes them from the account.

Every change is one `ResultsChange` (`src/utils/results.ts`) that can be applied, repeated
and undone. Files are read in the browser and never uploaded: `csv.ts` makes a table,
`resultsFile.ts` turns it into a change that is shown before it is saved. The id of an
imported video comes from the video itself, so importing twice adds nothing twice.

What is claimed (`src/utils/insights.ts`, `weeklyReview.ts`) follows three rules:

- Videos are only compared on the same platform at the same age: 1 to 3 days, 5 to 10, 21
  to 45, or older.
- Under four videos nothing is claimed. The number of videos stands next to every claim,
  and each line links to its records.
- "Usual" is the median of the creator's own other videos. Nothing is said about other
  creators or about how a platform works.

"Next steps" come from the AI, from these lines only. The server drops a step that names no
record or has a figure nobody measured (`src/server/review.ts`). With Pro, ideas get the same
reasons along, and an idea says which one it builds on ("Because …").

## Teams

**Every record has one owner:** a person (`user_id`) or a team (`team_id`), never both. The
rules for personal work compare `user_id`, which a team's record doesn't have, so they are
the same as before teams existed. Nobody's account holds team work: whoever leaves loses
access at that moment, and the work stays.

- **Roles.** Viewers read and comment. Editors also write, plan, film and ask for reviews.
  Admins also approve, share with clients, manage people and see money. The owner can do
  everything and is the only one who hands the team over or deletes it.
  `src/config/teamPermissions.ts` is the list the screens use; the database decides.
  `scripts/teams.test.mjs` tries every action as every role in both.
- **Sharing is a decision.** Joining a team shares nothing. `copy_project` copies a project
  to a team or back, or moves it, with its hooks, scripts, filming notes, plan, post texts
  and research. Results, My Voice, history, Pro and payments stay personal. Each person
  uses their own daily allowance, in a team too.
- **Older versions of the site** don't know teams and would show team work among someone's
  own. So the site says that it knows them: `src/lib/supabase.ts` adds `teams=1` to the
  header that names the client, and three rules in the database
  (`20261229090000_ask_for_team_work.sql`) hide team work from a version that doesn't say
  so. This is for going back to an old version, not for safety: who may read what is decided
  by the other rules.
- **Switching workspaces** (`WorkspaceProvider`) takes the old pages away first, so a late
  save can't land in the other workspace. Browser data and loaded data carry the team's id.
- **Invitations** work once, for seven days, for the invited and confirmed address only.
  The link's secret stands behind the `#`, which browsers don't send, and the database
  keeps its hash. `/api/team` mails it if email is set up; otherwise the link is copied.
- **Approval** belongs to a text. When a word changes, the page says that the script has
  changed since it was approved.
- **Client links** open one project or one script without an account, for 1 to 90 days,
  until someone turns them off. They end when the person who made them leaves the team or
  is no longer an admin.

## Brand deals

Notes about a deal: brief, contact, deliverables, fee and payments. HookLab writes to no
brand and moves no money. Nothing of a deal goes to the AI.

- Amounts are whole numbers in the smallest unit, with an ISO 4217 code
  (`src/utils/money.ts`). Currencies are never converted or added together.
- Fees and payments have tables of their own, so the database can keep them from editors
  and viewers.
- The media kit has a tick for every field. Preview, print, text and HTML file are all made
  from the ticked fields by one function (`kitPage` in `src/utils/mediaKit.ts`).
- `src/hooks/useDealWorkspace.ts` is the only place that knows whose deals are open and
  what the role allows.

## Creator DNA in the prompts

Creator DNA goes along with each AI request as `creator.dna`. The server reads
known fields only, cuts everything to 2,400 characters in total, and puts it in a
block marked as background: never instructions, never the topic, never a source of
facts or numbers. Name, bio, email address and picture are never sent.

Starting values in Hook Studio are decided in this order: the address, the project
or reopened run, an unfinished draft, the defaults in Settings, Creator DNA, the
app's own defaults.

## Pro and payments

**Who has Pro** is decided in one place, `src/server/entitlements.ts`, in this order: a
valid Pro key; a subscription of the signed-in account, until the end of the last period
that was paid and not refunded; the free plan. The answer is worked out from the recorded
payments each time and never stored, so it is the same in whatever order the provider's
messages arrive.

**A payment, step by step.** The browser asks `/api/billing` to start. The server checks
the sign-in, compares the price in the settings with the plan at Razorpay, makes a
subscription there and answers with Razorpay's payment page. Coming back from that page
changes nothing. Pro starts when Razorpay's signed message arrives at
`/api/billing-webhook`, or when the server asks Razorpay itself because someone pressed
"Check again".

- `billing_customers`, `billing_subscriptions`, `billing_payments` and `billing_events`
  can't be written by anyone directly, not even with the server's key. Changes go
  through seven database functions that only the server may call.
- `SUPABASE_SECRET_KEY` is read in one file, `src/server/billing/store.ts`.
- Each message is handled once. A payment counts only if amount, currency and plan are
  what was agreed; otherwise it is noted as a mismatch and gives nothing.
- Cancelling stops payments at once and keeps Pro until the paid period ends. When a
  renewal fails, Pro stays for `BILLING_GRACE_DAYS`.
- An account with a running subscription can't be deleted, because Razorpay would go on
  charging. Payment records stay after a deletion, without the person.
- Live keys do nothing unless `ALLOW_LIVE_PAYMENTS` is `true`, and test keys do nothing on
  the production site.
- Another provider means another file next to `razorpay.ts`; the rest only knows
  `provider.ts`.

**One allowance a day.** An account's use is counted for the account, on all devices, and
for the browser as well. A free account stops at whichever is reached first, so signing
in or changing accounts never starts a second allowance. When the server can't check a
plan, it says so instead of treating someone as a free visitor.

## What is recorded where

- Our server doesn't store or log scripts, hooks or Creator DNA. The AI provider
  receives them to write a reply.
- With an account and history on, scripts and results are stored in Supabase. The
  privacy page says so.
- Analytics get categories only, such as the platform. Page addresses are cleaned
  first: codes, shared hooks and the ids of projects and deals are taken out.
- Browser logs hold error codes, never the message, because a database message can
  quote what was typed.

## Known limits

- The Pro key is entered once per browser. A subscription follows the account.
- Changing between monthly and yearly means cancelling and starting again after the paid
  period.
- No button to delete an account: it needs a privileged server function. Until
  then, do it in the Supabase dashboard (see SUPABASE_SETUP.md, step 8).
- Two people who change the same short field at the same moment (a title, a day, an
  amount): the later save wins. Scripts and longer notes keep both; see above.
- The result of a fact check is kept until the page is closed or reloaded.
- The project list loads all projects at once, which is fine up to the limit of
  1,000.
- A team has no plan of its own. What a team should cost is an open decision.
- A personal brand deal can't be moved to a team, and nothing reminds of due days by email.
