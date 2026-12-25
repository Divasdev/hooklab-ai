import type { IncomingMessage } from 'node:http';

import { getRules } from './billing/config.js';
import { getBillingStore } from './billing/store.js';
import { decideEntitlement, type Entitlement } from './entitlements.js';
import { asAccount, type Visitor } from './limits.js';
import { checkSession } from './session.js';

type Env = Record<string, string | undefined>;

export interface Identity {
  visitor: Visitor;
  entitlement: Entitlement;
  /**
   * The sign-in service or the database didn't answer, so this may be someone
   * with a paid plan who looks like a free visitor.
   */
  unsure: boolean;
}

const free: Entitlement = { plan: 'free', source: 'free', until: null };

/**
 * Who is asking and what they have: a guest, a Pro key, or an account with or
 * without a subscription. Null when a sign-in was sent that isn't valid.
 */
export const identify = async (
  guest: Visitor,
  request: IncomingMessage,
  env: Env = process.env,
  now: number = Date.now(),
): Promise<Identity | null> => {
  const rules = getRules(env, now);
  const byKey = decideEntitlement(
    { keyExpiresAt: guest.license?.expiresAt },
    rules,
  );
  if (byKey.source === 'key') {
    return { visitor: guest, entitlement: byKey, unsure: false };
  }

  const session = await checkSession(request, { env, now });
  if (!session.ok) {
    return session.reason === 'invalid'
      ? null
      : {
          visitor: guest,
          entitlement: free,
          unsure: session.reason === 'unreachable',
        };
  }

  const { userId } = session;
  const store = getBillingStore(env);
  try {
    const subscriptions = store ? await store.access(userId) : [];
    const entitlement = decideEntitlement({ subscriptions }, rules);
    return {
      visitor: asAccount(guest, userId, entitlement.plan, env),
      entitlement,
      unsure: false,
    };
  } catch {
    console.warn("[HookLab] Could not check an account's plan.");
    return {
      visitor: asAccount(guest, userId, 'free', env),
      entitlement: free,
      unsure: true,
    };
  }
};
