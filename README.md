# HookLab.AI

HookLab.AI helps short-video creators decide what to film and how to open it. It asks what kind of videos you make, then gives you ideas that fit, opening lines, answers to your questions and, on Pro, a weekly plan written in your own voice. It works in English, Hinglish and Hindi.

## Local Development

1. Install dependencies:

   ```bash
   npm install
   ```

2. Set up environment variables:
   Copy `.env.example` to `.env.local` and add your Gemini API key:

   ```bash
   cp .env.example .env.local
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

   It only answers on this computer. To open the app on your phone over your own
   Wi-Fi, use `npm run dev:phone`. Don't do that on a public network: anyone on it
   could use your AI key.

## Deployment Instructions

HookLab.AI is a full-stack application. The frontend is a React application built with Vite, and the backend relies on serverless functions to securely interact with the Gemini API without leaking your API key to the client.

### Option 1: Vercel (Recommended)

Vercel is the easiest way to deploy this application because it natively supports both the Vite frontend and the `/api` serverless functions.

1. Push your code to a GitHub repository.
2. Go to [Vercel](https://vercel.com/) and click **Add New Project**.
3. Import your repository.
4. **Environment Variables**: Add `GEMINI_API_KEY` in the Environment Variables section. See `.env.example` for the optional limit and Pro settings.
5. Vercel will automatically detect the Vite build settings (`npm run build`, `dist` output directory) and the Serverless Functions in the `/api` directory.
6. Click **Deploy**.

### Option 2: Netlify (Frontend) + Render/Railway (Backend)

If you prefer to decouple the frontend and backend, you must split the application. The current repository structure relies on Vercel Serverless Functions, so deploying the `/api` directory natively on Render requires converting those handlers to a standard Express server.

**Step 1: Frontend (Netlify)**

1. Connect your repository to Netlify.
2. Build command: `npm run build`
3. Publish directory: `dist`
4. _Important:_ You must update `src/services/hooksApi.ts` to point to your new backend URL instead of relative `/api/...` paths.

**Step 2: Backend (Render / Railway / Heroku)**

1. You will need to create a dedicated Express `server.js` file that serves `/api/generate-hooks`, `/api/rewrite-hook`, `/api/expand-hook` and `/api/studio` through `handleMeteredRequest` in `src/server/routes.ts`, plus `/api/account`, `/api/health`, `/api/share` and `/api/og`. `vite.config.ts` does the same for local development and is a good starting point.
2. Ensure you set the `GEMINI_API_KEY` securely in the dashboard of your chosen backend provider.
3. Configure CORS to allow requests from your Netlify frontend URL.

## Pages

| Address              | What it is                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `/`                  | Home page: what it does, examples, pricing and FAQ                                        |
| `/for/travel`        | One page per niche with worked examples (also food, fitness, education, finance and tech) |
| `/app/setup`         | Three questions about the creator; `?type=travel` answers the first                       |
| `/app`               | **Today**: six ideas to film, and what still needs a result                               |
| `/app/create`        | **Create**: ten hooks, Roast, Compare, practice and script outline                        |
| `/app/ask`           | **Ask**: a chat that knows what the creator makes                                         |
| `/app/plan`          | **Plan** (Pro): a week of videos, with calendar and CSV export                            |
| `/app/library`       | **Library**: saved hooks and ideas, results and history                                   |
| `/app/you`           | **You**: profile, plan and key, My Voice, theme, backup and deletion                      |
| `/privacy`, `/terms` | Plain-language drafts. Have them reviewed before you take payments.                       |

Older links such as `/app?mode=roast`, `/app?lang=Hinglish` and `/app?h=…` still
work and open Create.

`npm run build` also writes plain HTML for the public pages, `404.html` and
`sitemap.xml` (see `scripts/prerender.mjs`), so search engines and link previews
don't need to run JavaScript. To add a niche page, add an entry to
`src/data/niches.ts`; its page, footer link and sitemap line follow from that.

## Usage limits and API protection

Every AI request passes through `src/server/limits.ts` before it reaches Gemini:

- **Per visitor, per day (UTC):** on the free plan 3 cuts, 5 rewrites, 2 script
  outlines, 3 sets of ideas and 15 questions. With a Pro key 100, 200, 100, 40
  and 200, plus 10 weekly plans and 10 voice updates. The numbers live in
  `src/types/plans.ts` and the home page reads them from there.
- **Who a visitor is:** a random id in the `hl_id` cookie, so people behind one
  Wi-Fi or mobile network don't use up each other's allowance. One connection
  can use ten people's allowance in total, which stops someone clearing the
  cookie to get more.
- **Per minute:** 8 requests for a free visitor, to stop scripts.
- **Whole site, per day:** `DAILY_REQUEST_BUDGET` (default 1000) counts every
  call to Gemini, including retries and switches to another key. When it is
  reached, visitors see a "try again later" message instead of your keys being
  drained. Set it below your daily Gemini quota. Free visitors stop at 80% of it
  once `LICENSE_SECRET` is set, so paying creators aren't locked out.
- A request that fails is not charged to the visitor, but any Gemini call it
  made still counts towards the site budget.
- A Gemini key that returns a rate-limit error rests for 30 seconds to 10
  minutes instead of being retried on every request.
- The API only answers this site's own pages; other websites are refused.

**Production needs Upstash Redis.** Add the free integration from the Vercel
Marketplace (it sets `KV_REST_API_URL` and `KV_REST_API_TOKEN` for you) and
redeploy. If Redis is missing or unreachable in production, AI requests return
503 instead of running without limits. Local development and Vercel previews
use in-memory counters when Redis is not set.

`npm run test:redis` checks the limits against a real Upstash database. It needs
the REST URL and write token in the environment, and only touches its own
temporary counters.

The Pro waitlist uses the same database but stays closed until you set
`PRO_WAITLIST_ENABLED=true` and redeploy. Read it with `npm run waitlist`.

## Selling Pro

Pro needs no database or login. A Pro key is a signed string the server can
verify with one secret.

1. `npm run license -- --new-secret`, then add the printed `LICENSE_SECRET` to
   `.env.local` and to the Vercel project.
2. Create a payment link (Razorpay, Stripe, Gumroad or similar) and set
   `VITE_PRO_CHECKOUT_URL` and `VITE_PRO_PRICE`. Until then the Pro plan shows a
   waitlist (if you opened it) or "not open yet".
3. When someone pays: `npm run license -- --days 31` and send them the key.
   They paste it on the **You** page in the app.
4. To cancel a key early, add its customer id to `REVOKED_LICENSE_IDS`.

Sending keys by hand is fine for the first customers. Automating it later means
a payment webhook that calls `createLicenseKey` from `src/server/license.ts`.

## Gemini or Claude

The app runs on Gemini. It can also run on Claude: set `AI_PROVIDER=claude` and
`ANTHROPIC_API_KEY`, and optionally `CLAUDE_MODEL` (default `claude-haiku-5-5`).
If either is missing, Gemini is used. The Claude path is covered by tests with a
stand-in server but has not been run against the real API, so compare both on
real Hinglish scripts in a preview deployment before switching. The privacy page
names Google as the provider; change `src/pages/Legal.tsx` and the FAQ in
`src/data/landingDemo.ts` when you switch.

## What stays private

The creator's profile, ideas, chat, plan, results, voice and saved hooks live in
their browser. They are sent with a request when needed and never stored on the
server. The You page saves everything to a backup file, loads it on another
device, or deletes it. The Pro key is left out of the file.

## Is it working?

`npm run stats` prints daily totals and the share of creators who copied or
posted a hook and came back the following week. That share is the number to
watch. It needs the Upstash settings from production. The counts hold event
names and hashed browser ids only, never what anyone typed, and expire after 40
days. Visitors who send Do Not Track or Global Privacy Control are not counted.

Point an uptime monitor at `/api/health`. It returns 503 when a missing AI key or
an unreachable Redis would turn visitors away, and never calls the AI.

## Checks

Run `npm run check` for lint, TypeScript, production build and regression tests.
None of them call the AI model. The browser test walks through the whole app
with mocked replies; [the launch plan](docs/LAUNCH_PLAN.md) explains how to run
it. GitHub runs both on every push.

See [the API reference](docs/API_REFERENCE.md) for payloads and limits,
[the launch plan](docs/LAUNCH_PLAN.md) for release checks and next decisions, and
[the launch kit](docs/LAUNCH_KIT.md) for posts and messages.
