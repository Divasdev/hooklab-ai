# Feature Fit Filter - HookLab.AI

## What HookLab is (Dec 2026)

A partner for short-video creators that knows what they make. It helps with one
loop: **decide what to film, open it well, film it, see what worked, and let that
shape the next one.** Hooks are still the strongest part, no longer the only one.

Phase 1 (Dec 2026) turned it into a workspace, and Phases 2 to 7 completed the loop:
ideas, hooks, scripts, filming, a calendar, texts for each platform, research, results,
teams and brand deals. A project is one video, and everything about it hangs on it.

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
- A calendar with a week made from the creator's own work, and calendar export
- Titles, captions and slides made from a finished script, for the creator to post
- Sources the creator chose, and a check of what a script says against them
- Work shared with a team or shown to a client, when someone decides to
- Notes on brand deals: what was agreed, what is due, what was paid
- Recording what worked, and using it in the next hooks
- Learning the creator's own way of writing
- Projects that carry one video from idea to published
- Creator DNA: one profile that every tool starts from

## Fails (belongs to a different tool)

- Posting or scheduling to social accounts
- Video editing, thumbnails or image generation
- A general chatbot, or blog and caption writing unrelated to a video
- Trend or view predictions without a real data source
- Writing to brands, sending invoices, or moving money between people

Use this filter before adding any new feature to the roadmap.

## Architecture Decision — Zero Gating

- **Zero Gating**: No account, email or card is ever required to make something. Ideas, hooks, Roast, Compare, Ask, results and history all work for guests. Only My Voice and the AI's own additions to a week (new ideas for free places) need Pro. Teams and brand deals need an account, because they are about more than one person or about private records.
- **What an account adds (Dec 2026)**: Projects, Creator DNA, and saved hooks and history on every device. An account must never take a feature away or be the only way to reach one that guests had.
- **Daily allowance (Nov 2026)**: To protect the shared AI quota, each visitor gets a daily allowance (see `src/types/plans.ts`). It is counted per browser with one random, essential cookie (Dec 2026), because many phones in India share one IP address. This is a fair-use limit, not a sign-up wall. Pro raises it, with a signed key that needs no account or with a subscription on an account. Uses are counted for the account and for the browser, so signing out and in gives nothing extra.
- **Home page (Nov 2026)**: `/` explains the product and `/app` is the tool. The home page must always offer a one-step way into the tool.
- **Setup (Dec 2026)**: The app asks up to three short questions before the first ideas. Shared links and the home page's script box skip them.
- **Storage (changed Dec 2026)**: A guest's work stays in their browser, with a backup file to move it. An account's projects, Creator DNA, hooks, ideas, scripts, calendar, post texts, sources, brand deals, settings and history are stored in Supabase. Results and My Voice are stored there only after a separate yes. Chats in Ask stay in the browser.
- **Guest work**: Never copied to an account without asking, never deleted by it, and never shown to a second account on the same computer.
- **Access (Dec 2026)**: The database decides who may see a row, not the app. The one privileged key is on the server, is read in one file, and is used for payments only: a payment message has no signed-in person behind it.
- **Counting (Dec 2026)**: The server counts events from a fixed list, never text. The number that decides what to build next is how many creators copy or post a hook and come back the next week (`npm run stats`).
- **Client Privacy**: Our server handles scripts in memory only and never logs them. With an account and history switched on, scripts and results are stored in that account; never say they aren't. Analytics hold categories, never text.
- **Teams (Dec 2026)**: Nothing is shared by joining a team. Someone shares or copies a project on purpose. Results, My Voice, subscriptions and history stay personal. Fees and payments are for the team's admins.
- **The AI proposes (Dec 2026)**: Ask, the scripts and the calendar show a change before it is made. An answer that arrives late never overwrites newer words.
- **Payments (Dec 2026)**: Only a signed message from Razorpay, or its answer when we ask it, gives Pro. Returning from the payment page gives nothing. A price has no default: without one, the site says that Pro isn't open.
