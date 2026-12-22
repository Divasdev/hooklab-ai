import { useEffect, useRef, useState } from 'react';

import { quietButton, secondaryButton } from './styles';

interface ConfirmButtonProps {
  label: string;
  /** What will be lost, in plain words. */
  question: string;
  confirmLabel: string;
  disabled?: boolean;
  onConfirm: () => void;
}

/** Asks in place before something that can't be undone. */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  disabled = false,
  onConfirm,
}: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  useEffect(() => {
    if (asking) cancelRef.current?.focus();
    else if (wasAsking.current) openRef.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  if (!asking) {
    return (
      <button
        ref={openRef}
        type="button"
        disabled={disabled}
        onClick={() => setAsking(true)}
        className={secondaryButton}
      >
        {label}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-x-3 gap-y-2"
      onKeyDown={(event) => {
        if (event.key === 'Escape') setAsking(false);
      }}
    >
      <p className="basis-full text-sm leading-6 text-primary sm:basis-auto">
        {question}
      </p>
      <button
        type="button"
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
        className="inline-flex min-h-11 items-center rounded-md border border-red/70 px-4 text-sm font-semibold text-red transition hover:bg-red/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
      >
        {confirmLabel}
      </button>
      <button
        ref={cancelRef}
        type="button"
        onClick={() => setAsking(false)}
        className={quietButton}
      >
        Keep it
      </button>
    </div>
  );
}
