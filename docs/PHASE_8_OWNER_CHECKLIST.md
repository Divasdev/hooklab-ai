# Phase 8: your checklist

HookLab is built and tested on one computer. What is left needs your accounts, your money
or your decisions. This list takes you through it from 8B to 8L, one step at a time.

Do it together with Claude: write "8B", Claude explains the next step, you do it, and Claude
checks it with you. Nothing is sent, published or paid for before you say yes.

Longer lists, such as everything to try on the test site, are in
[PHASE_8_SETUP.md](PHASE_8_SETUP.md). This page links to them where you need them.

The facts about Vercel, Supabase, Upstash, Google, Razorpay and Resend were read in their
own documentation in December 2026. Prices and menus change, so trust the page you see
over this one.

## Two rules for every step

1. **Never paste a secret into the chat with Claude**, a screenshot or a file that git keeps. Secrets
   go into the service's own page, into Vercel, or into `.env.local` on your computer.
2. **Test and live are separate.** Two Supabase projects, two sets of keys. A mistake
   on the test site then can't reach a visitor.

## What you need, and what can wait

| Step                                                     | For launch?                       |
| -------------------------------------------------------- | --------------------------------- |
| [8B Decisions](#8b-product-and-business-decisions)       | **required**                      |
| [8C Domain and name](#8c-domain-and-branding)            | **required** for sign-up emails   |
| [8D Supabase](#8d-supabase-configuration)                | **required** for accounts         |
| [8E Sign-in and email](#8e-authentication-and-email)     | **required**; Google can wait     |
| [8F AI and Redis](#8f-ai-providers-and-redis)            | **required**, mostly done         |
| [8G Test site](#8g-vercel-preview-deployment)            | **required**                      |
| [8H Real tests](#8h-real-integration-testing)            | **required**                      |
| [8I Selling Pro](#8i-razorpay-sandbox-and-subscriptions) | can wait                          |
| [8J Extras](#8j-optional-integrations)                   | can wait                          |
| [8K Going live](#8k-production-deployment)               | **required**                      |
| [8L After launch](#8l-launch-and-monitoring)             | **required**: backups, monitoring |

**Good to leave until after launch:** selling Pro, Google sign-in, emails for team
invitations (whoever invites gets a link to send), reading web pages, Claude as a second
AI, and the waitlist. Without them the site hides the part or says plainly that it isn't
open. A smaller launch also means less that can go wrong on the first day.

## What it costs

| Service      | Start with                             | You pay when                                                                            |
| ------------ | -------------------------------------- | --------------------------------------------------------------------------------------- |
| Domain       | –                                      | from the start, once a year                                                             |
| Google AI    | whatever is used                       | from the start; set a spending limit                                                    |
| Supabase     | free, for the test project             | the live project needs backups: Pro, from $25 a month                                   |
| Vercel       | free, for personal, non-commercial use | you run it as a business: Pro, $20 a month                                              |
| Upstash      | free, 500,000 commands a month         | you pass that                                                                           |
| Resend       | free, 3,000 emails a month, 100 a day  | more than 100 emails are needed in a day                                                |
| Razorpay     | –                                      | each payment: 2% plus 18% GST on that fee; more for subscriptions, see their price page |
| Google login | free                                   | never                                                                                   |

---

## 8B. Product and business decisions

**Required.** Comes first, because the domain, the emails and the legal pages follow it.

**What you need to do:** answer the questions below. Nothing is set up yet.

**Why it is needed:** a new name after the domain, the email service and Google sign-in are
set up means doing all three again.

**Website to open:** none. To see whether a name is free: a domain shop, Instagram,
YouTube, and India's trade mark search at <https://tmrsearch.ipindia.gov.in/tmrpublicsearch/>.

**Steps**

- [ ] **The name and domain.** HookLab, or ContentSaathi? Suggestion: ContentSaathi. The
      app now covers a creator's whole week and not only hooks, and Indian creators are
      your first audience. Check that the exact spelling is free as a domain and on
      Instagram and YouTube before you decide.
- [ ] **The contact address** on the privacy and terms pages. People also write there to
      have their account deleted. Use one you read every day.
- [ ] **Sell Pro at launch?** Suggestion: no. Launch free, watch five creators use it for
      a week, then decide the price. Everything for selling stays ready.
- [ ] **If you do sell:** the price for a month and a year, whether tax is included, and
      your refund rule. Razorpay wants to see that rule on the site.
- [ ] **The daily free limits:** 3 sets of ideas, 3 sets of hooks, 2 scripts, 5 rewrites and
      15 questions. They are a guess, not a calculation of what the AI costs you.
- [ ] **What teams cost.** Now they are free, and so are brand deals. Suggestion: leave it
      until two agencies use them every week.
- [ ] **Someone to read `/privacy` and `/terms`.** They are drafts that describe what the
      software does. A lawyer should read them before you take money.

**Values to obtain:** your answers. Only the contact address becomes a setting:

| Value           | Setting              | Where it belongs               |
| --------------- | -------------------- | ------------------------------ |
| Contact address | `VITE_CONTACT_EMAIL` | Vercel, Preview and Production |

**What Claude can do for you:** change the name in all texts, pictures and emails; write
drafts of the pages for prices, refunds, contact and "about us"; change the daily limits.

**What needs you:** all the answers, and buying anything.

**It worked if:** you can say the name, the address and "Pro now" or "Pro later" without
hesitating.

**Common mistakes:** choosing a name before checking its spelling as a domain; printing a
price somewhere before the refund rule exists.

---

## 8C. Domain and branding

**Required** for sign-up. Needs 8B.

**What you need to do:** buy the domain and connect it to the Vercel project.

**Why it is needed:** nobody can send email from a `vercel.app` address. Without your own
domain, sign-up emails reach only members of your own Supabase team.

**Website to open:** a domain shop, then <https://vercel.com/dashboard>, your project,
**Settings > Domains**.

**Steps**

- [ ] Buy the domain. Switch on automatic renewal and two-step sign-in at the shop.
- [ ] In Vercel, add the domain, once as `your-domain.com` and once with `www`.
- [ ] Vercel shows one record for each: type **A** for the plain domain, type **CNAME** for
      `www`. Copy them exactly into the DNS page of your domain shop.
- [ ] Wait until Vercel stops showing a warning. Usually this is quick; it can take a day.
- [ ] Tell Claude the domain, to have it changed in the code.

The new address then shows today's live site. That is fine: the new version comes in 8K.

**Values to obtain:** the domain. It isn't a secret and isn't a setting. It belongs in
`src/config/site.ts`, `index.html` and `public/robots.txt`; Claude changes them.

**What Claude can do for you:** the change in the code, the new name everywhere, new
share pictures, and a check from here whether the records have arrived.

**What needs you:** buying the domain, and signing in to the shop and to Vercel.

**It worked if:** `https://your-domain.com` opens the site and the browser shows no warning.

**Common mistakes**

- Sending the old address on to the new one straight away. A guest's saved work is in their
  browser, **separately for each address**. On the new one they start empty. Leave the old
  address open for some weeks, and tell people to use **Save a backup** there and
  **Load a backup** on the new one.
- Leaving an old A record from the domain shop's "parking page" next to the new one.

---

## 8D. Supabase configuration

**Required** for accounts. The test project can be made before the domain is ready.

**What you need to do:** create two projects, one to test and one for the live site. For now
only the test project gets filled.

**Why it is needed:** Supabase keeps accounts, projects, scripts and pictures. Without it
HookLab still works, but only for guests.

**Website to open:** <https://supabase.com/dashboard>

**Steps**

- [ ] Sign up and switch on two-step sign-in. Whoever gets into this account can read
      everything your users save.
- [ ] Make **two organizations**, one for testing and one for the live site. Supabase sells its
      plans to a whole organization. In one shared organization you would later pay for the
      test project too.
- [ ] In the test organization, **New project**, named like `hooklab-test`. Region: Mumbai, if your creators are in
      India. It can't be changed later.
- [ ] Save the database password in a password manager. The site never needs it.
- [ ] Create the tables, one of two ways:
  - **With Claude (easier).** In your own terminal, in the project's folder, run
    `npx supabase login` and `npx supabase link`, and choose the **test** project. If it asks
    for the database password, type it there. Then say "set up the test database".
  - **By hand.** Run the twelve files in `supabase/migrations/` in the **SQL Editor**, in the
    order of their names. [SUPABASE_SETUP.md](SUPABASE_SETUP.md) lists them.
- [ ] **Storage** shows one bucket, `avatars`, marked private.
- [ ] **Advisors > Security** shows no errors.
- [ ] Copy the two public values below. The secret key is only needed in 8I.
- [ ] Create the live project in the other organization, now or in 8K, and leave it empty.

**Values to obtain**

| Value           | Where to find it             | Setting                         | Where it belongs                        |
| --------------- | ---------------------------- | ------------------------------- | --------------------------------------- |
| Project address | the **Connect** button       | `VITE_SUPABASE_URL`             | Vercel: Preview (test project)          |
| Publishable key | **Settings > API Keys**      | `VITE_SUPABASE_PUBLISHABLE_KEY` | the same                                |
| Secret key      | the same page, "Secret keys" | `SUPABASE_SECRET_KEY`           | Vercel, only for 8I. Never with `VITE_` |

`.env.local` on your computer holds only example text for Supabase, under an old name. You
can leave it: `npm run dev:local` doesn't need it.

**What Claude can do for you:** run all twelve files after you signed in and said yes,
compare the tables and access rules with what the app expects, read the security advisor's
list with you.

**What needs you:** the account, its password, choosing the region, and your yes before
anything touches the database.

**It worked if:** **Table Editor** shows 35 tables and none is marked as unrestricted.

**Common mistakes**

- Running the files in a project that already has tables from something else.
- Copying the key that starts with `sb_secret_`. The one for the site starts with
  `sb_publishable_`.
- Using the old `anon` key. Supabase retires those early in 2027.
- Making a third free project. The free plan has two, and pauses one after a week without
  use. A paused project looks like "nobody can sign in".

---

## 8E. Authentication and email

**Required**; the Google part is optional. Needs 8C and 8D.

**What you need to do:** connect an email service to Supabase, and tell Supabase which
addresses people may come back to.

**Why it is needed:** Supabase's own email is for trying out. It sends 2 messages an hour,
and only to members of your Supabase team.

**Website to open:** <https://resend.com/domains>, your domain shop, and in Supabase the
section **Authentication**.

**Steps: the email service**

- [ ] Create a Resend account and add a part of your domain, such as `mail.your-domain.com`.
- [ ] Copy the records Resend shows into your domain shop, and wait for "verified". Then add
      the DMARC record Resend suggests.
- [ ] Leave click tracking off. It rewrites links, and sign-in links break.
- [ ] **API Keys > Create**: permission "Sending access", limited to this one domain.
- [ ] In Supabase, **Authentication > Emails > SMTP Settings**: host `smtp.resend.com`, port
      `465`, user `resend`, password: the API key. Sender: an address on your verified
      domain.
- [ ] **Authentication > Rate Limits**: raise emails per hour from 30 to what you expect.
- [ ] Paste the two email texts from step 6 of [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

**Steps: sign-in**

- [ ] In the settings of the **Email** provider: email on, **Confirm email** on, shortest
      password 8 characters. That is what the sign-up form says, so don't demand more.
- [ ] **URL Configuration**: the Site URL, and as Redirect URLs `<site>/auth/callback` and
      `<site>/reset-password`. For the test project you get the address in 8G, so you come
      back for this.

**Steps: Google (optional, can wait)**

- [ ] Step 7 of [SUPABASE_SETUP.md](SUPABASE_SETUP.md). The button appears by itself once
      Google is switched on in Supabase.

**Values to obtain:** none of them goes into Vercel or the code.

| Value                    | Where it belongs                         |
| ------------------------ | ---------------------------------------- |
| Resend API key           | Supabase, SMTP Settings, as the password |
| Google client id, secret | Supabase, on the Google provider's page  |

**What Claude can do for you:** check the email records from here, prepare the texts for
your name, find the cause when a link leads to the wrong page.

**What needs you:** the accounts, the DNS page, pasting the keys, opening the emails.

**It worked if:** someone who isn't in your Supabase team signs up, gets the email outside
the spam folder, and the link works on a phone although they signed up on a computer.

**Common mistakes**

- Switching on CAPTCHA in Supabase. HookLab's sign-up form has none yet, so nobody could
  sign up. If bots become a problem, ask Claude to build it in first.
- Leaving out `/auth/callback` in the Redirect URLs. The link then opens the home page.
- Leaving the standard email texts. Their links work only in the browser where they were
  asked for.
- Announcing the site with Resend's free plan. 100 emails a day are 100 sign-ups at most.

---

## 8F. AI providers and Redis

**Required.** On the live site both already work; two things about Google are open.

**What you need to do:** switch Google's AI to paid use with a spending limit, and make a
separate key for testing.

**Why it is needed**

- **Privacy.** On the free tier Google may use what is sent to improve its products, and
  people may read it. Creators send unpublished scripts. On the paid tier Google doesn't
  use it for that.
- **Rules.** Google allows only the paid tier for apps offered to people in the EU, the UK
  and Switzerland.
- **Redis** (Upstash) counts the daily limits. Without it, the live site refuses AI requests.

**Website to open:** <https://aistudio.google.com/apikey>, then
<https://aistudio.google.com/spend>. For Redis: <https://console.upstash.com>

**Steps**

- [ ] Open the project whose key the live site uses, and connect it to a billing account.
- [ ] Set a monthly spending limit that wouldn't hurt you.
- [ ] Make a second Google project with its own key for the test site. All keys of one
      project share one limit, so tests with the live key would use up your visitors' part.
- [ ] If an older key is marked as unrestricted, limit it to the Gemini API or replace it.
      Google rejects unrestricted keys.
- [ ] Set `DAILY_REQUEST_BUDGET` in Vercel: how many AI calls the whole site may make in a
      day. Without it, it is 1,000. Keep it below your Google limit.
- [ ] Upstash: nothing to do for the live site. In Vercel, see whether its settings are also
      switched on for **Preview**. If so, take them away there, or the test site counts into
      the live numbers. The test site counts in memory and needs no Redis.

**Values to obtain**

| Value                | Setting                                   | Where it belongs           |
| -------------------- | ----------------------------------------- | -------------------------- |
| Live Google key      | `GEMINI_API_KEY`                          | Vercel, Production: exists |
| Test Google key      | `GEMINI_API_KEY`                          | Vercel, Preview            |
| Calls a day          | `DAILY_REQUEST_BUDGET`                    | Vercel, Production         |
| Redis address, token | `KV_REST_API_*` or `UPSTASH_REDIS_REST_*` | Vercel, Production: exists |

**What Claude can do for you:** read `/api/health` and the daily totals
(`npm run stats`), work out a sensible number of calls from them, compare languages with
sample scripts once you allow real AI calls. For the totals, the Redis pair has to be in
`.env.local` too.

**What needs you:** the payment method at Google, the spending limit, both keys.

**It worked if:** `/api/health` on the live site answers
`{"ok":true,"ai":true,"limits":true}`, as it did on 25 December 2026, and Google shows the
project on the paid tier.

**Common mistakes:** adding `GEMINI_API_KEY_2` from the same Google project, which adds no
allowance; a daily budget higher than what Google allows; forgetting to redeploy after a
change.

---

## 8G. Vercel preview deployment

**Required.** Needs 8D, 8E and the test key from 8F.

**What you need to do:** give Vercel the settings of the test site, then let Claude push
the branch `feature/hooklab-saas-phases-2-7`.

**Why it is needed:** it is the first time the new version runs on real servers, at an
address only you know. It is also the first copy of this work outside your computer. The
live site doesn't change.

**Website to open:** <https://vercel.com/dashboard>, your project, **Settings >
Environment Variables**

**Steps**

- [ ] Add the settings below for **Preview**, limited to the branch above. For keys, choose
      the type "Secret".
- [ ] In a terminal, `npm run license -- --new-secret` prints a new `LICENSE_SECRET`. It is
      for the test site only.
- [ ] **Settings > Deployment Protection**: previews ask for a Vercel login. That stops
      sign-up emails on a phone, your second person and Razorpay. Switch **Vercel
      Authentication** off while you test, and on again afterwards.
- [ ] Say "push the branch". Claude checks once more that it holds no
      secret, and pushes it.
- [ ] Open the deployment in Vercel and copy the address of the **branch**. It stays the
      same when something is fixed later; the address of a single deployment doesn't.
- [ ] In the Supabase **test** project, add `<that address>/auth/callback` and
      `<that address>/reset-password` as Redirect URLs, and make it the Site URL.

**Values to obtain**

| Setting                                              | Value                       | Secret? |
| ---------------------------------------------------- | --------------------------- | ------- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | from the **test** project   | no      |
| `GEMINI_API_KEY`                                     | the test key                | yes     |
| `VITE_CONTACT_EMAIL`                                 | your contact address        | no      |
| `LICENSE_SECRET`                                     | the new one, for tests only | yes     |

All of them belong in Vercel, for Preview.

**What Claude can do for you:** the push, watching GitHub's checks, reading an error with
you, fixing it, and running the guest walk against the new address.

**What needs you:** entering the settings, and your yes to the push.

**It worked if:** both jobs under GitHub's **Actions** are green, the address opens,
`/api/health` there answers `"ok":true`, and the sign-in page offers to create an account.

**Common mistakes**

- Changing a setting without a new deployment. Settings only reach new deployments.
- Entering the settings for Production. The live site would then use the test database.
- "Too many functions" on the free plan. It allows 12 and HookLab has exactly 12, so this
  only happens if one is added.

---

## 8H. Real integration testing

**Required.** Needs 8G.

**What you need to do:** use the test site like a visitor, with two email addresses, two
browsers and a phone.

**Why it is needed:** so far, stand-ins on one computer played Supabase, Google, the email
service and Razorpay. Only real services show whether HookLab understands them.

**Website to open:** the address of your test site.

**Steps:** work through [part 4 of the setup guide](PHASE_8_SETUP.md#4-walk-through-the-test-site).
The groups, in order:

- [ ] Accounts: sign up, take guest work along, second device, second person, new password
- [ ] Teams: invite, share, review, client link, remove
- [ ] Brand deals: who sees money, and the media kit on a phone
- [ ] The real AI in English, Hinglish and Hindi. **Your judgement counts here:** would a
      creator say this aloud? Is a price or an experience made up?
- [ ] Real exports from YouTube Studio, Instagram and TikTok
- [ ] The teleprompter on a real phone; the calendar file in your calendar
- [ ] Once in Safari and once in Firefox

**Values to obtain, settings, where they belong:** none. Write down what surprises you; a
screenshot helps.

**What Claude can do for you:** walk through everything a guest can do, look up what the
database really stored, fix what you find, and run all tests again.

**What needs you:** reading the emails, the phone, the real exports, and judging the texts.

**It worked if:** every box in part 4 is ticked by you, not assumed.

**Common mistakes:** testing both people in one browser window; skipping the phone, where
most creators will be; ticking a box because it "should" work.

---

## 8I. Razorpay sandbox and subscriptions

**Optional. Can wait until after launch.** Needs 8H. No money moves in test mode.

**What you need to do:** set up Razorpay's test mode, and buy Pro with a test card.

**Why it is needed:** only if you sell Pro as a subscription.

**Website to open:** <https://dashboard.razorpay.com>, in **test mode**

**Steps**

- [ ] Look for **Subscriptions** under Payment Products. If it is missing, ask Razorpay's
      support to switch it on. It also needs "Flash checkout" under **Account & Settings >
      Checkout Features**.
- [ ] **Subscriptions > Plans > New Plan**: one for every month, one for every year. A plan
      can't be changed or deleted, so check the amount twice.
- [ ] **Account & Settings > Websites & API keys > Generate Key**. The secret can be saved
      only now.
- [ ] **Account & Settings > Webhooks > Add New Webhook**: address
      `<test site>/api/billing-webhook`, a long random secret, your email for alerts, all
      events that start with `subscription.`, and `refund.processed`. In test mode the code
      Razorpay asks for is `754081`.
- [ ] Enter the settings below in Vercel for **Preview**, and redeploy.
- [ ] Go through the table in
      [part 5 of the setup guide](PHASE_8_SETUP.md#5-payments-in-test-mode).

**Before real payments,** Razorpay checks your site and you. It wants your PAN, a bank
account, and pages for **about us, contact us, prices, terms, privacy and refunds**. HookLab
has terms and privacy. Claude can write the other four once you have decided the refund
rule in 8B.
A registered company isn't needed; individuals can sign up.

**Values to obtain**

| Setting                                           | Value                                     | Secret? |
| ------------------------------------------------- | ----------------------------------------- | ------- |
| `SUPABASE_SECRET_KEY`                             | Supabase test project, secret key         | yes     |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`          | the test key                              | yes     |
| `RAZORPAY_WEBHOOK_SECRET`                         | the secret you made up for the webhook    | yes     |
| `RAZORPAY_PLAN_MONTHLY`, `RAZORPAY_PLAN_YEARLY`   | the ids of the plans; one is enough       | no      |
| `BILLING_MONTHLY_AMOUNT`, `BILLING_YEARLY_AMOUNT` | the same prices in paise: ₹199 is `19900` | no      |

All of them belong in Vercel, for Preview.

**What Claude can do for you:** `npm run billing:check` names what is missing. Claude
runs it, compares what Razorpay sent with what the database recorded, and writes the missing
pages.

**What needs you:** the Razorpay account, your papers, prices, plans, keys, and the test card.

**It worked if:** each row of the table in part 5 does what it says. Most of all: Pro starts
only after the payment, and never by just coming back from the payment page.

**Common mistakes**

- A price in rupees instead of paise.
- A price in Vercel that differs from the plan's. HookLab then refuses the payment.
- Vercel Authentication still on: Razorpay's messages don't arrive, and after 24 hours of
  failures it switches the webhook off.

---

## 8J. Optional integrations

**Optional, all of them. Can wait until after launch.** Each works on its own.

**What you need to do:** choose which ones you want. Suggestion: team emails first, and
only when people really invite others.

**Why it is needed:** none is. Without them HookLab offers another way or hides the part.

| Extra                       | Without it                        | Website                       | Settings (in Vercel)                                            |
| --------------------------- | --------------------------------- | ----------------------------- | --------------------------------------------------------------- |
| Emails for team invitations | a link to copy and send yourself  | <https://resend.com/api-keys> | `MAIL_PROVIDER`, `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_SITE_URL` |
| Reading web pages           | creators paste the text           | none                          | `RESEARCH_READER_ENABLED`, `RESEARCH_SIGNING_SECRET`            |
| Claude instead of Gemini    | Gemini                            | <https://platform.claude.com> | `AI_PROVIDER`, `ANTHROPIC_API_KEY`                              |
| Waitlist for Pro            | the page says that Pro isn't open | none                          | `PRO_WAITLIST_ENABLED`                                          |
| Pro keys sent by hand       | no Pro                            | none                          | `LICENSE_SECRET`                                                |

**Steps:** [part 8 of the setup guide](PHASE_8_SETUP.md#8-optional-parts), one extra at a
time, always on the test site first.

**Values to obtain:** the settings in the table. Their values are explained in part 8. For
team emails, use a second Resend key and not the one you gave Supabase.

**What Claude can do for you:** give you the commands for the random secrets, run
`npm run setup:check`, compare Gemini and Claude on the same scripts if you allow real calls.

**What needs you:** the accounts, the keys, and judging which AI sounds more natural.

**It worked if:** `npm run setup:check` shows "ready" for the extra when its settings are in
`.env.local`, and it works on the test site.

**Common mistakes:** setting three of four names, which leaves the extra off; the live
address in `MAIL_SITE_URL` on the test site; switching on five extras at once and not
knowing which one broke something.

---

## 8K. Production deployment

**Required.** Needs 8B to 8H without open surprises.

**What you need to do:** fill the live Supabase project, enter the live settings, and give the
word to publish.

**Why it is needed:** this puts the new version in front of visitors.

**Website to open:** Supabase (the **live** project), then Vercel.

**Steps, in exactly this order**

- [ ] **Backups first.** Move the live Supabase organization to the Pro plan. The free plan makes
      no backups; Pro keeps one a day for 7 days.
- [ ] **Vercel plan.** The free plan is for "personal or non-commercial use" only. Move to
      Pro if you run HookLab as a business, and in any case before you charge anyone.
- [ ] Set up the live project as in 8D and 8E, with the real domain. Leave out every
      `localhost` and test address.
- [ ] Create one account there, see that the email arrives, delete it again.
- [ ] In Vercel, for **Production**: the settings below. New secrets, never those of the
      test site.
- [ ] Say "publish". Claude runs every check once more, brings the branch to
      `master` and pushes.
- [ ] Open the addresses in [part 6 of the setup guide](PHASE_8_SETUP.md#6-the-live-site),
      and repeat the list "Accounts" with a new address.
- [ ] **Only if you sell Pro:** [part 7 of the setup guide](PHASE_8_SETUP.md#7-real-payments).
      `ALLOW_LIVE_PAYMENTS` is the last switch. From then on, money moves.

**Values to obtain**

| Setting                                              | Value                                        |
| ---------------------------------------------------- | -------------------------------------------- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | from the **live** project                    |
| `VITE_CONTACT_EMAIL`                                 | your contact address                         |
| `GEMINI_API_KEY` and the Redis pair                  | already there                                |
| `DAILY_REQUEST_BUDGET`                               | from 8F                                      |
| `LICENSE_SECRET`                                     | only if you sent keys: keep the one you have |

All of them belong in Vercel, for Production.

**What Claude can do for you:** the twelve files on the live database after your yes, all
checks, the push, opening every address, and going back to the last version.

**What needs you:** both paid plans, the live settings, and the word to publish.

**It worked if:** `/api/health` answers `"ok":true`, you sign up on the real address, and
your work is there on a second device.

**Common mistakes**

- Publishing the code before the database is filled. Projects and scripts wouldn't load.
- Mixing up the two Supabase projects. Compare the project address before every step.
- Thinking a rollback in Vercel also rolls back settings or the database. It doesn't. After
  one, Vercel puts no new version live until you promote it by hand.

---

## 8L. Launch and monitoring

**Required:** backups and the monitor. The rest is good practice.

**What you need to do:** let a few creators in first, and look at the same five things every
week.

**Why it is needed:** the first real users find what no test does. It is better when they
are five and know you.

**Website to open:** an uptime monitor of your choice, Vercel, Supabase, Google's spending
page.

**Steps**

- [ ] Point the uptime monitor at `<site>/api/health`, every five minutes, with an email to
      you. It costs no AI call.
- [ ] **Restore a backup once,** into a new Supabase project, and sign in there. A backup
      nobody has restored is only a hope. Backups don't include the profile pictures.
- [ ] Let five creators make one real video each, most of them on a phone. Watch, don't
      explain.
- [ ] Fix what stopped them. Then announce it.
- [ ] Every week: `npm run stats`, Vercel's logs for `[HookLab]`, Google's spending,
      Supabase's **Advisors**, and how many emails Resend sent.
- [ ] Know how to go back: [part 9 of the setup guide](PHASE_8_SETUP.md#9-backups-and-going-back).
- [ ] When someone asks to be deleted, the last row of
      [part 10](PHASE_8_SETUP.md#10-when-something-breaks) says how. There is no button for
      it yet. Suggestion: have it built before many people sign up.

**Values to obtain, settings, where they belong:** none for HookLab. The monitor needs only
the address, which isn't a secret.

**What Claude can do for you:** read the totals and logs with you, find the cause of an
error, write the fix, build the button for deleting an account.

**What needs you:** the monitor's account, talking to creators, answering people who write to
you.

**It worked if:** you get a test alarm from the monitor, a restored backup lets you sign in,
and at least three of the five creators posted a video made with it.

**Common mistakes:** announcing it on the day it goes live; counting visits instead of
people who come back; a spending limit at Google that stops the site on its best day without
you noticing.

---

## Where we start

With one question from 8B: **the name and the domain.** Email, Google sign-in, the legal
pages and Razorpay all depend on it.
