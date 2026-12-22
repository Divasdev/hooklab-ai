import { useEffect, useState, type ReactNode } from 'react';

import { AuthProblem } from '../../services/authService';
import { Notice } from '../Notice';
import { secondaryButton } from '../styles';

/** Supabase sends at most one email a minute to the same address. */
const waitSeconds = 60;

interface InboxNoticeProps {
  children: ReactNode;
  onResend: () => Promise<void>;
}

/** "Look in your inbox", with a way to get the email again. */
export function InboxNotice({ children, onResend }: InboxNoticeProps) {
  const [wait, setWait] = useState(waitSeconds);
  const [problem, setProblem] = useState('');
  const [sentAgain, setSentAgain] = useState(false);

  useEffect(() => {
    if (wait === 0) return;
    const timer = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  return (
    <div className="space-y-5 text-sm leading-6 text-secondary">
      <div role="status">{children}</div>
      {problem ? <Notice>{problem}</Notice> : null}
      <button
        type="button"
        disabled={wait > 0}
        onClick={() => {
          setWait(waitSeconds);
          setProblem('');
          onResend().then(
            () => setSentAgain(true),
            (error: unknown) => {
              setSentAgain(false);
              setProblem(
                error instanceof AuthProblem
                  ? error.message
                  : "That didn't send. Try again.",
              );
            },
          );
        }}
        className={secondaryButton}
      >
        <span className="tabular-nums">
          {wait > 0
            ? `${sentAgain ? 'Sent again. ' : ''}New email in ${wait}s`
            : 'Send it again'}
        </span>
      </button>
    </div>
  );
}
