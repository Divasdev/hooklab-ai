# HookLab.AI

HookLab.AI is an AI-powered tool that rewrites the first five seconds of a video idea into 10 proven hook frameworks.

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

If you prefer to decouple the frontend and backend, you must split the application. The current repository structure relies on Vercel Serverless Functions (`@vercel/node`), so deploying the `/api` directory natively on Render requires converting those handlers to a standard Express server.

**Step 1: Frontend (Netlify)**

1. Connect your repository to Netlify.
2. Build command: `npm run build`
3. Publish directory: `dist`
4. _Important:_ You must update `src/services/hooksApi.ts` to point to your new backend URL instead of relative `/api/...` paths.

**Step 2: Backend (Render / Railway / Heroku)**

1. You will need to create a dedicated Express `server.js` file that imports the handlers from `src/server/hookGeneration.ts` and `src/server/scriptExpansion.ts` and creates `/api/generate-hooks`, `/api/rewrite-hook`, and `/api/expand-hook` endpoints.
2. Ensure you set the `GEMINI_API_KEY` securely in the dashboard of your chosen backend provider.
3. Configure CORS to allow requests from your Netlify frontend URL.

## Pages

- `/` is the home page: what the product does, a sample result, pricing and FAQ.
  Typing an idea there opens the app and runs it.
- `/app` is the tool. `/app?mode=roast`, `?mode=compare` and `?lang=Hinglish`
  preselect a mode or language.
- `/privacy` and `/terms` are plain-language drafts. Have them reviewed before
  you take payments.

## Usage limits and API protection

Every AI request passes through `src/server/limits.ts` before it reaches Gemini:

- **Per visitor, per day (UTC):** 3 cuts, 5 rewrites and 2 script outlines on
  the free plan; 100 / 200 / 100 with a Pro key. The numbers live in
  `src/types/plans.ts` and the home page reads them from there.
- **Per minute:** 8 requests for a free visitor, to stop scripts.
- **Whole site, per day:** `DAILY_REQUEST_BUDGET` (default 1000) counts every
  call to Gemini, including retries and switches to another key. When it is
  reached, visitors see a "try again later" message instead of your keys being
  drained. Set it below your daily Gemini quota.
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
   They paste it under **Plan & Pro key** in the app.
4. To cancel a key early, add its customer id to `REVOKED_LICENSE_IDS`.

Sending keys by hand is fine for the first customers. Automating it later means
a payment webhook that calls `createLicenseKey` from `src/server/license.ts`.

## What creators get

- Ten hooks per idea, streamed in as they are written, each with a caption
  overlay and first-frame shot idea, an estimated speaking time and scores.
- Roast an existing hook, or compare two and get an improved version.
- An optional niche ("home cooking", "UPSC prep") to tailor the wording.
- **Practice saying it**: a teleprompter with a countdown that times you
  reading the hook aloud against your 5 or 8 second window.
- Share links that unfurl as an image of the hook on WhatsApp, X and Discord.
- Installable on phones (web app manifest) and drafts that survive a refresh.

Product events sent to Vercel Analytics carry only categories such as mode,
platform or framework, never scripts or hook text (see
`src/utils/analytics.ts`). Custom events need a Vercel plan that includes them.

## Saved Hooks and Sharing

Save individual results from Generate, Roast, or Compare using the bookmark
action. The Saved drawer supports search, platform filters, labels, selected
CSV export, copying, and reusing hooks in Roast or Compare. PNG hook cards
are generated locally. The library stays in this browser; clearing site data
removes it. Outlines are not saved.

Run `npm run check` for lint, TypeScript, production build and regression tests.
None of them call the AI model.
See [the API reference](docs/API_REFERENCE.md) for current payloads and limits,
and [the launch plan](docs/LAUNCH_PLAN.md) for browser testing, release checks,
next product decisions and the first two weeks of marketing.
