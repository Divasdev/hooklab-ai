import type { SupabaseClient } from '@supabase/supabase-js';

import { supabaseConfig } from '../config/supabase';
import type { Database } from '../types/database';
import { sessionKey } from './accountScope';

export type Cloud = SupabaseClient<Database>;

let client: Promise<Cloud> | null = null;

/**
 * The one Supabase client. Its code is only downloaded when someone signs in or
 * already is, so guests don't pay for it.
 */
export const getSupabase = (): Promise<Cloud> => {
  if (supabaseConfig.problem) {
    return Promise.reject(new Error(supabaseConfig.problem));
  }
  client ??= import('@supabase/supabase-js')
    .then(({ createClient }) =>
      createClient<Database>(supabaseConfig.url, supabaseConfig.key, {
        auth: {
          storageKey: sessionKey,
          flowType: 'pkce',
          // The callback pages do this themselves, so they can show problems.
          detectSessionInUrl: false,
        },
        // lib/queryClient already tries again. Both together would keep someone
        // waiting for almost half a minute before anything is said.
        db: { retry: false, timeout: 20_000 },
        // The database shows a team's work only to versions that say this, so an
        // older one never lists it among someone's own (private.knows_teams).
        global: { clientInfo: { teams: '1' } },
      }),
    )
    .catch((error: unknown) => {
      // A failed download may work on the next try.
      client = null;
      throw error;
    });
  return client;
};
