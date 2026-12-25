# HookLab.AI development brief for Claude Code

Use this brief when the owner asks you to run it. You are the engineer implementing Phases 2 through 7 in the existing HookLab.AI repository. Phase 1 is already in the tree. Start with Phase 2, verify it, then continue in order through Phase 7. The owner will handle external setup in Phase 8.

## Working agreement

1. Build the features, run them, inspect the interface, fix failures and document the results. A plan alone is insufficient. Finish each phase's working user journey before broadening it. Continue automatically between phases. Do not wait for the owner to install tools, supply credentials, configure services or approve routine implementation choices.
2. Work locally. Install necessary project dependencies and test tooling yourself within the available permissions. Keep the lockfile consistent. Leave the owner's environment files, unrelated changes and Git history intact. Do not commit, push, deploy, provision remote services, migrate remote data, spend money, use real AI credits, send invitations or emails, post content, or initiate real charges.
3. Build the real integration code for the agreed features now. When an external service needs credentials, use an isolated local implementation or test fixtures to exercise its contract. Keep those substitutes out of production. Missing credentials go on the Phase 8 list without interrupting other work. Production must accurately communicate unavailable capabilities and keep manual workflows usable.
4. Maintain `docs/BUILD_PROGRESS.md` with the active phase, acceptance criteria, completed work, migration names, commands and actual results, open issues and the exact next task. Update it after each working milestone and before a context reset. On resume, reconcile it with the files and tests, then continue at the first unfinished step. Keep the Phase 8 handoff in `docs/PHASE_8_SETUP.md` as you go. Give brief milestone updates without asking the owner to do setup.
5. If a genuine blocker survives reasonable alternatives, record the specific failure, preserve the working system and advance independent work. Distinguish implemented, verified locally, and awaiting live verification. Do not mark a phase complete based on screens, placeholders or skipped tests.

## Start from the actual Phase 1 implementation

Inspect Git status and applicable repository instructions. Read `PRODUCT_DECISIONS.md`, `docs/PHASE_1_IMPLEMENTATION.md`, `docs/ARCHITECTURE.md`, `docs/API_REFERENCE.md`, `docs/PHASE_1_TESTING.md` and the relevant code. Run a baseline `npm run check`. Keep existing failures separate from regressions.

- Today's ideas, Create, Ask, Week plan, Library, My Voice, results, Creator DNA, projects, cloud saves and the account shell already exist. Follow their data from the screen to storage before editing. Extend these features in place. Avoid parallel versions of the same studio, profile, calendar or chat.
- Keep React, TypeScript, Vite, Tailwind, React Router, TanStack Query, Supabase and the existing Vercel handlers. Follow the screen → hook → service pattern. Preserve the mounted pages in `src/App.tsx` so navigation during a request works. Update `src/config/routes.ts`, `src/App.tsx`, `vercel.json`, route tests, return paths and analytics redaction together when adding pages. Preserve public prerendering, old links, shared cards and current guest workflows.
- Preserve the design language and shared UI primitives. Use real empty, loading, saving, failure, retry and recovery states. Keep primary actions visible on phones. Support keyboard use, focus restoration, reduced motion and both themes. Avoid placeholder navigation, fabricated activity and unrelated redesigns.
- Keep existing guest access, Pro keys, quotas and privacy choices. New work must respect user, project and later workspace boundaries. Drop late responses after switches. Keep guest and account storage separate. Make imports opt-in, repeatable and non-destructive. Never upload license keys or silently copy guest data. Honor history-off and distinguish explicit project saves from passive history.
- Add numbered SQL migrations after existing ones. Preserve existing migration files. Include constraints, indexes, ownership checks, row-level policies and cross-owner relationship tests. Update `scripts/database.test.mjs`, run `npm run db:types` and `npm run db:check`. Never hand-edit generated database types. Test a clean install and an upgrade with populated Phase 1 records.
- Reuse `src/server/routes.ts`, `src/server/studio.ts`, `src/services/studioApi.ts`, `src/types/studio.ts` and the shared Gemini and Claude paths. Keep new AI operations server-side, validated, bounded and metered. Use existing quota categories where appropriate. Document any new allowance as a configurable assumption. Preserve timeouts, retries, budget enforcement, failure refunds and the existing streaming contract. Never trust client-supplied plans or identity. Never send unnecessary personal data or log creator text.

## First milestone — development with no owner setup

Reuse `scripts/supabase-local.mjs` and `scripts/site-with-accounts.mjs`. The project already runs migrations and access policies locally with PGlite. Its simulated auth, storage and REST services are limited. Extend them only where needed and keep real provider code in the application.

Provide a single `npm run dev:local` command, run it yourself and verify it. It should start the local account service and Vite on loopback, pass temporary settings to child processes, show the local URL and test sign-in method, and shut everything down cleanly. No owner-managed credentials, Docker, edits to `.env.local` or hosted Supabase project should be needed. Make temporary data lifetime clear. Keep regular guest mode working with Supabase unset.

