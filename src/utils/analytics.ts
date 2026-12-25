import { track } from '@vercel/analytics';

/**
 * Product events carry only categories (mode, platform, framework, outcome),
 * never scripts or hook text, in line with the client-privacy decision.
 */
type EventProperties = Record<string, string | number | boolean>;

export type ProductEvent =
  | 'hooks_generated'
  | 'hook_copied'
  | 'hook_saved'
  | 'hook_shared'
  | 'hook_image_saved'
  | 'hook_rewritten'
  | 'outline_built'
  | 'script_written'
  | 'script_exported'
  | 'practice_finished'
  | 'results_exported'
  | 'template_used'
  | 'shared_link_opened'
  | 'landing_cta'
  | 'limit_reached'
  | 'pro_interest'
  | 'waitlist_joined'
  | 'pro_key_added';

export const trackEvent = (
  event: ProductEvent,
  properties?: EventProperties,
): void => {
  try {
    track(event, properties);
  } catch {
    /* Analytics must never break the product. */
  }
};

/**
 * The address as page counts may see it. Queries can hold sign-in codes and
 * shared hooks, and project and deal addresses hold an id, so only campaign
 * tags stay.
 */
export const publicAddress = (address: string): string => {
  const url = new URL(address);
  for (const name of [...url.searchParams.keys()]) {
    if (!/^(utm_[a-z]+|ref)$/.test(name)) url.searchParams.delete(name);
  }
  url.hash = '';
  url.pathname = url.pathname
    .replace(/^\/projects\/.+/, '/projects/id')
    .replace(/^\/deals\/(?!media-kit\/?$).+/, '/deals/id');
  return url.href;
};
