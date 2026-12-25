import { ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';

import { useTeamId } from '../../hooks/useAccountData';
import type { ReadState } from '../../hooks/useResearch';
import type { ResearchSource } from '../../types/research';
import { hostOf, longDay, sourceName } from '../../utils/research';
import { plainIconButton, quietButton, textLink } from '../styles';

const howItCame = (
  source: ResearchSource,
  read: ReadState,
  inTeam: boolean,
): string => {
  if (source.kind === 'note') return inTeam ? 'A note' : 'Your own note';
  if (source.kind === 'link') return 'Only a link: nobody has read it yet';
  if (read === 'confirmed') return 'Read by HookLab';
  if (read === 'checking') return 'Checking who read this';
  // Marked as read, but the server doesn't know that text.
  if (read === 'unconfirmed') return "Not confirmed as HookLab's own reading";
  return inTeam ? 'Pasted by someone in the team' : 'Pasted by you';
};

/** One note or source, with where it comes from and how it got here. */
export function SourceItem({
  source,
  read,
  scriptTitle,
  onEdit,
  onRemove,
}: {
  source: ResearchSource;
  read: ReadState;
  /** Set on a source that belongs to one script, seen from its project. */
  scriptTitle?: string;
  /** Both left out for someone who only reads. */
  onEdit?: () => void;
  onRemove?: () => void;
}) {
  const inTeam = useTeamId() !== null;
  const [open, setOpen] = useState(false);
  const [isLong, setIsLong] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);
  const textId = useId();
  const name = sourceName(source);
  const hasOwnName = Boolean(source.title || source.url);

  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element || open) return;
    const look = (): void =>
      setIsLong(element.scrollHeight > element.clientHeight + 1);
    look();
    const observer = new ResizeObserver(look);
    observer.observe(element);
    return () => observer.disconnect();
  }, [source.text, open]);

  const facts = [
    howItCame(source, read, inTeam),
    ...(source.sourceDay ? [`Dated ${longDay(source.sourceDay)}`] : []),
    ...(source.readDay ? [`Read on ${longDay(source.readDay)}`] : []),
    ...(scriptTitle ? [`For the script “${scriptTitle}”`] : []),
  ];

  return (
    <li className="py-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {hasOwnName ? (
            <h3 className="break-words text-base font-medium leading-6 text-primary">
              {source.url ? (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className={textLink}
                >
                  {name}
                  <ExternalLink
                    size={14}
                    aria-hidden="true"
                    className="ml-1 inline align-[-1px]"
                  />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                name
              )}
            </h3>
          ) : null}
          <p className="text-sm leading-6 text-secondary">
            {source.url && source.title ? `${hostOf(source.url)}. ` : ''}
            {facts.join('. ')}.
          </p>
        </div>
        {onEdit && onRemove ? (
          <div className="-mr-2 -mt-2 flex shrink-0">
            <button
              type="button"
              aria-label={`Change ${name}`}
              title="Change"
              onClick={onEdit}
              className={plainIconButton}
            >
              <Pencil size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`Remove ${name}`}
              title="Remove"
              onClick={onRemove}
              className={plainIconButton}
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
      {source.text ? (
        <>
          <p
            ref={textRef}
            id={textId}
            className={`mt-1 max-w-[68ch] whitespace-pre-wrap break-words text-sm leading-6 text-primary ${open ? '' : 'line-clamp-3'}`}
          >
            {source.text}
          </p>
          {isLong || open ? (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={textId}
              onClick={() => setOpen((value) => !value)}
              className={`${quietButton} -mx-2`}
            >
              {open ? 'Show less' : 'Show all of it'}
            </button>
          ) : null}
        </>
      ) : onEdit ? (
        <button
          type="button"
          onClick={onEdit}
          className={`${quietButton} -mx-2`}
        >
          Add the words from it
        </button>
      ) : null}
    </li>
  );
}