Use deterministic, clearly labelled local fixtures for AI and later external services. Keep the real UI, request validation, quota logic, storage and authorization in the test path wherever possible. Isolate test credentials and block live provider traffic in local tests. Test that a production build cannot enable local auth, simulated billing or sample AI through a URL or browser setting.

## Phase 2 — Ideas, Hook Studio and Script Studio

The first deliverable is a complete path from a rough idea to a script the creator can rehearse, edit, save and reopen without copying text between pages.

### 2.1 Improve the existing idea workflow

- Extend Today, IdeaCard, Library and the existing ideas action. Support a topic, audience question or existing idea as the starting point. Offer a fresh angle, a series and a choice of effort or content goal. Respect Creator DNA, platform, English, Hinglish and Hindi, dismissed titles and already saved ideas.
- Retain the useful existing idea fields, including the shot suggestions, creator details still needed and numbers to verify. Allow manual creation, edit, save, search, filter, dismiss, restore and regenerate a single idea while preserving the others.
- Add working actions to create or attach to a project, open Hook Studio, or start a script. Carry the idea, platform, language, user-supplied facts and existing project identity through those actions. Repeated clicks and retries must not duplicate projects. Guests can continue with a browser draft.

### 2.2 Improve the existing Hook Studio

- In Create, add a compact view, sorting by estimated speaking time and existing score dimensions, and a two-hook shortlist directly on results. Show both choices together and reuse Compare. Support short valid hooks by aligning client and server validation. Keep the original result set accessible after comparing.
- Add inline manual editing, live timing, undo, a bounded custom rewrite instruction and one-hook regeneration. Let users lock favorites during batch regeneration. Preserve current overlays, visuals and scores only while they apply. After text changes, flag or clear outdated model judgments and offer explicit refresh.
- Support choosing a final hook from Generate, Roast, Compare or a manual edit. Reuse the existing project selection operation. Offer **Write script** directly on the chosen hook. Keep copy, practice, sharing, export, timing and the existing quick outline action available.

### 2.3 Build Script Studio

- Provide a guest editor at `/app/scripts` and an account view at `/studio/scripts` with project context. Use one editor. Add entry points from ideas, a selected hook, an existing outline, a project and a blank page. Make saved work easy to resume from Home and Library.
- Start with Shorts, Reels and TikTok. Offer 15, 30, 45, 60 and 90 second targets, language, tone, format, audience, goal and optional CTA. Follow existing preference precedence. Use the selected hook verbatim by default. If the project hook changes later, offer an explicit replacement and preserve the creator's edits.
- Generate a structured script with stable scene IDs, opening, body, payoff and optional CTA. Each scene includes editable spoken text, on-screen text, visual direction and an estimated duration. Show total time, word count and how much the script exceeds or falls short of the target. Recalculate timing during manual edits. Label estimates honestly.
- Support adding, removing, duplicating and reordering scenes, including keyboard controls. Offer a focused text view, a scene view, and AI edits to one selected scene. Include shorten, clarify, make conversational and custom direction. Preview the change, accept or discard it, and safeguard all other scenes. Never overwrite a newer edit with a delayed reply.
- Add debounced autosave, visible save status, recovery after reload, version snapshots before AI replacements, restore, copy spoken text and export production notes as Markdown or plain text. Prevent silent loss on concurrent edits and failed saves. Allow a complete manual workflow when AI is unavailable.
- Keep factual claims tied to creator-provided material. Request missing personal details through editable prompts. Flag unsupported figures across all three languages. Never invent a personal experience, price, performance metric or supposedly live trend.

### 2.4 Connect storage and verify Phase 2

Persist scripts, versions and saved ideas for accounts. Extend existing import, backup, deletion and workspace export behavior. Keep the guest editor usable without an account. Sync My Voice, week plans and results with explicit consent as their respective features are touched, by Phase 5 at the latest. Keep raw voice samples and private chat local unless the creator explicitly chooses otherwise. Update privacy copy to match actual behavior.

Before moving on, exercise this example in an automated browser test at phone and desktop widths. A Hinglish travel creator enters a Jaipur weekend idea, compares two hooks, edits one, selects it, generates a 30-second script, replaces only the second scene, restores a version, refreshes and exports. Verify the same project reopens correctly, a second user sees none of it, guest drafts survive refresh and a late response cannot change another project. Also cover a Hindi script and an English manual-only workflow.

## Phase 3 — Production tools

Turn the approved script into a recording workspace linked to its scene IDs. Build a 9:16 opening preview with editable text placement, platform guides, optional local background and timed playback. Build a scene storyboard, shot list, B-roll suggestions, equipment constraints, checklists and take notes. Extend the existing practice timer into a full-script teleprompter with speed, size, pause, resume and scene navigation. Offer printable or downloadable shooting notes.

Verify that reordering and revising scenes preserves the correct shot notes, that phone controls remain usable and that production changes survive reopening. Make any optional media handling explicit and keep private files private.

