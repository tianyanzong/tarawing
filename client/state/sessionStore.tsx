'use client';

import {
  createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState,
} from 'react';
import { useUserAuth } from '@/lib/auth';
import { createSaver, loadState } from './persist';
import {
  EMPTY_STATE, sessionReducer, type Drafts, type DraftAction, type SessionAction, type SessionState,
} from './reducer';

interface SessionStore {
  state: SessionState;
  /** False until saved state is restored for whoever is here; forms wait for it. */
  ready: boolean;
  dispatch: (action: SessionAction) => void;
}

const SessionContext = createContext<SessionStore | undefined>(undefined);

/** Browsers can refuse storage outright; the site then works without restore. */
function tabStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function SessionStoreProvider({ children }: { children: React.ReactNode }) {
  const { status, session } = useUserAuth();
  const [state, dispatch] = useReducer(sessionReducer, EMPTY_STATE);
  const [ready, setReady] = useState(false);
  const restored = useRef(false);
  const saver = useRef<ReturnType<typeof createSaver> | null>(null);
  const userId = status === 'authenticated' ? session!.id : null;

  useEffect(() => {
    if (status === 'loading') return;
    if (!restored.current) {
      restored.current = true;
      dispatch({ type: 'restore', state: loadState(tabStorage()) });
    }
    // An unverifiable session is neither signed in nor signed out: leave it be.
    if (status !== 'error') dispatch({ type: 'owner', userId });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- saved drafts can only be read after mount
    setReady(true);
  }, [status, userId]);

  useEffect(() => {
    if (!ready) return;
    saver.current ??= createSaver(tabStorage());
    saver.current.save(state);
  }, [ready, state]);

  // Reloading, leaving and switching apps on a phone all hide the page first.
  useEffect(() => {
    const flush = () => saver.current?.flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      flush();
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, []);

  const value = useMemo(() => ({ state, ready, dispatch }), [state, ready]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionStoreProvider');
  return value;
}

/** One group of form fields and the way to change them. */
export function useDraft<K extends keyof Drafts>(slice: K) {
  const { state, dispatch } = useSession();
  const patch = useCallback((changes: Partial<Drafts[K]>) => {
    dispatch({ type: 'draft', slice, patch: changes } as DraftAction);
  }, [dispatch, slice]);
  return [state.drafts[slice], patch] as const;
}
