import { Pencil } from 'lucide-react';
import { useRef, useState } from 'react';

import { projectLimits } from '../../types/projects';
import { field, plainIconButton } from '../styles';

/** The page heading, which turns into a text field to rename the project. */
export function EditableTitle({
  title,
  onSave,
  what = 'project',
  max = projectLimits.title,
}: {
  title: string;
  onSave: (title: string) => void;
  /** What the name belongs to. */
  what?: 'project' | 'team';
  max?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);

  const close = (): void => {
    setDraft(null);
    window.requestAnimationFrame(() => editRef.current?.focus());
  };

  if (draft !== null) {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          event.currentTarget.querySelector('input')?.blur();
        }}
      >
        <h1 className="sr-only">{title}</h1>
        <input
          autoFocus
          type="text"
          aria-label={what === 'team' ? 'Team name' : 'Project name'}
          value={draft}
          maxLength={max}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            cancelled.current = true;
            close();
          }}
          onBlur={() => {
            if (cancelled.current) return;
            if (draft.trim() && draft.trim() !== title) onSave(draft.trim());
            close();
          }}
          className={`${field} max-w-2xl font-display text-xl font-semibold`}
        />
      </form>
    );
  }
  return (
    <div className="flex items-start gap-1">
      <h1 className="min-w-0 break-words font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-primary">
        {title}
      </h1>
      <button
        ref={editRef}
        type="button"
        aria-label={`Rename the ${what}`}
        onClick={() => {
          cancelled.current = false;
          setDraft(title);
        }}
        className={`${plainIconButton} -mt-1`}
      >
        <Pencil size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
