# Architecture

How HookLab is put together since Phase 1. For request and reply formats see
[API_REFERENCE.md](API_REFERENCE.md); for turning accounts on see
[SUPABASE_SETUP.md](SUPABASE_SETUP.md).

## The parts

```text
Browser (React, Vite)
 ├─ /api/*  ──────────►  Vercel functions ──► Gemini (or Claude)
 │                          └──────────────► Upstash Redis: limits, daily counts
 └─ Supabase client ──►  Supabase: sign-in, Postgres, private picture storage
     (only when someone signs in)
```

- **Our API** writes hooks, ideas, answers and plans. It keeps no content, and it
  doesn't know who is signed in: daily limits still follow the browser and the Pro
  key.
- **Supabase** holds accounts and what they save. The browser talks to it
  directly. Postgres checks every request against row level security, so there is
  no server code of ours in between, and no privileged key anywhere.
- **Without the two `VITE_SUPABASE_…` settings** the second line doesn't exist and
  everything runs for guests.

## Guests and accounts

|                                     | Guest               | Account                                   |
| ----------------------------------- | ------------------- | ----------------------------------------- |
| Pages                               | `/app/…`            | the same pages, inside the workspace      |
| Creator profile                     | three setup answers | Creator DNA (Postgres)                    |
| Projects                            | –                   | Postgres                                  |
| Saved hooks                         | this browser        | Postgres                                  |
| History                             | this browser        | Postgres, unless switched off             |
| Theme and starting choices          | this browser        | Postgres                                  |
| Ideas, chat, week plan, results     | this browser        | this browser, separately for each account |
| My Voice, unfinished draft, Pro key | this browser        | this browser, separately for each account |

The last two rows are the main gap Phase 2 should close: these don't follow
someone to another device yet. The app says so where it matters.

## Pages and routing

| Address                                                    | What it is                                                            |
| ---------------------------------------------------------- | --------------------------------------------------------------------- |
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | Sign-in pages                                                         |
| `/auth/callback`                                           | Where Google and email links come back                                |
| `/onboarding`                                              | Five short steps, saved as they go                                    |
| `/dashboard`                                               | Home: recent work and what to do next                                 |
| `/studio/hooks`                                            | Hook Studio (the Create page); `?project=<id>` works inside a project |
| `/projects`, `/projects/<id>`                              | Projects                                                              |
| `/creator-profile`                                         | Creator DNA                                                           |
| `/settings`                                                | Profile, preferences, security, data                                  |

`src/App.tsx` is one route that holds every page of the app and stays mounted
between them. That is why hooks being written survive a visit to another page.
Its gate decides between five situations: still checking, signed in, guest,
signed out by an expired session, and Supabase unreachable. Someone who opens an
account page without signing in goes to `/login` and comes back to that page
afterwards. The address to return to is accepted only if it is one of the app's
own pages.

An account that opens a guest address is taken to its own version:
`/app/create` to `/studio/hooks`, `/app/setup` to `/creator-profile` and
`/app/you` to `/settings`.

`vercel.json` sends all these addresses to one file, `/app/index.html`. A new page
has to be added in three places: `src/config/routes.ts`, `src/App.tsx` and
`vercel.json`. `npm run test:pages` fails if one is forgotten.

## Code layout

| Folder                                                      | Holds                                                 |
| ----------------------------------------------------------- | ----------------------------------------------------- |
| `src/pages`, `src/layouts`                                  | Screens and the frames around them                    |
| `src/components/ui`                                         | Shared parts: dialog, menu, fields, toasts            |
| `src/components/{auth,creator,projects,settings,workspace}` | Parts of one area                                     |
| `src/providers/AuthProvider.tsx`                            | Who is signed in                                      |
| `src/hooks`                                                 | Data for screens (`useProjects`, `useAccountData`, …) |
| `src/services`                                              | The only code that talks to Supabase or our API       |
| `src/lib`                                                   | Supabase client, account scope, query cache           |
| `src/types/database.ts`                                     | Generated from the migrations; don't edit             |
| `src/server`, `api`                                         | Server code                                           |
| `supabase/migrations`                                       | The database                                          |

