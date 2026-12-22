import { AlertCircle } from 'lucide-react';
import type { ReactNode } from 'react';

interface NoticeProps {
  children: ReactNode;
  action?: ReactNode;
}

/** Something went wrong, said once, next to where it happened. */
export function Notice({ children, action }: NoticeProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-amber/40 bg-amber/10 px-4 py-3 text-sm leading-6 text-primary"
    >
      <p className="flex min-w-0 flex-1 basis-60 gap-2.5">
        <AlertCircle
          size={18}
          aria-hidden="true"
          className="mt-[3px] shrink-0 text-amber"
        />
        <span>{children}</span>
      </p>
      {action}
    </div>
  );
}
