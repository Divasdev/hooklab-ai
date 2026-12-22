import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { accountsAvailable } from '../../config/supabase';
import { useAuth } from '../../hooks/useAuth';
import { AuthProblem, finishRedirect } from '../../services/authService';

type Outcome =
  | { step: 'working' }
  | { step: 'done' }
  /** The address held nothing to finish. */
  | { step: 'nothing' }
  | { step: 'failed'; message: string };

/** Uses the one-time code in the address, once, and takes it out of sight. */
export const useFinishRedirect = (): Outcome => {
  const { connect } = useAuth();
  const navigate = useNavigate();
  const [outcome, setOutcome] = useState<Outcome>({
    step: accountsAvailable ? 'working' : 'nothing',
  });
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !accountsAvailable) return;
    started.current = true;
    const address = window.location.href;
    // A code in the address would stay in the history and in screenshots.
    void navigate(window.location.pathname, { replace: true });
    finishRedirect(address)
      .then(async (session) => {
        if (session) await connect();
        setOutcome({ step: session ? 'done' : 'nothing' });
      })
      .catch((error: unknown) =>
        setOutcome({
          step: 'failed',
          message:
            error instanceof AuthProblem
              ? error.message
              : 'Something went wrong. Start again.',
        }),
      );
  }, [connect, navigate]);

  return outcome;
};
