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
- One path from an idea to a hook, a script in scenes, a filming page with
  teleprompter, and titles and captions for each platform.
- A calendar, a week made from the creator's own work, and results that say which
  openings worked.
- Sources, a check of what a script claims against them, and a warning on any number
  the creator never gave.
- Free accounts with projects and Creator DNA, teams with review links, and brand
  deals. They stay off until the setup guide is done.
- Pro as a subscription, or as a key sent by hand. Closed until it is set up.
- Everything still works for guests, with a backup file and a button that deletes it
  all.

## Release checks

Follow [your checklist](PHASE_8_OWNER_CHECKLIST.md) step by step.
[The setup guide](PHASE_8_SETUP.md) has the details: the test
site, the walk with two accounts, payments in test mode, and how to go back. Run
`npm run check` before every release, and see [TESTING.md](TESTING.md) for the browser
tests.

After launch, have five creators complete a real video, most of them on a phone. Write
down confusing steps, failed requests, and whether they used the idea or hook.

## Next development decisions

| Priority | Work                                     | Evidence needed                                              |
| -------- | ---------------------------------------- | ------------------------------------------------------------ |
| Next     | Rename to a name with a free domain      | Domain bought; then change name, links and share images once |
| Next     | Compare Gemini and Claude on Hinglish    | 30 permissioned scripts, judged by creators without labels   |
| Next     | A button to delete an account            | Before many people sign up                                   |
| Next     | What a team costs                        | Two agencies that use it every week                          |
| Later    | A second focus niche                     | Travel creators come back week after week                    |
| Later    | Results straight from YouTube, Instagram | Creators import a file every week and ask for less work      |
| Later    | Real trend data                          | A licensed source; never guesses                             |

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
