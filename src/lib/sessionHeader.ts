import { getAccountId } from './accountScope';
import { getSupabase } from './supabase';

/**
 * Proof of who is signed in, for this site's own API. The server checks it and
 * takes the account from it; an account id is never sent by itself. Empty for a
 * guest, who also never loads the sign-in code for this.
 */
export const sessionHeader = async (): Promise<Record<string, string>> => {
  const accountId = getAccountId();
  if (!accountId) return {};
  try {
    // Renews it first when it is about to run out.
    const { data } = await (await getSupabase()).auth.getSession();
    // In the middle of changing accounts, neither one's token is the right one.
    return data.session?.user.id === accountId && getAccountId() === accountId
      ? { Authorization: `Bearer ${data.session.access_token}` }
      : {};
  } catch {
    return {};
  }
};