## Phase 4 — Calendar, repurposing and weekly planning

Extend Week plan and its existing calendar export into list, week and month views with drafts, projects, dates, timezone, status and accessible rescheduling. Build **Create my week** from publishing goals, available recording time, topics and existing work. Preview proposed changes and apply only selected items. Retrying must not duplicate entries.

From an approved script or transcript, produce editable platform-specific short scripts, captions, titles, carousel copy and a publishing checklist. Keep each derivative linked to its source. Support copying, exporting and marking published. Keep scheduling inside HookLab. Do not publish to social platforms. Verify day boundaries, timezone changes, duplicate prevention, exports and recovery after an interrupted save.

## Phase 5 — Research, analytics and Creator Copilot

Extend Ask and the existing results workflow. Build project research notes from supplied text, source links and dated excerpts. Provide a configurable research integration with a working manual source path. Only label sources as consulted when content was actually retrieved. Show citations for factual suggestions and explicitly distinguish missing evidence.

Support manual performance entry and validated CSV import with column mapping, preview, duplicate detection and corrections. Connect metrics to the published project and exact hook used. Show counts, comparable periods and sample sizes. Handle missing values and sparse data honestly. Produce an actionable weekly review grounded in the creator's own records.

Let Ask use authorized project context to propose a new idea, revised scene or calendar change. Show the proposed action, require acceptance before mutation, and support undo where feasible. Verify that an imported result can inform the next idea with a visible explanation. Test missing sources and access boundaries between accounts.

## Phase 6 — Subscriptions and entitlements

Keep existing free use and signed Pro keys operational. Implement account-aware authorization for paid features and server-side session verification for protected API operations. Preserve guest limits and prevent duplicate quota allocation across identity changes. Centralize entitlements. Build plan comparison, checkout initiation, subscription status, cancellation management and billing history where supported.

Implement one real provider adapter. Prefer an existing provider choice in the repo, otherwise use Razorpay as the provisional choice for the India-focused product. Verify the provider's current official documentation before integration. Keep prices, product IDs and credentials configurable. Keep live checkout disabled pending Phase 8. Never grant paid access based on a browser success page.

Use a local billing simulator and test fixtures to exercise verified webhook processing, retries, duplicate and out-of-order events, renewal, failure, cancellation, expiry and refunds. Keep privileged operations narrowly scoped and server-only. Give the owner a list of business decisions for Phase 8 without inventing final prices or accepting payments.

## Phase 7 — Teams, agencies and brand deals

Extend the existing personal workspace with optional teams, multiple creator profiles, role-based permissions, expiring invitations, assignments, comments, review and approval. Support owner, admin, editor and viewer roles with an explicit permission matrix. Include revocation and restricted client review links. Keep existing records private by default. Require an explicit action to share or move personal work.

Build a brand deal pipeline with contacts, briefs, deliverables linked to projects, due dates, payment status, currency-aware totals and media kit export from approved data. Use a local mail capture service for invitations. Do not send real messages or move money.

Test with two independent teams and a private account. Verify membership removal, revoked links, role changes, ownership transfer, private exports and protection against cross-workspace reads or writes. Exercise the full flow from an assigned brand brief through approved script, deliverable and recorded payment status. Verify existing personal projects and guest behavior still work.

## Quality checks at every phase

- Add automated tests for each new workflow, data change and important failure mode. Include the relevant suites in the standard checks. Run `npm run check`, `npm run test:ui:accounts` and `npm run test:ui` with the required local site running. Use the repository's Playwright setup. Do not weaken existing assertions to force a pass.
- Inspect the affected screens at 375, 768, 1024 and 1440 pixels. Fix clipping, navigation, loading and keyboard problems. Verify direct links, refresh, browser back, guest mode, account switching, offline failures and expired sessions. Keep a concise record of results and any checks that could not run.
- Update architecture, API, privacy, product, test and environment documentation as behavior changes. Keep placeholder values in `.env.example`. Provide local checks that identify missing configuration by name without printing secret values.

## Phase 8 — owner handoff only

After Phase 7, run the complete local regression suite and review the diff. Finish one ordered checklist in `docs/PHASE_8_SETUP.md`. Include Phase 1's outstanding setup too. Separate required launch steps from optional integrations and list dependencies in order.

For each external service, give the owner the exact provider settings, variable names, where values belong, callback and webhook paths, test versus production choices, verification steps, expected results and recovery instructions. Include Supabase migrations and storage, auth redirects, email and Google OAuth, AI providers, usage counters, research, billing, team invitations, Vercel, domain settings, privacy and launch checks as applicable. Include a two-account staging walkthrough, sandbox payment checklist, backup and rollback plan. Identify which steps need owner credentials, business decisions or live validation.

End with a concise report of shipped code, locally verified journeys, failures, unverified integrations and the path to the single Phase 8 checklist. Leave all external activation and deployment for the owner.
