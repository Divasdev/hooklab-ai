import type { Session } from '@supabase/supabase-js';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';

import { accountsAvailable } from '../config/supabase';
import { AuthContext, type Auth, type AuthState } from '../hooks/useAuth';
import {
  getAccountId,
  readStoredAccountId,
  sessionKey,
  setAccountId,
} from '../lib/accountScope';
import { getSupabase } from '../lib/supabase';
import { signOut as endSession } from '../services/authService';

const patience = 8000;

const describe = (session: Session): AuthState => ({
  status: 'signedIn',
  user: {
    id: session.user.id,
    email: session.user.email ?? '',
    hasPassword:
      session.user.identities?.some(({ provider }) => provider === 'email') ??
      session.user.app_metadata.provider === 'email',
  },
  ended: null,
});
const signedOut: AuthState = { status: 'signedOut', user: null, ended: null };

/**
 * Who is signed in, for the whole site. Guests never load any of the account
 * code: the provider only connects when this browser holds a sign-in, or when a
 * sign-in page asks for it.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() =>
    readStoredAccountId() ? { ...signedOut, status: 'loading' } : signedOut,
  );
  const current = useRef(state);
  const leaving = useRef(false);
  const listening = useRef(false);

  const apply = useCallback((next: AuthState): void => {
    const nextId = next.user?.id ?? null;
    if (nextId !== getAccountId()) {
      // Take the old account's pages off the screen first. Otherwise a timer in
      // them could still save a draft, and it would land in the new account.
      flushSync(() => setState({ ...signedOut, status: 'loading' }));
      setAccountId(nextId);
    }
    current.current = next;
    setState(next);
  }, []);

  const applySession = useCallback(
    (session: Session | null): void => {
      if (session) {
        leaving.current = false;
        apply(describe(session));
        return;
      }
      const wasSignedIn = current.current.status === 'signedIn';
      apply({
        ...signedOut,
        ended: leaving.current
          ? 'left'
          : wasSignedIn || current.current.status === 'loading'
            ? 'expired'
            : current.current.ended,
      });
    },
    [apply],
  );

  const connect = useCallback(async (): Promise<void> => {
    if (!accountsAvailable) return;
    let timer: number | undefined;
    const tooSlow = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('timeout')), patience);
    });
    try {
      const { auth } = await Promise.race([getSupabase(), tooSlow]);
      const { data, error } = await Promise.race([auth.getSession(), tooSlow]);
      if (error && readStoredAccountId()) throw error;
      applySession(data.session);
      if (!listening.current) {
        listening.current = true;
        // Signing out or in on another tab arrives here too.
        auth.onAuthStateChange((event, session) => {
          if (event === 'INITIAL_SESSION') return;
          // Someone working as a guest while the service was down is not
          // pulled into their account halfway through.
          if (current.current.status === 'unreachable') return;
          applySession(session);
        });
      }
    } catch {
      apply({ ...signedOut, status: 'unreachable' });
    } finally {
      window.clearTimeout(timer);
    }
  }, [apply, applySession]);

  useEffect(() => {
    if (!accountsAvailable) return;
    if (readStoredAccountId()) void connect();
    // A guest's tab has no account code running, so it watches storage itself.
    const onStorage = (event: StorageEvent): void => {
      if (event.key === sessionKey && !listening.current && event.newValue) {
        void connect();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [connect]);

  const signOut = useCallback(async (): Promise<void> => {
    leaving.current = true;
    await endSession().catch(() => undefined);
    applySession(null);
    leaving.current = false;
  }, [applySession]);

  const value = useMemo<Auth>(
    () => ({ ...state, connect, signOut }),
    [state, connect, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
