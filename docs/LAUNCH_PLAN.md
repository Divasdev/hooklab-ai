# HookLab.AI release and launch plan

## Product promise

Tell a short-video creator what to film next and how to open it, in the language
they speak on camera. HookLab knows what they make, so they don't start from an
empty chat box every time.

First audience to test: Indian travel creators who post in Hinglish or Hindi
several times a week. Talk to them before moving to a second niche. Success means
creators use an idea or hook in a real video and come back for the next one.
Visits, generated hooks and AI scores alone do not show that.

## This release

- Setup asks what kind of creator you are; ideas, hooks and answers follow it.
- Today, Create, Ask, Plan, Library and You replace the single tool page.
- Results: mark what you posted and what worked, and see which openings work.
- Pro: My Voice, a weekly plan with calendar export, and hooks that learn from
  results. Pro stays closed until you set a secret and a payment link.
- A warning on any number the creator never gave.
- Home page, six niche pages, privacy and terms as plain HTML with a sitemap.
- Daily limits per browser instead of per IP address, so creators on one mobile
  network don't lock each other out.
- Backup file, deletion of everything, `npm run stats` and `/api/health`.
- Free accounts with projects, Creator DNA, and saved hooks and history on every
  device. They stay off until you follow [the Supabase guide](SUPABASE_SETUP.md).

## Release checks

1. Run `npm run check` and the browser test described at the end.
2. Deploy a preview (push a branch other than `master`) and open these addresses
   directly, because Vercel's routing can't be tested locally: `/`,
   `/for/travel`, `/app`, `/app/create`, `/app/library`, `/login`, `/dashboard`,
   `/privacy`, an address
   that doesn't exist (it should say "This page isn't here.") and a shared link.
3. On the preview, use the real AI once for each of: ideas, Ask, Generate, Roast,
   Compare, a rewrite and an outline, in Hinglish. With a Pro key, also the weekly
   plan and My Voice. The automated tests use mocked replies, so they can't judge
   quality.
4. Before turning accounts on for everyone, go through the checklist at the end of
   [the Supabase guide](SUPABASE_SETUP.md) with two real email addresses.
5. Open `/api/health` on the live site and point an uptime monitor at it.
6. Have five creators complete a real video, most of them on a phone. Write down
   confusing steps, failed requests, and whether they used the idea or hook.
7. Watch `npm run stats` and Vercel's error logs for the first days. Neither
   contains scripts or hooks.

## Next development decisions

| Priority | Work                                      | Evidence needed                                              |
| -------- | ----------------------------------------- | ------------------------------------------------------------ |
| Next     | Rename to a name with a free domain       | Domain bought; then change name, links and share images once |
| Next     | Real price and payment link for Pro       | Creators reach the free limit or ask for the weekly plan     |
| Next     | Compare Gemini and Claude on Hinglish     | 30 permissioned scripts, judged by creators without labels   |
| Next     | Send Pro keys automatically after payment | More than a few sales a week by hand                         |
| Next     | A button to delete an account             | Before many people sign up                                   |
| Later    | Ideas, My Voice and plans in the account  | Creators who use more than one device                        |
| Later    | A second focus niche                      | Travel creators come back week after week                    |
| Later    | Real trend data                           | A licensed source; never guesses                             |

Keep the existing rule that no account is needed, only a daily allowance. Do not
claim that scores predict views or retention, or promise viral results.

## First 14 days of marketing

These are proposed experiments and targets, not conversion benchmarks.

| Days  | Action                                                            | What to record                                          |
| ----- | ----------------------------------------------------------------- | ------------------------------------------------------- |
| 1-2   | Observe five creators using their own scripts                     | Time to chosen hook, confusion, useful/unusable outputs |
| 3-5   | Publish three before/after hook teardowns                         | Qualified visits, meaningful questions, creator trials  |
| 6-7   | Offer five personal hook audits to relevant creators              | Replies, whether they record with the result            |
| 8-10  | Publish two permissioned case studies and a short workflow demo   | Repeat visits and voluntary creator feedback            |
| 11-14 | Repeat the strongest content format and interview returning users | Why they returned, what they used, what they would miss |

Each teardown: show the original hook, identify one specific weakness, show
two alternatives, explain the tradeoff, then demonstrate choosing and saving
one in HookLab. Use an actual screen recording. End with one clear invitation
to try a real script. Adapt language and examples to the creator niche.

Suggested first posts:

1. A vague opening transformed into a specific promise.
2. A curiosity hook that still tells viewers what the video is about.
3. Two hooks for the same topic: a claim versus a story opening.
4. A hook that overpromises, rewritten to match the actual footage.
5. From chosen hook to four structural beats for a short video.

Share relevant examples in communities only where promotion is allowed.
Ask permission before publishing anyone's script, screenshot, testimonial,
or performance data. Use campaign links to separate content experiments;
evaluate trends against your own first-week baseline. Avoid paid acquisition
until interviews show the workflow reliably helps the intended audience.

TikTok's official creative guidance recommends a hook/body/close structure
and platform-native production. It concerns advertising; treat it as a
creative starting point, not proof that HookLab improves organic performance.
Source: [TikTok Creative Codes](https://ads.tiktok.com/business/en/blog/creative-best-practices-top-performing-ads).

## Browser regression test

Start `npm run dev -- --port 5174`, then run `npm run test:ui` with Playwright
installed. It takes about 15 seconds. To run one part, add its name:
`npm run test:ui -- newCreator`, `chatAndPro` or `hookTools`. A bundled installation can be supplied through
`PLAYWRIGHT_MODULE`; `TEST_BASE_URL` overrides the default preview address.
Set `PLAYWRIGHT_CHANNEL=chrome` to use an installed Google Chrome browser.
Screenshots and downloaded exports go to a temporary test directory.
The test uses its own isolated browser context, synthetic scripts and mocked
replies. GitHub runs it on every push (`.github/workflows/ci.yml`). Accounts have
their own test: see [PHASE_1_TESTING.md](PHASE_1_TESTING.md).
