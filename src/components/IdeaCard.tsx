import {
  Bookmark,
  ChevronDown,
  PencilLine,
  Scissors,
  ThumbsDown,
} from 'lucide-react';
import { useId, useState } from 'react';

import { effortLabels } from '../data/studio';
import type { VideoIdea } from '../types/studio';
import { NumberWarning } from './NumberWarning';
import { Reveal } from './Reveal';
import { accentButton, iconButton, quietButton } from './styles';

interface IdeaCardProps {
  idea: VideoIdea;
  saved: boolean;
  onWrite: () => void;
  onSave: () => void;
  onDismiss?: () => void;
}

export function IdeaCard({
  idea,
  saved,
  onWrite,
  onSave,
  onDismiss,
}: IdeaCardProps) {
  const [open, setOpen] = useState(false);
  const shotsId = useId();

  return (
    <article className="flex min-w-0 flex-col rounded-lg border border-white/10 bg-surface p-4 sm:p-5">
      <p className="text-xs text-secondary">
        {idea.format} · {effortLabels[idea.effort]}
      </p>
      <h3 className="mt-1.5 break-words font-display text-lg font-semibold leading-snug text-primary">
        {idea.title}
      </h3>
      <p className="mt-2 text-sm leading-6 text-secondary">{idea.angle}</p>

      <p className="mt-4 border-t border-white/10 pt-3 text-xs text-secondary">
        Say first
      </p>
      <p className="mt-1 break-words text-base font-medium leading-7 text-primary">
        “{idea.hook}”
      </p>
      <NumberWarning numbers={idea.check_numbers} />
      {idea.fill_in ? (
        <p className="mt-2 flex gap-2 text-sm leading-6 text-amber">
          <PencilLine size={15} aria-hidden="true" className="mt-1 shrink-0" />
          <span>
            <span className="font-semibold">You add:</span> {idea.fill_in}
          </span>
        </p>
      ) : null}

      <button
        type="button"
        aria-expanded={open}
        aria-controls={shotsId}
        onClick={() => setOpen((value) => !value)}
        className={`${quietButton} -mx-2 mt-1 self-start`}
      >
        {idea.shots.length} shots to film
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <Reveal open={open} id={shotsId}>
        <ol className="list-decimal space-y-1.5 pb-2 pl-5 text-sm leading-6 text-secondary marker:text-muted">
          {idea.shots.map((shot, index) => (
            <li key={`${index}-${shot}`}>{shot}</li>
          ))}
        </ol>
      </Reveal>

      <div className="mt-auto flex items-center gap-2 pt-3">
        <button
          type="button"
          onClick={onWrite}
          className={`${accentButton} flex-1 sm:flex-none`}
        >
          <Scissors size={16} aria-hidden="true" />
          Write hooks
        </button>
        <button
          type="button"
          className={iconButton}
          aria-pressed={saved}
          aria-label={saved ? 'Remove from saved ideas' : 'Save idea'}
          title={saved ? 'Remove from saved ideas' : 'Save idea'}
          onClick={onSave}
        >
          <Bookmark
            size={17}
            aria-hidden="true"
            className={saved ? 'fill-amber text-amber' : ''}
          />
        </button>
        {onDismiss ? (
          <button
            type="button"
            className={iconButton}
            aria-label="Not for me"
            title="Not for me: don't suggest this again"
            onClick={onDismiss}
          >
            <ThumbsDown size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </article>
  );
}
