# Setting up accounts with Supabase

HookLab works without this. Until both settings in step 5 exist, the site runs
for guests as it always did, and the sign-in pages say that accounts aren't
open here yet.

Allow about an hour. Steps 1 to 5 turn on accounts with email and password.
Steps 6 and 7 are needed before you open sign-up to the public.

This is one part of [the setup guide](PHASE_8_SETUP.md), which has the order for
everything. None of it has been run against a real Supabase or Google project yet. The
tests use a stand-in on real Postgres rules (see [TESTING.md](TESTING.md)), so go
through the checklist at the end once.

## 1. Create a project

1. Sign in at <https://supabase.com/dashboard> and choose **New project**.
2. Pick a region close to your creators (Mumbai for India). It can't be changed
   later.
3. Save the database password in a password manager. The site never needs it.

Use an empty project. If you already have one, open **Table Editor** first: if it
has tables named `profiles`, `projects` or similar, create a new project instead
of running the files below on it.

Better still, make two projects: one to try things in and one for the live site. Put each
in an organization of its own, because a paid plan counts for a whole organization.

## 2. Create the tables

The twelve files in `supabase/migrations/` create every table, access rule and
the picture bucket. They only add things. Run them once, in the order of their
names.

**With the Supabase command line (recommended).** It remembers which files have
run, so later updates only run the new ones.

```bash
npx supabase login
npx supabase init          # creates supabase/config.toml, if it isn't there
npx supabase link          # choose the project from step 1
npx supabase db push --remote
```

**Or in the browser.** Open **SQL Editor**, paste a whole file, press **Run**, and
continue with the next:

1. `20261222090000_accounts.sql`
2. `20261222090100_projects_and_hooks.sql`
3. `20261222090200_avatars.sql`
4. `20261223090000_ideas_and_scripts.sql`
5. `20261224090000_productions.sql`
6. `20261225090000_calendar_and_posts.sql`
7. `20261226090000_research.sql`
8. `20261226100000_results.sql`
9. `20261227090000_billing.sql`
10. `20261228090000_teams.sql`
11. `20261228100000_deals.sql`
12. `20261229090000_ask_for_team_work.sql`

If you start in the browser and move to the command line later, tell it what has
already run, once per file:

```bash
npx supabase migration repair --status applied 20261222090000 --remote
npx supabase migration repair --status applied 20261222090100 --remote
npx supabase migration repair --status applied 20261222090200 --remote
npx supabase migration repair --status applied 20261223090000 --remote
npx supabase migration repair --status applied 20261224090000 --remote
npx supabase migration repair --status applied 20261225090000 --remote
npx supabase migration repair --status applied 20261226090000 --remote
npx supabase migration repair --status applied 20261226100000 --remote
npx supabase migration repair --status applied 20261227090000 --remote
npx supabase migration repair --status applied 20261228090000 --remote
npx supabase migration repair --status applied 20261228100000 --remote
npx supabase migration repair --status applied 20261229090000 --remote
```

**Check it.** Table Editor shows thirty-five tables: `profiles`, `creator_profiles`,
`user_preferences`, `projects`, `project_hooks`, `saved_hooks`,
`generation_history`, `saved_ideas`, `scripts`, `script_versions`,
`script_productions`, `calendar_entries`, `publish_sets`, `research_sources`,
`voice_profiles`, `posted_videos`, `metric_snapshots`, `billing_customers`,
`billing_subscriptions`, `billing_payments`, `billing_events`, `teams`,
`team_members`, `team_invitations`, `team_activity`, `assignments`, `comments`,
`reviews`, `review_links`, `deals`, `deal_contacts`, `deal_deliverables`,
`deal_fees`, `deal_payments` and `media_kits`. None may be marked as unrestricted.

## 3. Check the picture bucket

The third file creates it. Under **Storage** there should be one bucket, `avatars`:

- **Private**. The app shows pictures through links that expire.
- At most 1 MB per file, and only WebP, JPEG and PNG.

If it is missing, run the third file again; don't create the bucket by hand, or
its access rules will be missing.

## 4. Sign-in settings

**Authentication > URL Configuration**

| Setting       | Value                                                                      |
| ------------- | -------------------------------------------------------------------------- |
| Site URL      | `https://hooklab-ai.vercel.app` (your real domain once you have one)       |
| Redirect URLs | `https://hooklab-ai.vercel.app/auth/callback`                              |
|               | `https://hooklab-ai.vercel.app/reset-password`                             |
|               | `http://localhost:5173/auth/callback` (only in the project you develop on) |
|               | `http://localhost:5173/reset-password` (same)                              |

Add the same two addresses for every domain you use. For Vercel previews, add the
address of the branch you are testing, copied from the deployment's page in Vercel. A
pattern such as `https://*-<your-vercel-team>.vercel.app/**` works for all previews; use
it only in a test project.

**Authentication > Providers > Email**

- Email: on. **Confirm email**: on.
- Minimum password length: 8, the same as the sign-up form. Leave required characters off,
  because the form doesn't mention them.
- Leaked password protection: on, if your plan has it (Pro and up).

Leave CAPTCHA protection off. The sign-up form has no field for it yet, so nobody could
sign up.

## 5. Connect the site

Open **Project Settings > API Keys** (or the **Connect** button) and copy the
project URL and the **publishable** key, which starts with `sb_publishable_`.

| Variable                        | Example                                |
| ------------------------------- | -------------------------------------- |
| `VITE_SUPABASE_URL`             | `https://your-project-ref.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…`                     |

Both are meant to be public. The access rules in the database protect the data,
not the key. **Never** use the `sb_secret_…` or `service_role` key here: it skips
every access rule, and anything that starts with `VITE_` can be read by every
visitor. The app refuses to start accounts with such a key, but by then it is
already in the published files, so replace it in Supabase at once if that happens.

