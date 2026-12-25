/** Pages someone may be sent to after signing in. */
const pages =
  /^\/(dashboard|studio\/(hooks|scripts)|projects(\/[0-9a-f-]{36})?|deals(\/([0-9a-f-]{36}|media-kit))?|creator-profile|settings|onboarding|team|join|app(\/[a-z]+)?)\/?([?#].*)?$/;

export const homePath = '/dashboard';

/**
 * A return address comes from the address bar, so anyone can write one. Only
 * pages of this app are accepted; everything else goes to the workspace home.
 */
export const safeReturnPath = (value: unknown): string => {
  if (typeof value !== 'string' || value.length > 500) return homePath;
  try {
    const here = 'https://hooklab.invalid';
    const url = new URL(value, here);
    const path = `${url.pathname}${url.search}${url.hash}`;
    return url.origin === here && value.startsWith('/') && pages.test(path)
      ? path
      : homePath;
  } catch {
    return homePath;
  }
};

export const signInPath = (returnTo: string): string => {
  const path = safeReturnPath(returnTo);
  return path === homePath
    ? '/login'
    : `/login?next=${encodeURIComponent(path)}`;
};

const waitingKey = 'hooklab-return-path';
const waitingTime = 60 * 60 * 1000;

/** Kept while someone is at Google or in their inbox. A path, nothing else. */
export const rememberReturnPath = (path: string): void => {
  try {
    localStorage.setItem(
      waitingKey,
      JSON.stringify({ path: safeReturnPath(path), at: Date.now() }),
    );
  } catch {
    /* They land on the workspace home instead. */
  }
};

export const takeReturnPath = (): string => {
  try {
    const stored = JSON.parse(localStorage.getItem(waitingKey) ?? 'null') as {
      path?: unknown;
      at?: unknown;
    } | null;
    localStorage.removeItem(waitingKey);
    return typeof stored?.at === 'number' &&
      Date.now() - stored.at < waitingTime
      ? safeReturnPath(stored.path)
      : homePath;
  } catch {
    return homePath;
  }
};
