import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { secondaryButton } from './styles';

interface EmptyStateProps {
  title: string;
  /** What will be here, and how it gets here. */
  children: ReactNode;
  action?: { to: string; label: string };
}

export function EmptyState({ title, children, action }: EmptyStateProps) {
  return (
    <div className="max-w-md py-8">
      <h2 className="font-display text-lg font-semibold text-primary">
        {title}
      </h2>
      <p className="mt-1.5 text-sm leading-6 text-secondary">{children}</p>
      {action ? (
        <Link to={action.to} className={`${secondaryButton} mt-4`}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}
