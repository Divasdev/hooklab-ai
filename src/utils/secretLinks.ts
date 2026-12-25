/**
 * Links with a secret in them: an invitation to a team and a client's review
 * page. The secret comes after "#", which browsers never send to a server, and
 * it leaves the address bar as soon as the page has read it.
 */
const secret = /^[0-9a-f]{64}$/;

export const joinLink = (token: string): string =>
  `${window.location.origin}/join#${token}`;
export const reviewLink = (token: string): string =>
  `${window.location.origin}/review#${token}`;

export const readSecret = (hash: string): string | null => {
  const token = hash.replace(/^#/, '').trim();
  return secret.test(token) ? token : null;
};

// Not "hooklab_…": those keys can be backed up, and this must not leave with one.
const waitingKey = 'hooklab-invitation';
/** As long as an invitation lasts at most. */
const waitingTime = 7 * 24 * 60 * 60 * 1000;

/** Kept while someone signs in or confirms their address, often in a new tab. */
export const keepInvitation = (token: string): void => {
  try {
    localStorage.setItem(waitingKey, JSON.stringify({ token, at: Date.now() }));
  } catch {
    /* They open the link once more after signing in. */
  }
};

export const waitingInvitation = (): string | null => {
  try {
    const stored = JSON.parse(localStorage.getItem(waitingKey) ?? 'null') as {
      token?: unknown;
      at?: unknown;
    } | null;
    if (
      typeof stored?.token === 'string' &&
      typeof stored.at === 'number' &&
      Date.now() - stored.at < waitingTime
    ) {
      return readSecret(stored.token);
    }
    localStorage.removeItem(waitingKey);
  } catch {
    /* Nothing is waiting then. */
  }
  return null;
};

export const forgetInvitation = (): void => {
  try {
    localStorage.removeItem(waitingKey);
  } catch {
    /* It runs out by itself. */
  }
};
