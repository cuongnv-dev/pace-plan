import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { onSessionForgotten, storedSession, supabase } from './supabase';

type SessionState = { session: Session | null };

const SessionContext = createContext<SessionState>({ session: null });

/** The signed-in session for the whole app: the stored one at once, then kept in sync by auth events. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(storedSession);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) =>
      // Offline with an expired token, INITIAL_SESSION brings null while the session is still stored: not a sign-out.
      setSession(next ?? (event === 'INITIAL_SESSION' ? storedSession() : null)),
    );
    const stop = onSessionForgotten(() => setSession(null));
    return () => {
      data.subscription.unsubscribe();
      stop();
    };
  }, []);

  return <SessionContext value={{ session }}>{children}</SessionContext>;
}

export const useSession = (): SessionState => use(SessionContext);
