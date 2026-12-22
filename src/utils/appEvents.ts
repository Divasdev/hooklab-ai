import type { AppEvent } from '../types/events';
import { getLicenseKey } from './account';

type PrivacySignals = Navigator & { globalPrivacyControl?: boolean };

/** Browsers that ask not to be tracked are left out, even of plain totals. */
const wantsPrivacy = (): boolean =>
  navigator.doNotTrack === '1' ||
  (navigator as PrivacySignals).globalPrivacyControl === true;

/**
 * Adds one to an anonymous daily total. The server only accepts the names and
 * details listed in types/events, so nothing a creator typed can be sent.
 */
export const countEvent = (event: AppEvent, detail?: string): void => {
  try {
    if (wantsPrivacy()) return;
    const key = getLicenseKey();
    void fetch('/api/account', {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        ...(key ? { 'X-HookLab-License': key } : {}),
      },
      body: JSON.stringify({ action: 'event', event, detail }),
    }).catch(() => undefined);
  } catch {
    /* Counting must never break the product. */
  }
};
