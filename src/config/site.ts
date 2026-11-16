const setting = (value: string | undefined): string => value?.trim() ?? '';

/**
 * Public settings. The three VITE_ values are optional and are set in
 * .env.local or the Vercel project; see .env.example.
 */
export const site = {
  name: 'HookLab.AI',
  url: 'https://hooklab-ai.vercel.app',
  /** Payment link for Pro. When empty, Pro shows the waitlist instead. */
  checkoutUrl: setting(import.meta.env.VITE_PRO_CHECKOUT_URL),
  /** Shown on the Pro plan, e.g. "₹199 / month". Hidden when empty. */
  proPrice: setting(import.meta.env.VITE_PRO_PRICE),
  /** Shown on the legal pages and as the support contact. */
  contactEmail: setting(import.meta.env.VITE_CONTACT_EMAIL),
} as const;
