/** Shared control styles for the workspace, so every page has one button. */
const focus =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';

export const primaryButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-amber px-4 text-sm font-semibold text-bg transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-secondary disabled:hover:brightness-100 ${focus}`;

export const secondaryButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-white/15 px-4 text-sm font-medium text-primary transition hover:border-cyan/60 hover:text-cyan disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;

/** The next step on a repeated item, where a solid button would shout. */
export const accentButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-amber/50 px-4 text-sm font-semibold text-amber transition hover:border-amber hover:bg-amber/10 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;

export const quietButton = `inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-secondary transition-colors hover:text-cyan disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:font-semibold aria-pressed:text-amber ${focus}`;

export const iconButton = `grid h-11 w-11 shrink-0 place-items-center rounded-md border border-white/10 text-secondary transition hover:border-cyan/50 hover:text-cyan ${focus}`;

/** The same without a box, for a button inside a row or a header. */
export const plainIconButton = `grid h-11 w-11 shrink-0 place-items-center rounded-md text-secondary transition hover:bg-white/5 hover:text-cyan disabled:cursor-not-allowed disabled:opacity-40 ${focus}`;

export const textLink = `text-amber underline underline-offset-4 transition-colors hover:text-primary ${focus}`;

export const dangerButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-red/70 px-4 text-sm font-semibold text-red transition hover:bg-red/10 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;

export const field =
  'min-h-11 w-full min-w-0 rounded-md border border-white/15 bg-bg/60 px-3 text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-cyan focus:ring-2 focus:ring-cyan/30 disabled:opacity-60';

export const fieldLabel = 'mb-2 block text-sm font-medium text-secondary';

export const sectionTitle = 'font-display text-xl font-semibold text-primary';

export const textArea = `${field} py-2.5 leading-6`;

export const ideaGrid =
  'grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]';
