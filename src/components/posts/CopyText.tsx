import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';

import { copyToClipboard } from '../../utils/clipboard';
import { showToast } from '../../utils/toast';
import { quietButton } from '../styles';

/** Copies one text and says so on the button. */
export function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      disabled={!text.trim()}
      onClick={() =>
        void copyToClipboard(text).then((done) => {
          setCopied(done);
          if (!done)
            showToast("Copying didn't work here.", { tone: 'problem' });
        })
      }
      className={quietButton}
    >
      {copied ? (
        <Check size={16} aria-hidden="true" />
      ) : (
        <Copy size={16} aria-hidden="true" />
      )}
      {copied ? 'Copied' : label}
    </button>
  );
}
