import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { copyToClipboard } from '../../utils/clipboard';
import { field, quietButton, secondaryButton } from '../styles';

/** A link that is shown once: only its hash is kept, so it can't be read again. */
export function CopyLink({
  title,
  link,
  children,
  onDone,
}: {
  title: string;
  link: string;
  /** Who it is for and how long it works. */
  children: ReactNode;
  onDone: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The form that made it is gone, so the keyboard moves on to the result.
  useEffect(() => headingRef.current?.focus(), []);

  const copy = async (): Promise<void> => {
    const ok = await copyToClipboard(link);
    setCopied(ok);
    if (!ok) inputRef.current?.select();
  };

  return (
    <section
      aria-label={title}
      className="rounded-lg bg-surface-elevated p-4 sm:p-5"
    >
      <h3
        ref={headingRef}
        tabIndex={-1}
        className="break-words text-base font-semibold text-primary outline-none"
      >
        {title}
      </h3>
      <div className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
        {children}
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          ref={inputRef}
          readOnly
          aria-label="Link"
          value={link}
          onFocus={(event) => event.target.select()}
          className={`${field} font-mono text-xs`}
        />
        <button
          type="button"
          onClick={() => void copy()}
          className={`${secondaryButton} shrink-0`}
        >
          {copied ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Copy size={16} aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
        <p role="status" className="text-xs leading-5 text-secondary">
          {copied
            ? 'The link is on your clipboard.'
            : 'Copy it now. For safety it is not shown again.'}
        </p>
        <button
          type="button"
          onClick={onDone}
          className={`${quietButton} -mr-2`}
        >
          Done
        </button>
      </div>
    </section>
  );
}
