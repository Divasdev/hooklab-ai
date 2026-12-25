import { FileText, LoaderCircle, ListTree } from 'lucide-react';
import type { ReactNode } from 'react';

import { HookActions } from './HookActions';
import { quietButton } from './styles';
import type { Platform } from '../types/hooks';

interface LineActionsProps {
  text: string;
  framework: string;
  platform: Platform;
  saved: boolean;
  onSave: () => void;
  onScript: () => void;
  onOutline: () => void;
  isExpanding: boolean;
  expandError?: string;
  /** For accounts: puts the hook in a project. */
  projectControl?: ReactNode;
}

/** Everything that can be done next with one line of a comparison. */
export function LineActions({
  text,
  framework,
  platform,
  saved,
  onSave,
  onScript,
  onOutline,
  isExpanding,
  expandError,
  projectControl,
}: LineActionsProps) {
  return (
    <div className="mt-4">
      <HookActions
        text={text}
        framework={framework}
        platform={platform}
        saved={saved}
        onSave={onSave}
      />
      <div className="-mx-2 mt-1 flex flex-wrap items-center">
        <button type="button" onClick={onScript} className={quietButton}>
          <FileText size={16} aria-hidden="true" />
          Write script
        </button>
        <button
          type="button"
          disabled={isExpanding}
          onClick={onOutline}
          className={quietButton}
        >
          {isExpanding ? (
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="motion-safe:animate-spin"
            />
          ) : (
            <ListTree size={16} aria-hidden="true" />
          )}
          {isExpanding ? 'Building outline…' : 'Quick outline'}
        </button>
        {projectControl}
      </div>
      {expandError ? (
        <p role="alert" className="mt-1 text-sm leading-6 text-amber">
          {expandError}
        </p>
      ) : null}
    </div>
  );
}
