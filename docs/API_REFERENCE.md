# HookLab.AI API Reference

The AI routes accept JSON via POST; unsupported methods return 405. Error
bodies use `{ "error": "message" }`, with a `code` on 429 responses. API keys
are server-only.

The API serves this site only: a request whose `Origin` header names another
host gets 403. A Pro key travels in the `X-HookLab-License` header.

## Limits and usage

Each AI route is metered per visitor per UTC day (see `src/types/plans.ts`):

| Route                     | Action   | Free | Pro |
| ------------------------- | -------- | ---- | --- |
| POST /api/generate-hooks  | generate | 3    | 100 |
| POST /api/rewrite-hook    | rewrite  | 5    | 200 |
| POST /api/expand-hook     | expand   | 2    | 100 |
| POST /api/studio          | ideas    | 3    | 40  |
| POST /api/studio (idea)   | rewrite  | 5    | 200 |
| POST /api/studio (scene)  | rewrite  | 5    | 200 |
| POST /api/studio (shots)  | rewrite  | 5    | 200 |
| POST /api/studio (script) | expand   | 2    | 100 |
| POST /api/studio (posts)  | expand   | 2    | 100 |
| POST /api/studio (post)   | rewrite  | 5    | 200 |
| POST /api/studio          | ask      | 15   | 200 |
| POST /api/studio          | plan     | 0    | 10  |
| POST /api/studio          | voice    | 0    | 10  |

A Pro visitor is identified by their key's customer id. A free visitor is
identified by a hash of the random `hl_id` cookie (HttpOnly, one year), or of
their IP address before the cookie is set. Someone signed in is identified by a hash
of their account, and a free account also uses up the allowance of the browser. One IP address can use ten free
allowances a day in total. There is also a per-minute limit across all actions
(8 free, 20 Pro) and a site-wide `DAILY_REQUEST_BUDGET` (default 1000, 0 = off).
The site budget counts every call to the AI, including retries and key rotation.
When `LICENSE_SECRET` is set, free visitors stop at 80% of it.

Successful requests carry an `X-HookLab-Usage` header:
`{ "action", "plan", "used", "limit", "resetAt" }`. A request that does not end
in a 2xx status is refunded to the visitor before the response finishes. A
stream sends its headers first, so ignore the header if the final line reports
a failure. Gemini calls made by a failed request still use the site budget.

429 bodies carry a `code`:

- `daily_limit`: this visitor's allowance is used up; `usage` is included.
- `shared_network`: ten free allowances were used from this IP address today.
- `slow_down`: more than the per-minute limit.
- `busy`: the site-wide budget is reached, or every Gemini key is rate-limited.

A free visitor asking for a Pro action gets 403 with the code `pro_only`.

Counters use Upstash Redis when `UPSTASH_REDIS_REST_URL`/`_TOKEN` (or the
`KV_REST_API_*` pair) are set. Each check and reservation is one atomic
operation, so simultaneous requests cannot exceed a limit. In production, a
missing or unreachable Redis returns 503 with `Retry-After: 30`. Local
development and Vercel previews use process memory when Redis is not set.

## GET and POST /api/account

Never calls the AI model.

`GET` returns `{ plan, usage, resetAt, waitlistOpen, billingOpen }`, where `usage` holds
`{ used, limit }` for each action above, plus `licenseExpiresAt` for a valid Pro key or `licenseError`
for a rejected one. `proSource` says what gives Pro (key or subscription), and
`planUnsure` that the account's plan couldn't be checked just now.

`POST { "action": "waitlist", "email", "source" }` stores an email for Pro
updates and returns `{ ok: true }`. It returns 503 unless
`PRO_WAITLIST_ENABLED=true` and a Redis store are both set, 400 for an invalid
email and 429 after five tries a day.

`POST { "action": "event", "event", "detail"? }` adds one to an anonymous daily
count and returns `{ ok: true }`. Names and details come from a fixed list
(`src/types/events.ts`); an unknown name gets 400 and an unknown detail is
dropped, so typed text can't be stored. Read the counts with `npm run stats`.

## Sign-in

The browser sends `Authorization: Bearer <access token>` with its requests when someone
is signed in. The server checks the token itself, or asks Supabase, and takes the account
from it. A token that isn't valid any more gets 401 with the code `session`; no token means
a guest. `/api/account` answers as for a guest instead of 401.

## GET and POST /api/billing

`GET` returns `{ open, mode, prices, subscriptions, payments }`. Guests get the prices
only. Amounts are in the smallest unit of the currency.

- `POST { "action": "start", "plan" }`, with `pro_monthly` or `pro_yearly`: returns
  `{ url }`, the payment page. It doesn't give anyone Pro.
