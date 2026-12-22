# Phase 1: SaaS foundation

The code is complete. Accounts stay off until a Supabase project is connected:
[SUPABASE_SETUP.md](SUPABASE_SETUP.md) has the steps. See also
[ARCHITECTURE.md](ARCHITECTURE.md) and [PHASE_1_TESTING.md](PHASE_1_TESTING.md).

## How it fits the app that was already there

The brief was written before the creator app (Today, Create, Ask, Plan, Library,
You) replaced the single hook generator, so it is mapped onto what exists:

- Guests keep every page under `/app`, unchanged.
- Signed-in creators get the workspace shell around the same pages. Hook Studio
  is the existing Create page at `/studio/hooks`; Ideas, Ask, Week plan and
  Library keep their addresses and are in the sidebar too, because leaving them
  out would take features away from people who sign up.
- One profile: Creator DNA is a database row. The pages that read the small local
  profile get theirs from it, so there is no second copy to keep in step.
- One component, `src/App.tsx`, holds every page of the app. It stays mounted
  between them, which is why hooks being written survive a visit to another page.

## Checklist

### 1. Understand

- [x] Repository, design rules and tests read; baseline `npm run check` green

### 2. Data and sign-in

- [x] Migrations, access rules, avatar bucket
- [x] Generated database types
- [x] Supabase client, account scope, AuthProvider
- [x] Sign in, sign up, Google, email confirmation, password reset
- [x] Query client

### 3. Shell and routing

- [x] Workspace shell with sidebar, drawer and account menu
- [x] Protected routes, safe return address, Vercel rewrites
- [x] Shared UI parts

### 4. Creator

- [x] Onboarding
- [x] Creator DNA page
- [x] Preferences and their order of precedence
- [x] Creator DNA in the AI prompts

### 5. Projects and cloud saves

- [x] Projects list and project page
- [x] Hook Studio with an active project
- [x] Saved hooks and history in the account
- [x] Import from this browser

### 6. Home, settings, landing page

- [x] Dashboard
- [x] Settings
- [x] Landing page, privacy page, FAQ

### 7. Finish

- [x] Database, client and browser tests
- [x] Security review, including loosening every access rule to see the test fail
- [x] Screens checked at 375, 768, 1024 and 1440 px
- [x] Documentation

### Still to do, outside the code

- [ ] Create the Supabase project, run the migrations, set the redirect addresses
- [ ] Add both settings in Vercel and redeploy
- [ ] Connect an email service, so people outside your team get their emails
- [ ] Google sign-in (optional)
- [ ] Set `VITE_CONTACT_EMAIL`
- [ ] Walk through the checklist with two real accounts
- [ ] Have the privacy page and terms reviewed

## Where this differs from the brief

| Brief                       | Built                                       | Why                                                               |
| --------------------------- | ------------------------------------------- | ----------------------------------------------------------------- |
| A sidebar with five entries | Library, Ideas, Ask and Week plan as well   | They exist already; signing up shouldn't take them away           |
| Hook Studio as a new page   | The existing Create page at `/studio/hooks` | One studio to maintain, with everything it could do               |
| –                           | Limits on rows per account                  | Someone could otherwise fill the free database                    |
| –                           | History off is enforced by the database     | An old tab would keep saving otherwise                            |
| Account deletion            | By hand, through the contact address        | It needs a privileged key on the server, which Phase 1 leaves out |

## Recommendations for Phase 2

In this order:

1. **Account deletion and one privileged server function**, before many people sign
   up. Everything else that needs trusted server code can build on it.
2. **Check the session in `/api`.** Then daily limits and Pro can belong to the
   account instead of the browser.
3. **Move ideas, My Voice, results and the week plan into the account**, with the
   same import step. Creators will expect them on their phone.
4. **Idea Studio and Script Studio on top of projects.** A project already has an
   idea, notes, a status and a final hook, so a script is the next column or table.
5. **Measure first.** `npm run stats` shows how many creators copy or post a hook and
   come back. Add "made a second project" before building much more.
