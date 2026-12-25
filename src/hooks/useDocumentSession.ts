import { useEffect, useState, useSyncExternalStore } from 'react';

import { getWorkspaceId } from '../lib/accountScope';
import {
  openDocumentSession,
  type DocumentSession,
  type DocumentState,
  type SaveDocument,
  type Stored,
  type Unsaved,
} from '../utils/documentSession';
import type { LocalStore } from '../utils/localStore';

/** Work that is saved while it is done; see utils/documentSession. */
export const useDocumentSession = <T>(
  id: string,
  stored: Stored<T>,
  options: {
    save: SaveDocument<T>;
    unsaved: LocalStore<Unsaved<T>[]>;
    onSaved?: (stored: Stored<T>) => void;
  },
): { session: DocumentSession<T>; state: DocumentState<T> } => {
  const [session] = useState(() => {
    const owner = getWorkspaceId();
    return openDocumentSession(id, stored, {
      ...options,
      isOwner: () => getWorkspaceId() === owner,
    });
  });
  const state = useSyncExternalStore(session.subscribe, session.getState);

  useEffect(() => session.refresh(stored), [session, stored]);
  useEffect(() => {
    session.open();
    // Closing a phone app gives no other warning than this.
    const onHide = (): void => void session.flush();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      session.close();
    };
  }, [session]);

  // Everything else is kept in this browser, so nothing else needs a warning.
  const { atRisk } = state;
  useEffect(() => {
    if (!atRisk) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [atRisk]);

  return { session, state };
};
