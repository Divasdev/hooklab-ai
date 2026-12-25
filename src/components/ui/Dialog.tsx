import { X } from 'lucide-react';
import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useDialogFocus } from '../../hooks/useDialogFocus';
import { plainIconButton } from '../styles';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Rendered only while open. Escape, the close button and outside close it. */
export function Dialog({ title, onClose, children }: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogFocus(true, panelRef, onClose);

  return createPortal(
    <div
      data-sheet
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="pb-safe flex max-h-[88dvh] w-full flex-col rounded-t-xl border border-white/10 bg-surface shadow-panel motion-safe:animate-menuIn sm:max-w-lg sm:rounded-xl"
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-4">
          <h2
            id={titleId}
            className="min-w-0 break-words pt-2 font-display text-lg font-semibold leading-snug text-primary"
          >
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className={`${plainIconButton} -mr-2`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-5 pb-5 pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
