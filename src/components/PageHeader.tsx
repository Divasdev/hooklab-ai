import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

export function PageHeader({ title, children, action }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-primary">
          {title}
        </h1>
        {children ? (
          <div className="text-pretty mt-1.5 max-w-[60ch] text-sm leading-6 text-secondary">
            {children}
          </div>
        ) : null}
      </div>
      {action}
    </header>
  );
}
