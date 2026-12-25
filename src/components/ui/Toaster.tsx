import { AlertCircle, Check, X } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';

import {
  dismissToast,
  getToasts,
  subscribeToasts,
  type Toast,
} from '../../utils/toast';

function ToastRow({ toast }: { toast: Toast }) {
  const { id, message, tone, action } = toast;
  useEffect(() => {
    // Something to act on stays until it is dealt with.
    if (tone === 'problem') return;
    const timer = window.setTimeout(
      () => dismissToast(id),
      action ? 9000 : 5000,
    );
    return () => window.clearTimeout(timer);
  }, [id, tone, action]);

  return (
    <div
      data-message=""
      className="flex items-center gap-3 rounded-lg border border-white/15 bg-surface-elevated py-1.5 pl-4 pr-1.5 text-sm text-primary shadow-panel motion-safe:animate-menuIn"
    >
      {tone === 'problem' ? (
        <AlertCircle
          size={17}
          aria-hidden="true"
          className="shrink-0 text-amber"
        />
      ) : (
        <Check size={17} aria-hidden="true" className="shrink-0 text-cyan" />
      )}
      <span className="min-w-0 flex-1 py-1.5 leading-5">{message}</span>
      {action ? (
        <button
          type="button"
          onClick={() => {
            dismissToast(id);
            action.run();
          }}
          className="min-h-11 shrink-0 rounded-md px-2 font-semibold text-amber transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
        >
          {action.label}
        </button>
      ) : null}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => dismissToast(id)}
        className="grid h-11 w-9 shrink-0 place-items-center rounded-md text-secondary transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * The one place short messages appear, out of the way of the page's buttons.
 * Something that fills the screen, a bar at the bottom of a page, or a dialog
 * that rises from the bottom of a phone has its buttons there, so then they go
 * to the top.
 */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts);
  return (
    <div
      role="status"
      aria-label="Messages"
      className="fixed inset-x-4 bottom-[calc(1rem+var(--tab-bar,0px)+env(safe-area-inset-bottom,0px))] z-[60] mx-auto max-w-md space-y-2 [body:has([data-fullscreen])_&]:bottom-auto [body:has([data-fullscreen])_&]:top-20 [body:has([data-bottom-bar])_&]:bottom-auto [body:has([data-bottom-bar])_&]:top-3 max-sm:[body:has([data-sheet])_&]:bottom-auto max-sm:[body:has([data-sheet])_&]:top-3"
    >
      {toasts.map((toast) => (
        <ToastRow key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