**On your computer:** add both to `.env.local` and restart `npm run dev`. If your
file has `VITE_SUPABASE_ANON_KEY` from an older guide, that name isn't read. Add
the new one next to it. `npm run setup:check` says when a value is still example text. Supabase is retiring the old `anon` keys in early 2027.

**On Vercel:** **Project > Settings > Environment Variables**, add both for
Production, then **redeploy**. They are built into the pages, so a change does
nothing until the next deployment. If you add them for Preview, use the values of
your test project.

## 6. Email that reaches everyone

**Sign-up doesn't work for the public until this is done.** Supabase's built-in
email is for trying things out: it only delivers to members of your own Supabase
team, and at most 2 messages per hour.

1. Create an account with an email service such as Resend, Brevo, Postmark or
   Amazon SES, and verify a domain you own. A `vercel.app` address can't be used
   for this, so you need your own domain first.
2. Enter its details under **Authentication > Emails > SMTP Settings**.
3. Raise the hourly email limit under **Authentication > Rate Limits**. It starts at 30
   an hour with your own service, and one person can ask for an email once a minute.
4. Switch click tracking off at the email service. It rewrites links, and these break.

Then change two templates under **Authentication > Emails**. With the standard
ones, a link only works in the browser where it was requested. Many people sign
up on a computer and open the email on their phone, and these work there too.
(On the free plan, templates can only be changed after step 2.)

**Confirm sign up**

```html
<h2>Confirm your email</h2>
<p>Finish setting up your HookLab workspace.</p>
<p>
  <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email"
    >Confirm email</a
  >
</p>
<p>If you didn't sign up, ignore this email.</p>
```

**Reset password**

```html
<h2>Choose a new password</h2>
<p>
  <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery"
    >Choose a new password</a
  >
</p>
<p>
  If you didn't ask for this, ignore this email. Your password stays the same.
</p>
```

## 7. Google sign-in (optional)

The Google button only appears once Google is switched on in Supabase, so nothing
is broken while you skip this.

1. In [Google Cloud](https://console.cloud.google.com/auth/overview), create a
   project and fill in **Branding** (name, support email, links to `/privacy` and
   `/terms`).
2. **Audience**: External. Publish it ("In production") when you open sign-up. "Testing"
   is meant for up to 100 listed test users; Google makes an exception for apps that ask
   only for name, email and picture, as HookLab does.
3. **Data Access**: `openid`, `userinfo.email` and `userinfo.profile`. Don't add
   others; they can require a long review.
4. **Clients > Create client > Web application**:
   - Authorized JavaScript origins: `https://hooklab-ai.vercel.app`, and
     `http://localhost:5173` for your test client.
   - Authorized redirect URIs: the callback address shown on Supabase's Google
     page, `https://your-project-ref.supabase.co/auth/v1/callback`. This is
     Supabase's address, not the site's.
5. In Supabase, **Authentication > Providers > Google**: switch it on and paste
   the client ID and secret. The secret goes there only, never into Vercel or the
   repository.

Google's screen shows `your-project-ref.supabase.co` until you add a custom domain
to Supabase (paid) and have your branding verified.

## 8. Before opening sign-up

- Set `VITE_CONTACT_EMAIL` in Vercel. The privacy page and Settings tell people to
  write there to have their account removed, because the app has no button for it
  yet. To remove someone: **Authentication > Users > Delete user**. The database
  deletes their rows with it. Delete their folder in the `avatars` bucket as well. The
  database refuses while they have a running subscription (cancel it in Razorpay first)
  or own a team with other people in it (they hand it over or delete it first).
- Read `/privacy` and `/terms`. They now describe accounts, and are drafts.
- Check what your Supabase plan includes. Free projects are paused when nobody
  uses them for a while, and have no automatic backups to restore from.

## 9. Check it with real accounts

Use two email addresses, **A** and **B**, and two different browsers.

- [ ] As a guest, make hooks and save two. Then sign up as A.
- [ ] The confirmation email arrives, and its link works on another device.
- [ ] Setup opens, survives a reload halfway, and ends on the dashboard.
- [ ] The dashboard offers to import the two hooks. Import them; they appear once.
- [ ] Create a project, open Hook Studio from it, save a hook and choose it as
      final. Reload: all of it is still there.
- [ ] Sign in as A in the second browser: the same project is there.
- [ ] Sign out and sign in as B in the first browser: nothing of A's shows, and
      A's project address says it can't be found.
- [ ] Ask for a password reset, use the link, sign in with the new password.
- [ ] Sign in with Google, if you set it up. Press Cancel once, too.
- [ ] Upload a profile picture and remove it.
- [ ] In Supabase, **Advisors > Security** shows no errors.

## If something goes wrong

| What you see                                          | Likely cause                                                                                              |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| The sign-in page says accounts aren't open here       | A variable is missing or misspelled, or you haven't redeployed. The page names the problem in development |
| An email link opens the home page                     | `…/auth/callback` or `…/reset-password` isn't in Redirect URLs, letter for letter                         |
| "Open the link in the browser where you asked for it" | The standard email templates are still in use (step 6)                                                    |
| No email arrives                                      | The built-in email is still in use, or its hourly limit is reached (step 6)                               |
| Google says `redirect_uri_mismatch`                   | The Supabase callback address is missing in Google's client (step 7)                                      |
| "The site's database isn't set up"                    | The migrations haven't run on this project (step 2)                                                       |
| Everything worked, now nobody can sign in             | A free project may have been paused. Open the Supabase dashboard                                          |