- `POST { "action": "cancel", "id" }`: no more payments; returns the new overview.
- `POST { "action": "check", "id" }`: asks Razorpay now, at most every ten seconds.

Refusals carry a code: `session` (401), `not_found` (404), `already_subscribed`,
`not_possible` (409), `too_many_checkouts`, `checked_just_now` (429), `provider` (502),
`closed`, `unavailable` (503).

## POST /api/billing-webhook

For Razorpay only. The signature over the exact bytes is checked with
`RAZORPAY_WEBHOOK_SECRET` (or `RAZORPAY_WEBHOOK_SECRET_PREVIOUS`) before anything is read.
Returns `{ ok, outcome }`: 200 when it was handled, was a repeat, or can't be read; 401 for
a wrong signature; 503 when it couldn't be saved, so that Razorpay sends it again.

## GET and POST /api/team

`GET` returns `{ canMail }`: whether this site can send email. `POST { "action": "invite",
"token" }` with a sign-in mails an invitation that was just made and returns `{ mail }`:
`sent`, `off` (no email set up), `gone`, `too_many` or `failed`. The address isn't part of
the request. The database names it, and only to someone who manages that team. At most
three emails for one invitation.

Everything else about teams, client links and brand deals goes from the browser to
Supabase, see [ARCHITECTURE.md](ARCHITECTURE.md).

## GET /api/health

For uptime monitors. Returns `{ ok, ai, limits }` with 200, or 503 when an AI key
is missing or Redis is unreachable in production. Never calls the AI; cached for
30 seconds.

## Pro keys

Keys look like `HL1-<id>-<YYYYMMDD>-<signature>` and are verified with
`LICENSE_SECRET` alone (HMAC-SHA256), so nothing is stored. Create them with
`npm run license`; list ids in `REVOKED_LICENSE_IDS` to cancel them.

## Shared controls

All listed controls are required unless a default is explicitly stated.

| Field      | Allowed values                                            |
| ---------- | --------------------------------------------------------- |
| platform   | YouTube Shorts, Instagram Reels, TikTok                   |
| tone       | Punchy, Clean, Controversial, Story                       |
| audience   | Everyone, Beginners, Creators, Business, Fitness, Finance |
| intensity  | Safe, Sharp, Aggressive                                   |
| language   | English, Hinglish, Hindi                                  |
| hookWindow | 5, 8 (number)                                             |

## Creator

Every AI route except expand accepts an optional `creator` object (required by
`/api/studio`), so replies fit the person asking:

```json
{
  "profile": {
    "type": "travel",
    "niche": "Budget trips",
    "platform": "Instagram Reels",
    "language": "Hinglish",
    "goal": "trust"
  }
}
```

`type` is one of travel, food, fitness, education, finance, tech, beauty, gaming,
comedy, family, business, lifestyle or other (`other` needs a `niche`). `goal` is
start, grow, trust or earn. With a Pro key it may also hold `voice` (a voice
profile from the voice action) and `winners` (up to five hooks that worked); both
are ignored on the free plan. An invalid creator is ignored by the hook routes.

`creator.dna` holds more about the creator, on any plan. The app fills it from
Creator DNA; every field is optional:

| Field                                       | Value                                                                                                                   |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| level                                       | beginner, intermediate, advanced or mixed                                                                               |
| traits                                      | any of educational, funny, professional, conversational, bold, emotional, sarcastic, motivational, storytelling, direct |
| audience, problems, style                   | text                                                                                                                    |
| avoid, phrases, topics, interests, examples | lists of text                                                                                                           |

Unknown fields are ignored. All of it together is cut to 2,400 characters;
examples, interests and problems are the first to go. It reaches the model as
background only.

## POST /api/studio

Every request has an `action` and a `creator`. For `script`, `scene`, `shots`,
`posts` and `post` the creator is optional.

- `ideas`: optional `focus` (such as "In Jaipur until Sunday"), `start` (what the
  focus is: today, question, idea or series), `effort`, `goal`, `platform`,
  `language` and `avoid` (up to 24 titles not to repeat). Returns `{ ideas }`: six ideas,
  each with `title`, `angle`, `format`, `hook`, `shots` and `effort` (quick,
  medium or big).
- `idea`: one idea in place of another. `replace` holds the old `title` and
  `angle`; `how` is another (a different video) or angle (the same video, seen
  differently). Takes the same options as `ideas`. Returns `{ idea }`.
- `script`: `platform`, `language`, `seconds` (15, 30, 45, 60 or 90) and `brief`
  (`idea`, `facts`, `hook`, `tone`, `format`, `audience`, `goal`, `cta`). Returns
  `{ title, scenes }`; each scene has `part` (opening, body, payoff or cta),
  `spoken`, `on_screen_text` and `visual`. A given hook opens the script word for
  word.
