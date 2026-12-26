# Phase 8: your setup guide

Everything that is left needs your accounts, your money or your decisions. This guide
lists it in the order to do it. Work from top to bottom; each part says what it needs.

**New to this? Start with [your checklist](PHASE_8_OWNER_CHECKLIST.md).** It explains each
step from 8B to 8L: why, where, which values, and what can wait. It sends you here for the
long lists.

**Nothing here has been tried against a real service.** The code was tested on one
computer with stand-ins for Supabase, Razorpay, email and the AI. That is why most steps
end with something to check. Tick a box only after you have seen it happen.

Three marks show what a step needs from you:

- **Decide:** a business choice nobody else can make.
- **Account:** you sign in somewhere or create a key.
- **Look:** a real service or a real device has to prove that it works.

## The order

| Part                                                   | Needed for                       |
| ------------------------------------------------------ | -------------------------------- |
| [1. Decide](#1-decide)                                 | everything                       |
| [2. Domain and hosting](#2-domain-and-hosting)         | sign-up emails, selling          |
| [3. The test site](#3-the-test-site)                   | finding mistakes before visitors |
| [4. Walk through it](#4-walk-through-the-test-site)    | launch                           |
| [5. Payments in test mode](#5-payments-in-test-mode)   | selling Pro                      |
| [6. The live site](#6-the-live-site)                   | launch                           |
| [7. Real payments](#7-real-payments)                   | selling Pro                      |
| [8. Optional parts](#8-optional-parts)                 | nothing else waits for them      |
| [9. Backups and going back](#9-backups-and-going-back) | read before part 6               |
| [10. When something breaks](#10-when-something-breaks) | when you need it                 |
| [11. All settings](#11-all-settings)                   | looking something up             |

You can launch without parts 5, 7 and 8. The site then says that Pro isn't open, hides
what isn't set up, and everything else works.

At any time, `npm run setup:check` lists what is set in `.env.local` and what is missing,
by name. It never prints a value and contacts nobody.

## 1. Decide

- [ ] **Decide:** the name and the domain. Everything is still called HookLab. If you want
      ContentSaathi, choose before you verify a domain for email, or you will do that twice.
- [ ] **Decide:** the address where people can write to you. It goes on the privacy and
      terms pages, and it is how people ask for their account to be deleted.
- [ ] **Decide:** do you sell Pro now? If so: the price a month, a year, or only one of
      them; whether it includes tax; and what a refund looks like. The terms page only says
      "contact us about a refund".
- [ ] **Decide:** are the daily limits right? They are in `src/types/plans.ts` and are a
      guess at what the AI may cost you, not a calculation.
- [ ] **Decide:** what does a team cost? Nothing for now: teams and brand deals are free, Pro
      belongs to a person, and everyone uses their own daily limit in a team too.
- [ ] **Decide:** have a lawyer read `/privacy` and `/terms`. They describe what the
      software does, and are drafts. They also have to name the companies you end up using:
      Vercel, Supabase, Upstash, Google, and Razorpay and Resend if you turn those on.

## 2. Domain and hosting

- [ ] **Account:** buy the domain and add it in Vercel under **Settings > Domains**. A
      `vercel.app` address can't send email, and without email nobody outside your own
      Supabase team can sign up. Keep the old address open for some weeks: what a guest
      saved is in their browser, separately for each address.
- [ ] Replace `https://hooklab-ai.vercel.app` in `src/config/site.ts`, `index.html` and
      `public/robots.txt`, then run `npm run check`.
- [ ] **Account:** move the Vercel project to a paid plan before you earn money with it.
      The free plan is for "personal or non-commercial use" (Vercel's terms, section 4). It
      also allows 12 server functions for each deployment, one for every file in `api/`.
      HookLab has exactly 12, so one more file there needs the paid plan.
- [ ] **Account:** connect the Google project of the live key to a billing account, and set a
      spending limit in [AI Studio](https://aistudio.google.com/spend). On the free tier
      Google may use what is sent to improve its products and people may read it; creators
      send unpublished scripts. For visitors in the EU, the UK and Switzerland Google allows
      only the paid tier. Then set `DAILY_REQUEST_BUDGET` below your Google limit.
- [ ] **Account:** check that Vercel has the settings the site runs on today:
      `GEMINI_API_KEY`, and the pair for Upstash Redis. `/api/health` on the live site
      answers `{"ok":true,"ai":true,"limits":true}` when both work.

## 3. The test site

You need a second, separate set of everything, so that a mistake can't reach a visitor.
On Vercel that is a preview: the address you get when you push a branch other than
`master`.

**Supabase** (needs: nothing). Follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

- [ ] **Account:** create two projects, one to test and one for the live site, each in an
      organization of its own: a paid plan counts for a whole organization. The steps here
      are for the test project.
- [ ] Run every file in `supabase/migrations/`, in the order of their names (step 2 there).
      They create the tables, the access rules and the picture storage.
- [ ] Storage shows one bucket, `avatars`, marked private (step 3).
- [ ] Set the addresses people come back to after an email or Google (step 4):
      `<preview address>/auth/callback` and `<preview address>/reset-password`.
- [ ] **Look:** Advisors > Security shows no errors.

**Vercel** (needs: the Supabase project). Under **Settings > Environment Variables**, for
**Preview** only:

- [ ] `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` of the test project. What
      `.env.local` on your computer has for Supabase is example text under an older name
      (`VITE_SUPABASE_ANON_KEY`). It opens nothing, so there is nothing to copy from there.
- [ ] `GEMINI_API_KEY`, `VITE_CONTACT_EMAIL`, and `LICENSE_SECRET` made with
      `npm run license -- --new-secret`. Use another secret than on the live site. Take the
      Google key from a second Google project: keys of one project share one limit, so
      tests would use up what visitors have.
- [ ] Upstash can wait. Without it a preview counts in memory, and the counts reset. If the
      live Upstash settings are switched on for Preview too, take them away there: the test
      site would count into the live numbers.
- [ ] Previews ask for a Vercel login by default. Emails, a second person and Razorpay
      can't pass that. Under **Settings > Deployment Protection**, switch **Vercel
      Authentication** off while you test. If you leave it on, Razorpay's webhook still
      gets through with `?x-vercel-protection-bypass=<secret>` behind its address; the
      secret comes from "Protection Bypass for Automation" on the same page.
- [ ] Push the branch `feature/hooklab-saas-phases-2-7`, not `master`: that would put it
      live. The work is committed, but until the push it exists only on your computer.
- [ ] Copy the address of the **branch** from the deployment's page in Vercel. It stays the
      same with every later push. Enter it in Supabase as the test project's Site URL, and
      with the two return addresses.

**Email** (needs: the domain). For a test with your own two addresses you can skip this
if both belong to members of your Supabase team. The built-in email reaches only them,
at most 2 an hour.

- [ ] **Account:** at Resend or another email service, add the domain, copy its DNS
      records to where you bought the domain, and wait until it says "verified".
- [ ] In Supabase, enter it under **Authentication > Emails > SMTP Settings**, raise the
      hourly limit, and paste the two email texts from step 6 of the Supabase guide.
- [ ] Mind the free amounts. Resend's free plan sends 100 emails a day. On the day
      you announce the site, that is 100 sign-ups at most. With your own service, Supabase
      starts at 30 an hour until you raise it.
- [ ] Leave click tracking off at the email service, and CAPTCHA off in Supabase. The first
      breaks the links; for the second the sign-up form has no field yet, so nobody could
      sign up.

## 4. Walk through the test site

Use two email addresses, **A** and **B**, two browsers, and one phone. Write down whatever
surprises you.

**Accounts**

- [ ] As a guest, make hooks, save two, write a script. Then sign up as A. The email
      arrives, and its link also works on the phone.
- [ ] Setup opens, survives a reload halfway, and ends on Home.
- [ ] Home offers to bring along what you made as a guest. Say yes: it is there once. Say
      yes again after a reload: still once.
- [ ] Create a project, choose a final hook, write its script, and plan a filming day.
      Sign in as A on the phone: all of it is there.
- [ ] Sign out, sign in as B in the same browser. Nothing of A's shows. Paste the address
      of A's project: it can't be found.
- [ ] Ask for a new password, use the link, sign in with it.
- [ ] Upload a picture, and remove it.
- [ ] Settings > Download everything: the file holds A's work and nothing of B's.

**Teams**

- [ ] As A, start a team from the switch at the top of the sidebar, and invite B as editor.
      If team emails aren't set up, copy the link and send it yourself.
- [ ] Open the link with another account: it is refused. Open it as B: B is in.
- [ ] A's own projects don't show for B. Open one, choose "Share with a team" and copy it:
      now B sees the copy, and A still has the original.
- [ ] A's list of projects shows only A's own ones until A changes to the team at the top.
      If the team's projects show among them, the version label the site sends doesn't reach
      the database (see [ARCHITECTURE.md](ARCHITECTURE.md), Teams).
- [ ] As B, write a script and ask for a review. As A, approve it. Change one word: the page
      says that it has changed since then.
- [ ] As A, make a client link for that script. Open it on the phone without signing in:
      only that script is there. Comment, approve, then turn the link off and reload: it
      has ended.
- [ ] Make B a viewer: B can read and comment, not write. Remove B: the team is gone for B
      at once, and B's own work is untouched.

**Brand deals**

- [ ] In the team, as A, add a deal with a brief, a fee, a deliverable and a payment. B, as
      editor, sees the deal and "Only admins and the owner of this team see fees and
      payments."
- [ ] Mark the payment as paid. The totals follow, one for each currency.
- [ ] Tick three fields of the media kit. Print or save it as a PDF **on a phone**, and open
      the HTML file on another device: only the three fields are in it.
- [ ] Copy the address of the deal and open it with an account outside the team: "Deal not
      found".

**With the real AI** (this uses your real allowance)

- [ ] **Look:** in English, Hinglish and Hindi, once each: ideas, hooks, a script, shot
      ideas, a question in Ask, and texts for all platforms. Is the language what a
      creator would say aloud? Is any price, number or experience invented?
- [ ] With a Pro key (`npm run license -- --days 31`): Create my week, My Voice, and new
      ideas after importing results.

**With real files and devices**

- [ ] **Look:** import one real export each from YouTube Studio, Instagram and TikTok under
      Library > Results. The column names HookLab knows were written from memory. Where one
      isn't recognised, pick the column by hand; to have it recognised next time, add it to
      `headings` in `src/utils/resultsFile.ts`.
- [ ] **Look:** film a short script with the phone. Does the teleprompter keep the screen
      on, can you read it at arm's length, does a Bluetooth remote work, and does a video
      from the camera roll open as background?
- [ ] **Look:** download the calendar file from Plan and import it into Google, Apple and
      Outlook calendars. Move one video and import again: it moves and isn't there twice.

## 5. Payments in test mode

Needs: accounts on the test site. No money moves here. HookLab's Razorpay code follows
their documentation of December 2026.

**Set up**

1. **Account:** open the Razorpay dashboard in test mode and check that Subscriptions is
   switched on for you, under Payment Products. Razorpay may have to do that. It needs
   "Flash checkout" under **Account & Settings > Checkout Features**.
2. Under **Subscriptions > Plans**, create a plan for every 1 month and one for every 1
   year. A plan can't be changed or deleted later; a new price is a new plan.
3. Under **Account & Settings > Websites & API keys**, create a test key. The secret can be
   saved only at that moment.
4. Under **Account & Settings > Webhooks**, add
   `https://<preview address>/api/billing-webhook` with a long random secret, your email
   for alerts, and these events: all that start with `subscription.`, and
   `refund.processed`. In test mode the code Razorpay asks for is `754081`.
5. In Vercel, for **Preview** only, set the names below and redeploy.
6. With the same settings in `.env.local`, `npm run billing:check` names what is missing.

| Name                                              | Value                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| `SUPABASE_SECRET_KEY`                             | Supabase > API Keys > Secret keys. Server only, never with `VITE_` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`          | from step 3                                                        |
| `RAZORPAY_WEBHOOK_SECRET`                         | the secret you chose in step 4                                     |
| `RAZORPAY_PLAN_MONTHLY`, `RAZORPAY_PLAN_YEARLY`   | the ids from step 2, `plan_…`; one is enough                       |
| `BILLING_MONTHLY_AMOUNT`, `BILLING_YEARLY_AMOUNT` | the same prices in paise: 100 is one rupee                         |
| `BILLING_CURRENCY`, `BILLING_GRACE_DAYS`          | optional: `INR`, and 3 days of Pro after a failed renewal (0–14)   |

**Try it.** Razorpay's test cards include Visa `4718 6091 0820 4366` and Mastercard
`5104 0155 5555 5558`, with any CVV and a date in the future. To charge a subscription now,
use **Charge this now** on its page in Razorpay, and choose success or failure.

| Done | Do                                                          | Expect                                                      |
| ---- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| [ ]  | Sign in, Settings > Plan and usage, Get Pro, close the page | "Waiting for your payment", still the free plan             |
| [ ]  | Open the payment page again and pay with a test card        | "Pro is active" within a minute; the payment is in the list |
| [ ]  | Look at the other account                                   | Free plan, no payments                                      |
| [ ]  | In Razorpay: charge the subscription now, as a success      | A second payment, Pro lasts one period longer               |
| [ ]  | Charge it as a failure                                      | "The last payment didn't go through", Pro stays for now     |
| [ ]  | Fail it four times                                          | Pro stops after the days of grace                           |
| [ ]  | Give a payment back in full                                 | Pro ends                                                    |
| [ ]  | Cancel in HookLab                                           | "Pro ends on …"; cancelled at Razorpay too                  |
| [ ]  | Change one character of the webhook secret in Vercel        | The delivery fails with 401 in Razorpay's list. Put it back |

## 6. The live site

Needs: parts 1 to 4, and [backups](#9-backups-and-going-back).

The order matters. **The database comes before the code:** with new code on an old
database, projects and scripts don't load for anyone who is signed in. If accounts already run on the live site, run
only the migration files that are new there.

1. [ ] Set up the live Supabase project as in part 3, with the real domain: migrations,
       return addresses, email service, email texts. Leave out every `localhost` and
       preview address.
2. [ ] Create one account there by hand and delete it again, to see that emails arrive.
3. [ ] In Vercel, for **Production** only, set the required names from
       [part 11](#11-all-settings). Use new secrets, never those of the test site.
4. [ ] Push to `master`. Both jobs under GitHub's **Actions** have to be green.
5. [ ] Open these addresses directly, because the routing can't be tested on a computer:
       `/`, `/for/travel`, `/app`, `/app/create`, `/login`, `/dashboard`,
       `/privacy`, a shared link, and an address that doesn't exist.
6. [ ] `/api/health` answers `"ok":true`. Point an uptime monitor at it.
7. [ ] Repeat the **Accounts** list of part 4 once with new addresses, then delete them.
8. [ ] Ask five creators to make one real video each, most of them on a phone, before you
       announce anything.

In the first days, look at `npm run stats` and at Vercel's logs for `[HookLab]`. Neither
holds scripts or hooks.

## 7. Real payments

Needs: part 5 without surprises, and Razorpay's approval of you and your site. Individuals
can apply, with a PAN and a bank account. Razorpay looks for pages about you, contact,
prices, terms, privacy and refunds. **HookLab has only terms and privacy**; the other four
have to be written once you have decided prices and refunds.

1. [ ] **Account:** in Razorpay's live mode, create the plans, the key and the webhook
       again, with the real address of the site.
2. [ ] In Vercel, for **Production** only, set the names from part 5 with the live values
       and the secret key of the live Supabase project. Test keys are refused there.
3. [ ] Set `ALLOW_LIVE_PAYMENTS` to `true` and redeploy. From here on, money moves.
4. [ ] **Look:** buy it yourself, cancel it, and give the money back. Check that all three
       show in HookLab.

`VITE_PRO_CHECKOUT_URL` and `VITE_PRO_PRICE` are the older way: a plain payment link,
after which you send a Pro key by hand. Leave both empty once subscriptions work. Keys
you have already sent keep working.

## 8. Optional parts

### Google sign-in

Step 7 of [SUPABASE_SETUP.md](SUPABASE_SETUP.md). The button only appears once Google is
switched on in Supabase. The address Google asks for is Supabase's,
`https://<project>.supabase.co/auth/v1/callback`, and the client secret goes into
Supabase and nowhere else. Check it once with Cancel and once with an account.

### Emails for team invitations (Resend)

Without this, whoever invites gets the link to copy and send, and the page says so.
Needs a verified domain at Resend. This is separate from Supabase's sign-up emails, even
if you use the same Resend account for both; they share its daily amount.

| Name             | Value                                       |
| ---------------- | ------------------------------------------- |
| `MAIL_PROVIDER`  | `resend`                                    |
| `RESEND_API_KEY` | a key that may only send                    |
| `MAIL_FROM`      | `HookLab <team@your-domain.com>`            |
| `MAIL_SITE_URL`  | `https://` and the domain, nothing after it |

Use another `MAIL_SITE_URL` for Preview than for Production, or test invitations lead to
the live site. With one of the four missing or wrong, no email is sent and the page offers
the link; `npm run setup:check` says which.

**Look:** invite your second address. The email arrives and isn't in spam. Its link works on
a phone where nobody is signed in, and still after signing up there. Vercel's logs don't
show the long code at the end of the link.

### Let HookLab read web pages

Without this, creators paste text from a source themselves, and the form says so.

| Name                      | Value                                                            |
| ------------------------- | ---------------------------------------------------------------- |
| `RESEARCH_READER_ENABLED` | `true`                                                           |
| `RESEARCH_SIGNING_SECRET` | a new secret of 32 characters or more: `openssl rand -base64 32` |
| `RESEARCH_USER_AGENT`     | optional: a name and an address where other sites can reach you  |

Check with real sites: a news page is read; a page behind a login says to paste the text;
`https://localhost` is refused. Each reading counts as one question in Ask. A new secret
makes earlier readings "Not confirmed".

**Decide:** HookLab opens one page because a person asked for it, and doesn't look at
`robots.txt`. Is that right for you?

### Claude instead of Gemini

Set `AI_PROVIDER` to `claude` and `ANTHROPIC_API_KEY`. With one missing, the site stays on
Gemini. Try it on the test site first and compare the two in Hinglish; nobody has yet.

### Pro waitlist

`PRO_WAITLIST_ENABLED` set to `true` collects email addresses in Upstash.
`npm run waitlist` lists them. Mention it on the privacy page if you keep it.

## 9. Backups and going back

**Before the live site has accounts,** decide how you would get lost data back.

- Supabase's free plan makes no backups you can restore. The paid plan keeps one a day for
  7 days, under **Database > Backups**. Take it before you invite people.
- A copy by hand is `npx supabase db dump --remote -f backup.sql`, and again with
  `--data-only`. It needs Docker on your computer, and it **leaves out the sign-in
  accounts**. Use it next to the real backups, not instead of them.
- No backup includes the profile pictures.
- [ ] **Look:** once, before launch, restore a backup into a new project and sign in there.
      A backup nobody has restored is only a hope.

**If a new version is bad**

1. In Vercel, open the last good deployment and choose **Instant Rollback**. On the free
   plan only the one directly before can be chosen.
2. Settings aren't rolled back. If a setting was the cause, change it and redeploy.
3. Leave the database as it is. The migration files only add things. The version from
   before this work was tried on the new database, and its own tests pass there. It doesn't
   know teams and simply doesn't get their work to see, and everything is there again once
   you are back on the new version. Its Pro page knows no subscriptions: while it runs,
   people who subscribed are on the free limits.
4. Once it is fixed, push, and **promote** the new deployment by hand. After a rollback
   Vercel stops putting new versions live until you do.

**If data is damaged,** first stop what damages it: roll back, or remove
`VITE_SUPABASE_URL` and redeploy, which closes accounts and leaves the site open for
guests. Restore into a **new** project and compare. Restoring over the live project
throws away everything since the backup.

**If a secret gets out**

| Secret                      | Do                                                                                           |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| `SUPABASE_SECRET_KEY`       | Create a new one in Supabase, set it, redeploy, then delete the old one. It opens everything |
| `RAZORPAY_KEY_SECRET`       | Create a new key in Razorpay, set both values, redeploy                                      |
| `RAZORPAY_WEBHOOK_SECRET`   | Put the old one in `RAZORPAY_WEBHOOK_SECRET_PREVIOUS` for a day and the new one in its place |
| `LICENSE_SECRET`            | Set a new one. **Every Pro key you sent stops working**, so have new ones ready              |
| `RESEARCH_SIGNING_SECRET`   | Set a new one. Pages read earlier show as "Not confirmed"                                    |
| AI, Upstash, Resend keys    | Create a new one at the service, set it, redeploy, delete the old one                        |
| The Supabase **public** key | Nothing: it is meant to be public                                                            |

## 10. When something breaks

Sign-in and email problems are listed at the end of
[SUPABASE_SETUP.md](SUPABASE_SETUP.md).

| What you see                                                  | Do                                                                                                                                                                                                                                          |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "The site's database isn't set up", or errors after an update | A migration file is missing on this project                                                                                                                                                                                                 |
| A new setting does nothing                                    | Redeploy. Settings only reach new deployments                                                                                                                                                                                               |
| Every AI request says the site is busy                        | The day's budget is used up (`DAILY_REQUEST_BUDGET`), or Google's limit is reached. `/api/health` tells whether the key and Upstash are there                                                                                               |
| Pro doesn't start after a payment                             | "Check again" on the plan page asks Razorpay directly. Then look at the webhook's deliveries in Razorpay and at Vercel's logs                                                                                                               |
| Razorpay emails that the webhook is off                       | It does that after 24 hours of failures. Fix the cause, switch it on, and send the missed events again from the dashboard                                                                                                                   |
| A payment says "Being checked: contact us"                    | Its amount or plan wasn't the one agreed. Nothing was given for it: refund it, or make up for it with a Pro key                                                                                                                             |
| You need to stop selling at once                              | Remove `ALLOW_LIVE_PAYMENTS` and redeploy. Nobody can subscribe or cancel in HookLab then. Subscriptions that run go on at Razorpay; cancel them there                                                                                      |
| Someone asks you to delete their account                      | Check that they write from its address. Cancel their subscription in Razorpay, delete their folder in the `avatars` bucket, then **Authentication > Users > Delete user**. If they own a team, they have to hand it over or delete it first |

## 11. All settings

Set them in Vercel under **Settings > Environment Variables**, once for Preview with test
values and once for Production. `.env.example` explains each one. Whatever starts with
`VITE_` can be read by every visitor, so no secret may go there.

| Name                                                                        | Needed for            | Secret |
| --------------------------------------------------------------------------- | --------------------- | ------ |
| `GEMINI_API_KEY`                                                            | **launch**            | yes    |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` or `KV_REST_API_*`     | **launch**            | yes    |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`                        | **launch**            | no     |
| `VITE_CONTACT_EMAIL`                                                        | **launch**            | no     |
| `DAILY_REQUEST_BUDGET`                                                      | a cap on AI requests  | no     |
| `LICENSE_SECRET`, `REVOKED_LICENSE_IDS`                                     | Pro keys              | yes    |
| the names in part 5, and `ALLOW_LIVE_PAYMENTS`                              | selling Pro           | yes    |
| `MAIL_PROVIDER`, `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_SITE_URL`             | team emails           | yes    |
| `RESEARCH_READER_ENABLED`, `RESEARCH_SIGNING_SECRET`, `RESEARCH_USER_AGENT` | reading pages         | yes    |
| `PRO_WAITLIST_ENABLED`                                                      | the waitlist          | no     |
| `AI_PROVIDER`, `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`, `GEMINI_MODEL`          | another AI model      | yes    |
| `VITE_PRO_CHECKOUT_URL`, `VITE_PRO_PRICE`                                   | the older way to sell | no     |

Where addresses are needed:

| Service                 | Address                                            |
| ----------------------- | -------------------------------------------------- |
| Supabase, redirect URLs | `<site>/auth/callback` and `<site>/reset-password` |
| Google, redirect URI    | `https://<project>.supabase.co/auth/v1/callback`   |
| Razorpay, webhook       | `<site>/api/billing-webhook`                       |
| Uptime monitor          | `<site>/api/health`                                |
