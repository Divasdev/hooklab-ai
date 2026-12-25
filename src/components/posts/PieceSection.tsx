import { LoaderCircle, WandSparkles } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';

import { postLimits } from '../../types/publishing';
import type { PostJob } from '../../utils/postDrafts';
import type { WaitingDraft } from '../../utils/publishing';
import { Notice } from '../Notice';
import { NumberWarning } from '../NumberWarning';
import {
  field,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
} from '../styles';
import { CopyText } from './CopyText';

/** New text next to the creator's own, before anything is replaced. */
function DraftPreview({ draft }: Pick<WaitingDraft, 'draft'>) {
  const { titles, caption, tags, script, slides } = draft;
  const words =
    'whitespace-pre-wrap break-words text-base leading-7 text-primary';
  return (
    <div className="mt-2 max-w-[65ch]">
      {titles ? (
        <ul className="space-y-1">
          {titles.map((title) => (
            <li key={title} className={words}>
              {title}
            </li>
          ))}
        </ul>
      ) : null}
      {caption === undefined ? null : <p className={words}>{caption}</p>}
      {tags && tags.length > 0 ? (
        <p className="mt-1 break-words text-sm leading-6 text-secondary">
          {tags.map((tag) => `#${tag}`).join(' ')}
        </p>
      ) : null}
      {script === undefined ? null : <p className={words}>{script}</p>}
      {slides ? (
        <ol className="space-y-2">
          {slides.map(({ heading, text }, index) => (
            <li key={index} className="text-sm leading-6">
              <span className="block break-words font-medium text-primary">
                {index + 1}. {heading}
              </span>
              <span className="block break-words text-secondary">{text}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

interface PieceSectionProps {
  /** The heading, and what it is called in a sentence. */
  label: string;
  name: string;
  /** What the copy button takes along. */
  copyText: string;
  isEmpty: boolean;
  /** Figures in this piece that the creator never gave. */
  numbers: string[];
  hasBlank: boolean;
  /** Written before the script was changed. */
  isOutdated: boolean;
  waiting: WaitingDraft | undefined;
  /** Others wait too, with one button for all of them. */
  isOneOfMany: boolean;
  job: PostJob | undefined;
  /** False while there are no words to write from. */
  canAsk: boolean;
  /** Rewrites left today. Null while it isn't known. */
  left: number | null;
  onAsk: (instruction: string) => void;
  onDismiss: () => void;
  onAccept: () => void;
  onDiscard: () => void;
  onNumbersRight: () => void;
  children: ReactNode;
}

/** One part of a post: the creator's text, and new text for it on request. */
export function PieceSection({
  label,
  name,
  copyText,
  isEmpty,
  numbers,
  hasBlank,
  isOutdated,
  waiting,
  isOneOfMany,
  job,
  canAsk,
  left,
  onAsk,
  onDismiss,
  onAccept,
  onDiscard,
  onNumbersRight,
  children,
}: PieceSectionProps) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const id = useId();
  const isAsking = job?.state === 'asking';

  return (
    <section aria-labelledby={`${id}-title`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id={`${id}-title`} className={sectionTitle}>
          {label}
        </h2>
        <div className="-mx-2 flex flex-wrap items-center">
          <CopyText text={copyText} label={`Copy ${name}`} />
          <button
            type="button"
            disabled={!canAsk || isAsking}
            aria-expanded={open}
            aria-controls={open ? `${id}-ask` : undefined}
            onClick={() => setOpen((current) => !current)}
            className={quietButton}
          >
            {isAsking ? (
              <LoaderCircle
                size={16}
                aria-hidden="true"
                className="animate-spin"
              />
            ) : (
              <WandSparkles size={16} aria-hidden="true" />
            )}
            {isAsking
              ? `Writing the ${name}…`
              : isEmpty
                ? `Write the ${name}`
                : `New ${name}`}
          </button>
        </div>
      </div>

      {children}

      <NumberWarning numbers={numbers} />
      {numbers.length > 0 ? (
        <button
          type="button"
          onClick={onNumbersRight}
          className={`${quietButton} -mx-2`}
        >
          {numbers.length === 1 ? 'It is right' : 'They are right'}
        </button>
      ) : null}
      {hasBlank ? (
        <p className="mt-2 text-sm leading-6 text-amber">
          There is still a blank to fill in: ___
        </p>
      ) : null}
      {isOutdated ? (
        <p className="mt-2 text-sm leading-6 text-secondary">
          Written before the words changed.
        </p>
      ) : null}

      {open && !isAsking ? (
        <form
          id={`${id}-ask`}
          className="mt-3 rounded-lg bg-surface-elevated p-4"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            if (left === 0) return;
            onAsk(instruction.trim());
            setInstruction('');
            setOpen(false);
          }}
        >
          <label
            htmlFor={`${id}-wish`}
            className="mb-2 block text-sm font-medium text-secondary"
          >
            {isEmpty ? 'What should it do?' : 'What should be different?'}{' '}
            <span className="font-normal">(optional)</span>
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={`${id}-wish`}
              type="text"
              value={instruction}
              maxLength={postLimits.instruction}
              onChange={(event) => setInstruction(event.target.value)}
              className={field}
            />
            <button
              type="submit"
              disabled={left === 0}
              className={`${secondaryButton} shrink-0`}
            >
              Write it
            </button>
          </div>
          <p className="mt-2 text-xs leading-5 text-secondary">
            {left === 0
              ? "You've used today's rewrites. You can still write it yourself."
              : `${isEmpty ? '' : 'You see it before anything is replaced. '}${left === null ? 'This uses one rewrite.' : `${left} ${left === 1 ? 'rewrite' : 'rewrites'} left today.`}`}
          </p>
        </form>
      ) : null}
      {job?.state === 'failed' ? (
        <div className="mt-3">
          <Notice
            action={
              <button type="button" onClick={onDismiss} className={quietButton}>
                Dismiss
              </button>
            }
          >
            {job.message}
          </Notice>
        </div>
      ) : null}
      {waiting ? (
        <div
          role="group"
          aria-label={`New ${name}`}
          className="mt-3 rounded-lg bg-surface-elevated p-4"
        >
          <p className="text-sm font-semibold text-primary">
            New {name}. Yours is still in place.
          </p>
          <DraftPreview draft={waiting.draft} />
          <NumberWarning numbers={waiting.draft.check_numbers} />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onAccept}
              className={isOneOfMany ? secondaryButton : primaryButton}
            >
              Use this {name}
            </button>
            <button
              type="button"
              onClick={onDiscard}
              className={isOneOfMany ? quietButton : secondaryButton}
            >
              Keep mine
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