- `scene`: the same settings, all `scenes`, the `index` of one, and `edit`
  (shorten, clarify, conversational, or custom with an `instruction` of up to 200
  characters). Returns `{ scene }`, the new version of that one scene.
- `shots`: the same settings, all `scenes`, `kit` (what the creator has besides a
  phone: tripod, light, mic, gimbal, helper) and `limits` (up to 300 characters, such
  as "small room"). Returns `{ shots }`, one per scene in the same order, with
  `size`, `angle`, `move`, `props` and `broll`. Movements the kit can't do are
  replaced before the reply is sent.
- `posts`: `from` (script or transcript), `words` (what is said in the video, 40 to
  12000 characters), `language`, `platforms`, and optional `facts` and `cta`. Returns
  `{ posts }`, one per platform: `titles`, `caption`, `tags` without "#", `script` and
  `slides`. Slides are left empty for YouTube Shorts.
- `post`: the same source, one `platform` and one `piece` (titles, caption, script or
  slides), with the text it replaces in `now` and an optional `instruction`. Returns
  `{ post }` with the fields of that piece only.
- `ask`: `messages`, the last twelve turns as `{ role, text }`, ending with a
  user message of up to 1000 characters. Returns `{ reply, suggestions,
video_idea? }`.
- `plan` (Pro): `videos` (1 to 7), optional `theme`, `goals` (reach, trust, connect,
  convert), `minutes` left for filming, `planned` (titles already in that week) and
  `avoid`. Returns
  `{ theme, videos }`; each video is an idea plus `purpose` (reach, trust,
  connect or convert).
- `voice` (Pro): `samples`, 3 to 10 of the creator's own scripts of 40 to 2000
  characters. Returns `{ voice: { summary, traits, avoid, phrases, sample } }`.
  Neither the samples nor the result is stored on the server.

Ideas may carry `fill_in`, the real detail only the creator can add, and
`check_numbers`, the figures in the hook that the creator never gave. Scenes carry
the same two, and post texts carry `check_numbers`.

`ask` also takes `context`, one piece of the creator's work (`AskContext` in
`src/types/ask.ts`). The answer then has `facts` and sometimes a `proposal` of the kind
`idea`, `scene`, `plan` or `move`. `facts` checks a script against its sources and returns
`{ facts: [{ text, source, quote?, differs?, isRead? }] }`, where `source` is an id that was
sent, `"own"` or null. It counts as a rewrite.

`review` turns the review of a week into next steps. It takes `findings`
(`{ text, videos }`) and `videos` (`{ title, facts }`), returns `{ steps: [{ text, videos }] }`
and counts as a question. `videos` are places in the list that was sent. With Pro,
`creator.reasons` (up to 5 short lines) shapes `ideas` and `idea`, and an idea can come back
with `because`, which is always one of those lines word for word.

## GET and POST /api/research

- `GET` returns `{ canRead }`: whether this site can open web pages.
- `POST { "action": "read", "url" }` returns `{ page }` with `url`, `title`, `text`,
  `sourceDay`, `isCut`, `readAt` and `proof`, or `{ page: null, problem }`. It counts as a
  question as soon as another site was asked. An address that may not be opened gives 400.
- `POST { "action": "confirm", "sources" }`, up to 40 with `url`, `text`, `readAt` and
  `proof`, returns `{ read: [true, false, …] }`. Free.

## POST /api/generate-hooks

Accepts `script`, all shared controls, and `mode` (`generate`, `roast`, or
`compare`; defaults to `generate`). Compare additionally requires `hookB`.
Scripts are 20-3000 characters after trimming, or 5-3000 in Roast.
Compare's second hook is also 20-3000 characters. An optional `niche`
(free text, trimmed to 60 characters on one line) tailors wording to a
specific audience such as "home cooking"; the script's topic still wins.

```json
{
  "script": "I spent a month improving my editing workflow.",
  "platform": "YouTube Shorts",
  "tone": "Punchy",
  "audience": "Creators",
  "intensity": "Sharp",
  "language": "English",
  "hookWindow": 5,
  "mode": "generate"
}
```

Generate returns `{ mode: "generate", hooks: HookResult[] }` with ten hooks.
Each hook has `framework`, `text`, `why`, `timecode`, `scores` (curiosity,
clarity, scroll_stop, platform_fit), `best_pick`, and, when the model provides
them, `on_screen_text` and `visual` for the first frame. Scores are AI
estimates. Exactly one hook is the best pick: if the model marks none or
several, the server picks the highest average score instead of retrying.
`check_numbers` lists figures in the hook that are not in the script.

