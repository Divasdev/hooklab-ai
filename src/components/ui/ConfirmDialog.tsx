import { dangerButton, secondaryButton } from '../styles';
import { Dialog } from './Dialog';

interface ConfirmDialogProps {
  title: string;
  /** What will be lost, in plain words. */
  children: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** For something that can't be undone and has no room to ask in place. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busy = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="text-sm leading-6 text-secondary">{children}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onClose} className={secondaryButton}>
          Keep it
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={dangerButton}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
