/** Pages only an account can open. The app itself, under /app, is for everyone. */
export const accountPaths = [
  '/dashboard',
  '/studio/hooks',
  '/projects',
  '/projects/:projectId',
  '/creator-profile',
  '/settings',
  '/onboarding',
] as const;

/** Whether the address belongs to the app, which keeps each page's own place. */
export const isAppPath = (pathname: string): boolean =>
  /^\/(app(\/|$)|(dashboard|studio\/hooks|creator-profile|settings|onboarding)\/?$|projects(\/[^/]*)?\/?$)/.test(
    pathname,
  );

export const isOpenAppPath = (pathname: string): boolean =>
  /^\/app(\/|$)/.test(pathname);

export const isAuthPath = (pathname: string): boolean =>
  /^\/(login|signup|forgot-password|reset-password|auth\/callback)\/?$/.test(
    pathname,
  );

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** An id from the address bar, or null when it can't be one. */
export const readId = (value: string | null | undefined): string | null =>
  value && uuid.test(value) ? value : null;

export const projectPath = (id: string): string => `/projects/${id}`;
export const studioPath = (projectId?: string | null): string =>
  projectId ? `/studio/hooks?project=${projectId}` : '/studio/hooks';
