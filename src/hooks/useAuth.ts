import { createContext, useContext } from 'react';

export interface AuthUser {
  id: string;
  email: string;
  /** False for people who only ever used Google. */
  hasPassword: boolean;
}

export type AuthStatus =
  /** A stored sign-in is being checked. */
  | 'loading'
  | 'signedIn'
  | 'signedOut'
  /** Someone was signed in, but the service didn't answer. */
  | 'unreachable';

export interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  /** Why there is no session, so the next page can say the right thing. */
  ended: 'left' | 'expired' | null;
}

export interface Auth extends AuthState {
  /** Checks for a session again, e.g. after signing in or coming back online. */
  connect: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const guest: Auth = {
  status: 'signedOut',
  user: null,
  ended: null,
  connect: () => Promise.resolve(),
  signOut: () => Promise.resolve(),
};

/** Pages written at build time have no provider: they show the guest view. */
export const AuthContext = createContext<Auth>(guest);

export const useAuth = (): Auth => useContext(AuthContext);
