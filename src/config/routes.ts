/** Pages only an account can open. The app itself, under /app, is for everyone. */
export const accountPaths = [
  '/dashboard',
  '/studio/hooks',
  '/studio/scripts',
  '/projects',
  '/projects/:projectId',
  '/deals',
  '/deals/media-kit',
  '/deals/:dealId',
  '/creator-profile',
  '/settings',
  '/onboarding',
  '/team',
] as const;

/** Whether the address belongs to the app, which keeps each page's own place. */
export const isAppPath = (pathname: string): boolean =>
  /^\/(app(\/|$)|(dashboard|studio\/(hooks|scripts)|creator-profile|settings|onboarding|team)\/?$|(projects|deals)(\/[^/]*)?\/?$)/.test(
    pathname,
  );

export const isOpenAppPath = (pathname: string): boolean =>
  /^\/app(\/|$)/.test(pathname);

export const isAuthPath = (pathname: string): boolean =>
  /^\/(login|signup|forgot-password|reset-password|auth\/callback)\/?$/.test(
    pathname,
  );

/** Opened by people without an account, with a secret behind the "#". */
export const isLinkPath = (pathname: string): boolean =>
  /^\/(join|review)\/?$/.test(pathname);

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** An id from the address bar, or null when it can't be one. */
export const readId = (value: string | null | undefined): string | null =>
  value && uuid.test(value) ? value : null;

export const dealsPath = '/deals';
export const mediaKitPath = '/deals/media-kit';
export const dealPath = (id: string): string => `/deals/${id}`;
export const projectPath = (id: string): string => `/projects/${id}`;
/** The script list, or one script. Guests and accounts have their own address. */
export const scriptsPath = (hasAccount: boolean, id?: string): string =>
  `${hasAccount ? '/studio/scripts' : '/app/scripts'}${id ? `?script=${id}` : ''}`;
/** Where the same script is planned and filmed instead of written. */
export const filmPath = (hasAccount: boolean, id: string): string =>
  `${scriptsPath(hasAccount, id)}&view=film`;
/** And where its captions, titles and slides are written. */
export const postPath = (hasAccount: boolean, id: string): string =>
  `${scriptsPath(hasAccount, id)}&view=post`;
/** The same for a transcript that was pasted in. */
export const transcriptPath = (hasAccount: boolean, id: string): string =>
  `${scriptsPath(hasAccount)}?transcript=${id}`;
/** One planned video, open in the calendar. */
export const entryPath = (id: string): string =>
  `/app/plan?entry=${encodeURIComponent(id)}`;
export const studioPath = (projectId?: string | null): string =>
  projectId ? `/studio/hooks?project=${projectId}` : '/studio/hooks';