### Streaming (Generate and Roast)

Send `Accept: application/x-ndjson` to receive one JSON object per line while
the model writes: `{ "type": "hook", "hook": HookResult }` for each finished
hook, `{ "type": "reset" }` if a rejected attempt is being regenerated, and
finally `{ "type": "result", "status": number, "payload": ... }` carrying the
same status and body as the non-streaming response. The HTTP status is 200
once streaming starts, so clients must read `status` from the final line.
Streamed hooks are previews; only the final payload has passed validation
and topic grounding. Compare always returns a single JSON response.

Roast returns `{ mode: "roast", hooks, roast: { grade, bullets, biggest_fix } }`.
Compare returns `{ mode: "compare", compare: { winner, confidence, summary,
analysis, improvedHook } }`. Winner is A or B. Analysis contains clarity,
curiosity, emotion and retention, each with `winner` and `reason`.

Counts as one `generate`, whichever mode is used.

## POST /api/rewrite-hook

Accepts `hook` (1-600 characters), `framework` (one of the ten generated
frameworks), `direction`, `platform`, and `hookWindow`.
Directions: Shorter, More Emotional, More Controversial, Clearer, Less Clickbait.
Instead of a direction, `task` can be `custom` (with an `instruction`),
`replace` (a different hook of the same kind) or `score` (judge these exact
words again).
Returns `{ text, why, scores }`, plus `on_screen_text` and `visual` when
provided. Counts as one `rewrite`.

## POST /api/expand-hook

Accepts `hook` (1-600 characters), `framework` (1-80), `originalScript`
(5-3000), `platform`, `tone`, `audience` and an optional `language`.
Returns `{ outline: { hook_recap, beats, cta_suggestion } }`.
There are 4-6 beats, each with `label`, `duration_hint`, and `description`.
The recap preserves the chosen hook. This is structural guidance, not a
finished script. Outlines are not persisted.

Counts as one `expand`.

## GET /s and GET /api/og

`/s?h=<hook>&f=<framework>&p=<platform>` (rewritten to `/api/share`) returns
a small HTML page with Open Graph and Twitter card tags, then redirects to
the app at `/app/create?h=…`, which shows the shared hook. Older `/app?h=…` and
`/?h=…` links are forwarded there. `/api/og` with the same
query renders the 1200×630 PNG preview used by those tags. Hook text is
capped at 400 characters and escaped; nothing is stored server-side.

## Errors and operations

- 400: invalid input or upstream bad request.
- 403: request from another website, or a Pro action without a Pro key.
- 429: a usage limit (see the `code`), or all Gemini keys rate-limited.
- 500: no server API key configured.
- 502: invalid model output, grounding failure, or upstream failure.
- 503: usage counters unavailable, or the waitlist is closed.

Gemini calls use a response schema (so replies keep the expected shape), a
25-second overall timeout, and for streams an 8-second idle timeout; a
timeout returns 504 or is retried within the request's attempt budget.
Keys rotate on upstream 429 responses, and a key that was rate-limited rests
for 30 seconds to 10 minutes (longer if Gemini asks) before it is tried again;
when every key is resting the request returns `busy` without calling Gemini.
When the AI itself is overloaded (500, 502 or 503), the server waits 1 second,
then 2.5 seconds, and tries again before it gives up with a 502.
The four AI functions have a 60-second maximum duration. Local Vite
development serves the same routes through the same limit code.

With `AI_PROVIDER=claude` and `ANTHROPIC_API_KEY` set, the same routes call
Claude instead, with the same schemas, time limits and budget.

## Data in the browser

A guest's work is kept in localStorage under `hooklab_` keys: profile, today's
ideas, saved ideas, dismissed ideas, scripts (50) with earlier versions (10 each, 60
in all), filming notes and post texts of each script, pasted transcripts, calendar, chat, results, voice, history, saved hooks and draft. Each reader (`src/utils/workspace.ts`) keeps what is valid
and drops the rest. Tabs share the data. The backup file holds all of it except
the draft and the Pro key. Saved hooks use `hooklab_saved_hooks_v1` and stop at 200.

An account's browser-only data uses the same names with the account's id in front:
`hooklab_account_<id>_chat` and so on, and `hooklab_account_<id>_team_<id>_chat` while a
team is open.

## Data in an account

Projects, Creator DNA, scripts, filming notes, post texts, the calendar, research, ideas,
hooks, settings, history, teams and brand deals go straight from the browser to Supabase,
where row level security decides what each account may do. The tables are described in
[ARCHITECTURE.md](ARCHITECTURE.md). Copy, CSV and PNG exports are made in the
browser.