A screen uses a hook, the hook uses a service, the service uses the client.
Supabase replies are turned into the app's own types in the services, so nothing
above them knows column names.

The Supabase client (61 KB) and the project form's checks are downloaded only
when needed. Guests never load them.

## Database

Every table has `created_at`, and all but the history have `updated_at`, set by
the database.

| Table                | One row is                   | Notes                                                                       |
| -------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| `profiles`           | a person                     | Name, picture path, onboarding step. Made automatically at sign-up          |
| `creator_profiles`   | a Creator DNA                | One primary per account; the table allows more, up to 10                    |
| `user_preferences`   | an account's settings        | Theme, default platform, language and length, history on or off             |
| `projects`           | a video                      | Idea, notes, status, favourite, archived. At most 1,000                     |
| `project_hooks`      | a hook in a project          | At most one final hook per project; the same line only once. At most 10,000 |
| `saved_hooks`        | a hook in the library        | The same line once per platform. At most 1,000                              |
| `generation_history` | a Generate, Roast or Compare | Input and result. The newest 500 are kept                                   |

Two functions do several steps as one: `select_project_hook` and
`duplicate_project`. Both run with the caller's own rights.

Deleting a project deletes its hooks and keeps its history. Deleting a person
deletes all their rows.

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
4. **Visitors who aren't signed in** can't use any table or function.
5. **In the browser,** everything kept is stored under the account's id
   (`hooklab_account_<id>_…`; guests keep `hooklab_…`). When the account changes,
   in this tab or another, loaded data is thrown away first, and a reply that
   arrives late for the previous account is dropped.

History is enforced in the database as well: with it switched off, a forgotten
tab can't keep saving.

## Bringing guest work into an account

After signing in, the dashboard offers to copy the saved hooks and history this
browser holds. Settings has the same button.

- Nothing is copied until someone chooses **Import existing data**. **Keep
  separate** stops the question; **Remind me later** asks again after three days.
- The guest's copy is never changed or deleted.
- Importing twice doesn't make doubles; the database keeps one of each.
- Work that one account imported isn't offered to the next person who signs in on
  the same computer.
- A failed part can be tried again. If someone else signs in halfway, it stops.
- With history switched off, only saved hooks are copied.
- The Pro key, chat, ideas and drafts are not copied. The three setup answers fill
  in the first steps of onboarding, where they can be changed.

## Creator DNA in the prompts

Creator DNA goes along with each AI request as `creator.dna`. The server reads
known fields only, cuts everything to 2,400 characters in total, and puts it in a
block marked as background: never instructions, never the topic, never a source of
facts or numbers. Name, bio, email address and picture are never sent.

Starting values in Hook Studio are decided in this order: the address, the project
or reopened run, an unfinished draft, the defaults in Settings, Creator DNA, the
app's own defaults.

## What is recorded where

- Our server doesn't store or log scripts, hooks or Creator DNA. The AI provider
  receives them to write a reply.
- With an account and history on, scripts and results are stored in Supabase. The
  privacy page says so.
- Analytics get categories only, such as the platform. Page addresses are cleaned
  first: codes, shared hooks and project ids are taken out.
- Browser logs hold error codes, never the message, because a database message can
  quote what was typed.

## Known limits

- Signing in doesn't raise or merge daily AI limits; they are per browser.
- The Pro key is entered once per browser.
- No button to delete an account: it needs a privileged server function. Until
  then, do it in the Supabase dashboard (see SUPABASE_SETUP.md, step 8).
- Two devices editing the same text at the same moment: the last save wins.
- The project list loads all projects at once, which is fine up to the limit of
  1,000.
