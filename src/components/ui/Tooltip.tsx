import type { ReactNode } from 'react';

/**
 * Shows a name beside an icon on hover and keyboard focus. The control inside
 * has its own label, so this is only for people who can see it.
 */
export function Tooltip({
  text,
  children,
}: {
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="group/tip relative">
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-full top-1/2 z-40 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-white/15 bg-surface-elevated px-2.5 py-1.5 text-xs font-medium text-primary opacity-0 shadow-panel transition-opacity group-focus-within/tip:opacity-100 group-hover/tip:opacity-100"
      >
        {text}
      </span>
    </div>
  );
}
