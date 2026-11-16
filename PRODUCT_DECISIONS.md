# Feature Fit Filter - HookLab.AI

## Passes (fits the hook-specialist product)
- Hook history / saved favorites
- Export variants (CSV, script notes, image export)
- Platform-specific hook tuning (TikTok/Reels/Shorts/etc.)
- Score explanations and breakdowns
- Before/after hook comparisons
- Template library / example scripts

## Fails (dilutes the core product, belongs to a different tool)
- Generic caption generator
- Full social media scheduler
- AI thumbnail generator
- Full ChatGPT-style scriptwriter as the CORE product
  (a downstream "expand this hook into a script outline"
  feature is fine - see Phase 3 roadmap - but a general
  scriptwriter as the main offering competes directly with
  ChatGPT/Jasper and dilutes the hook-specialist positioning)

Use this filter before adding any new feature request to the roadmap.

## Architecture Decision — Zero Gating (Local-First)
- **Zero Gating**: The app is 100% functional with zero barriers to entry (generate, roast, compare, and history all work locally in the browser). No account, email or card is ever required to use it.
- **Daily allowance (Nov 2026)**: To protect the shared AI quota, each visitor gets a daily allowance (see `src/types/plans.ts`). This is a fair-use limit, not a sign-up wall. Pro raises it with a signed key instead of an account, so the no-login rule still holds.
- **Home page (Nov 2026)**: `/` explains the product and `/app` is the tool. The home page must always offer a one-step way into the tool.
- **History Storage**: LocalStorage-backed history with zero external database dependencies.
- **Client Privacy**: User scripts are processed strictly in ephemeral memory without persistent server-side logging.


