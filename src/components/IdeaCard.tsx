import {
  Bookmark,
  ChevronDown,
  FileText,
  MoreHorizontal,
  PencilLine,
  Scissors,
  ThumbsDown,
} from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';

import { projectPath } from '../config/routes';
import { goalLabels } from '../data/scripts';
import { effortLabels } from '../data/studio';
import type { ProjectRef } from '../types/projects';
import type { VideoIdea } from '../types/studio';
import { NumberWarning } from './NumberWarning';
import { Reveal } from './Reveal';
import {
  accentButton,
  plainIconButton,
  quietButton,
  secondaryButton,
  textLink,
} from './styles';
import { Menu, type MenuItem } from './ui/Menu';

interface IdeaCardProps {
  idea: VideoIdea;
  saved: boolean;
  project?: ProjectRef;
  menu: MenuItem[];
  /** Another idea is on its way to this place. */
  isReplacing?: boolean;
  onWrite: () => void;
  onScript: () => void;
  onSave: () => void;
  onDismiss?: () => void;
}

export function IdeaCard({
  idea,
  saved,
  project,
  menu,
  isReplacing = false,
  onWrite,
  onScript,
  onSave,
  onDismiss,
}: IdeaCardProps) {
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const count = idea.shots.length;
  const hasMore = count > 0 || Boolean(idea.facts || idea.goal);

  return (
    <article
      aria-busy={isReplacing}
      className="flex min-w-0 flex-col rounded-lg border border-white/10 bg-surface p-4 sm:p-5"
    >
      <div className="-mr-2 -mt-2 flex items-center">
        <p className="min-w-0 flex-1 text-sm leading-5 text-secondary">
          {isReplacing
            ? 'Finding another idea…'
            : `${idea.format} · ${effortLabels[idea.effort]}`}
        </p>
        <button
          type="button"
          className={plainIconButton}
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
            className={plainIconButton}
            aria-label="Not for me"
            title="Not for me: don't suggest this again"
            disabled={isReplacing}
            onClick={onDismiss}
          >
            <ThumbsDown size={16} aria-hidden="true" />
          </button>
        ) : null}
        <Menu
          label="More for this idea"
          buttonClassName={plainIconButton}
          items={menu}
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </Menu>
      </div>

      <div
        className={`mt-1 transition-opacity ${isReplacing ? 'opacity-50' : ''}`}
      >
        <h3 className="break-words font-display text-lg font-semibold leading-snug text-primary">
          {idea.title}
        </h3>
        {idea.series ? (
          <p className="mt-1 break-words text-sm leading-6 text-secondary">
            Series: {idea.series}
          </p>
        ) : null}
        {idea.angle ? (
          <p className="mt-2 break-words text-sm leading-6 text-secondary">
            {idea.angle}
          </p>
        ) : null}
        {idea.because ? (
          <p className="mt-2 break-words text-sm leading-6 text-secondary">
            <span className="font-semibold text-primary">Because</span>{' '}
            {idea.because}.
          </p>
        ) : null}
        {idea.hook ? (
          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="text-sm text-secondary">Say first</p>
            <p className="mt-1 break-words text-base font-medium leading-7 text-primary">
              “{idea.hook}”
            </p>
          </div>
        ) : null}
        <NumberWarning numbers={idea.check_numbers} />
        {idea.fill_in ? (
          <p className="mt-2 flex gap-2 text-sm leading-6 text-amber">
            <PencilLine
              size={15}
              aria-hidden="true"
              className="mt-1 shrink-0"
            />
            <span>
              <span className="font-semibold">You add:</span> {idea.fill_in}
            </span>
          </p>
        ) : null}

        {hasMore ? (
          <>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={moreId}
              onClick={() => setOpen((value) => !value)}
              className={`${quietButton} -mx-2 mt-1`}
            >
              {count > 0
                ? `${count} ${count === 1 ? 'shot' : 'shots'} to film`
                : 'Details'}
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
              />
            </button>
            <Reveal open={open} id={moreId}>
              <div className="space-y-2 pb-2 text-sm leading-6 text-secondary">
                {count > 0 ? (
                  <ol className="list-decimal space-y-1.5 pl-5 marker:text-muted">
                    {idea.shots.map((shot, index) => (
                      <li key={`${index}-${shot}`}>{shot}</li>
                    ))}
                  </ol>
                ) : null}
                {idea.facts ? (
                  <p className="break-words">Real details: {idea.facts}</p>
                ) : null}
                {idea.goal ? <p>Goal: {goalLabels[idea.goal]}</p> : null}
              </div>
            </Reveal>
          </>
        ) : null}
        {project ? (
          <p className="mt-1 break-words text-sm leading-6 text-secondary">
            In{' '}
            <Link to={projectPath(project.id)} className={textLink}>
              {project.title}
            </Link>
          </p>
        ) : null}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <button type="button" onClick={onWrite} className={accentButton}>
          <Scissors size={16} aria-hidden="true" />
          Write hooks
        </button>
        <button type="button" onClick={onScript} className={secondaryButton}>
          <FileText size={16} aria-hidden="true" />
          Write script
        </button>
      </div>
    </article>
  );
}
