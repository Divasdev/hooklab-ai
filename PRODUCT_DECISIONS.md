# Feature Fit Filter - HookLab.AI

## What HookLab is (Dec 2026)

A partner for short-video creators that knows what they make. It helps with one
loop: **decide what to film, open it well, film it, see what worked, and let that
shape the next one.** Hooks are still the strongest part, no longer the only one.

Phase 1 (Dec 2026) turned it into a workspace: a free account keeps projects,
Creator DNA, saved hooks and history in one place. A project is one video, and
later phases (scripts, storyboards, calendar) build on it.

First audience: Indian creators who post in Hinglish or Hindi, starting with
travel. Any kind of creator can use it, but examples, tests and marketing focus
on one niche at a time.

A feature fits when it does all three:

1. It helps with a step of that loop.
2. It is better because HookLab knows the creator (type, niche, language, voice,
   results). If ChatGPT would do it as well without that, leave it out.
3. It is honest: it never invents the creator's numbers, claims to know today's
   trends, or promises views.

## Passes

- Ideas with a first line, shots and the real detail the creator must add
- Hooks, Roast, Compare, practice, saved hooks, exports and share cards
- Questions answered for this creator's niche and language
- A weekly plan with calendar export
- Recording what worked, and using it in the next hooks
- Learning the creator's own way of writing
- Projects that carry one video from idea to published
- Creator DNA: one profile that every tool starts from

## Fails (belongs to a different tool)

- Posting or scheduling to social accounts
- Video editing, thumbnails or image generation
- A general chatbot, or blog and caption writing unrelated to a video
- Trend or view predictions without a real data source

Use this filter before adding any new feature to the roadmap.

## Architecture Decision — Zero Gating

- **Zero Gating**: No account, email or card is ever required to make something. Ideas, hooks, Roast, Compare, Ask, results and history all work for guests. Only the weekly plan and My Voice need a Pro key.
- **What an account adds (Dec 2026)**: Projects, Creator DNA, and saved hooks and history on every device. An account must never take a feature away or be the only way to reach one that guests had.
- **Daily allowance (Nov 2026)**: To protect the shared AI quota, each visitor gets a daily allowance (see `src/types/plans.ts`). It is counted per browser with one random, essential cookie (Dec 2026), because many phones in India share one IP address. This is a fair-use limit, not a sign-up wall. Pro raises it with a signed key instead of an account, so the no-login rule still holds. Signing in doesn't change the allowance yet.
- **Home page (Nov 2026)**: `/` explains the product and `/app` is the tool. The home page must always offer a one-step way into the tool.
- **Setup (Dec 2026)**: The app asks up to three short questions before the first ideas. Shared links and the home page's script box skip them.
- **Storage (changed Dec 2026)**: A guest's work stays in their browser, with a backup file to move it. An account's projects, Creator DNA, saved hooks, settings and history are stored in Supabase. Ideas, chat, plan, results and My Voice are not synced yet.
- **Guest work**: Never copied to an account without asking, never deleted by it, and never shown to a second account on the same computer.
- **Access (Dec 2026)**: The database decides who may see a row, not the app. There is no privileged key on the site or its server until a feature needs one, such as deleting an account.
- **Counting (Dec 2026)**: The server counts events from a fixed list, never text. The number that decides what to build next is how many creators copy or post a hook and come back the next week (`npm run stats`).
- **Client Privacy**: Our server handles scripts in memory only and never logs them. With an account and history switched on, scripts and results are stored in that account; never say they aren't. Analytics hold categories, never text.
