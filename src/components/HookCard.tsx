import {
  Bookmark,
  Check,
  ChevronDown,
  Clapperboard,
  Copy,
  FileText,
  ImageDown,
  Link2,
  ListChecks,
  LoaderCircle,
  Lock,
  LockOpen,
  Mic,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  ThumbsDown,
  Timer,
  Type,
  Wand2,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { badHookReasons, type BadHookReason } from '../types/events';
import type { HookResult, HookWindow, Platform } from '../types/hooks';
import { estimateSpeakSeconds, speakFit } from '../utils/speakTime';
import { maxInstructionLength } from '../types/hooks';
import type { RewriteWish } from '../hooks/useHookSet';
import { GradeBreakdown } from './GradeBreakdown';
import { HookEditor } from './HookEditor';
import { NumberWarning } from './NumberWarning';
import { useHookActions } from '../hooks/useHookActions';
import { Reveal } from './Reveal';
import { RewriteChips } from './RewriteChips';
import { field, plainIconButton, quietButton, secondaryButton } from './styles';

interface HookCardProps {
  hook: HookResult;
  index: number;
  platform: Platform;
  hookWindow: HookWindow;
  canUndo: boolean;
  isRewriting: boolean;
  isExpanding: boolean;
  expandError?: string;
  onRewrite: (wish: RewriteWish) => void;
  onEdit: (text: string) => void;
  onUndo: () => void;
  onExpand: () => void;
  onPractice: () => void;
  saved: boolean;
  onSave: () => void;
  posted: boolean;
  /** Left out where results aren't kept. */
  onPosted?: () => void;
  onBad: (reason: BadHookReason) => void;
  /** Stays as it is when new hooks are cut. */
  locked: boolean;
  onLock: () => void;
  shortlisted: boolean;
  onShortlist: () => void;
  onScript: () => void;
  /** Only the words and buttons; the reasoning opens on demand. */
  compact?: boolean;
  /** For accounts: puts the hook in a project. */
  projectControl?: ReactNode;
}

const badReasonLabels: Record<BadHookReason, string> = {
  off_topic: 'Off topic',
  made_up: 'Made something up',
  sounds_ai: 'Sounds like AI',
  language: 'Language is off',
};

type Panel = 'rewrite' | 'more' | null;

const iconButton =
  'grid h-11 w-11 shrink-0 place-items-center rounded-md border border-white/10 text-muted transition hover:border-cyan/50 hover:text-cyan active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';
const menuButton =
  'inline-flex min-h-11 items-center gap-2 rounded-md border border-white/10 px-3 text-sm text-secondary transition hover:border-cyan/50 hover:text-cyan active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:cursor-wait disabled:opacity-60';

export function HookCard({
  hook,
  index,
  platform,
  hookWindow,
  canUndo,
  isRewriting,
  isExpanding,
  expandError,
  onRewrite,
  onEdit,
  locked,
  onLock,
  shortlisted,
  onShortlist,
  onScript,
  compact = false,
  onUndo,
  onExpand,
  onPractice,
  saved,
  onSave,
  posted,
  onPosted,
  onBad,
  projectControl,
}: HookCardProps) {
  const [contentVisible, setContentVisible] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  // On phones only the best pick opens with its reasoning; ten full cards
  // make a very long scroll. Wider screens always show everything.
  const [detailsOpen, setDetailsOpen] = useState(hook.best_pick && !compact);
  const [editing, setEditing] = useState(false);
  const [instruction, setInstruction] = useState('');
  const editRef = useRef<HTMLButtonElement>(null);
  const closeEditor = (): void => {
    setEditing(false);
    window.requestAnimationFrame(() => editRef.current?.focus());
  };
  // Which wording was reported, so a rewrite can be reported again.
  const [reportedText, setReportedText] = useState('');
  const [askingReason, setAskingReason] = useState(false);
  const previousTextRef = useRef(hook.text);
  const panelId = useId();
  const actions = useHookActions({
    text: hook.text,
    framework: hook.framework,
    platform,
  });

  useEffect(() => {
    if (previousTextRef.current === hook.text) {
      return;
    }

    setContentVisible(false);
    previousTextRef.current = hook.text;

    const timeout = window.setTimeout(() => setContentVisible(true), 80);

    return () => window.clearTimeout(timeout);
  }, [hook.text]);

  const togglePanel = (next: Exclude<Panel, null>): void =>
    setPanel((current) => (current === next ? null : next));

  const speakSeconds = estimateSpeakSeconds(hook.text);
  const fit = speakFit(speakSeconds, hookWindow);
  const fitLabel =
    fit === 'over'
      ? `over ${hookWindow}s`
      : fit === 'tight'
        ? `tight for ${hookWindow}s`
        : `fits ${hookWindow}s`;

  const nextSteps = (
    <div className="-mx-2 mt-2 flex flex-wrap items-center">
      <button type="button" onClick={onScript} className={quietButton}>
        <FileText size={16} aria-hidden="true" />
        Write script
      </button>
      <button
        ref={editRef}
        type="button"
        disabled={editing || isRewriting}
        onClick={() => setEditing(true)}
        className={quietButton}
      >
        <Pencil size={15} aria-hidden="true" />
        Edit
      </button>
      <button
        type="button"
        aria-pressed={shortlisted}
        title="Pick two hooks to put side by side"
        onClick={onShortlist}
        className={quietButton}
      >
        <ListChecks size={16} aria-hidden="true" />
        {shortlisted ? 'Shortlisted' : 'Shortlist'}
      </button>
      {projectControl}
    </div>
  );

  const cardStyle = hook.best_pick
    ? {
        boxShadow: '0 0 0 1.5px var(--accent-amber), var(--shadow-amber-glow)',
      }
    : undefined;

  return (
    <article
      className="relative flex min-w-0 flex-col rounded-lg border border-white/10 bg-surface p-4 shadow-panel motion-safe:opacity-0 motion-safe:animate-cardIn sm:p-5"
      style={{ animationDelay: `${index * 40}ms`, ...cardStyle }}
    >
      <div className="mb-3 flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
          {hook.best_pick ? (
            <p className="rounded-full bg-amber px-2.5 py-0.5 text-[11px] font-semibold text-bg">
              Best pick
            </p>
          ) : null}
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-amber">
            {hook.framework}
          </p>
          <p
            title={`Estimated at a typical short-form speaking pace. Window: ${hook.timecode}`}
            className={`inline-flex items-center gap-1 font-mono text-[11px] ${
              fit === 'over'
                ? 'text-red'
                : fit === 'tight'
                  ? 'text-amber'
                  : 'text-cyan'
            }`}
          >
            <Timer size={12} aria-hidden="true" />≈{speakSeconds}s · {fitLabel}
          </p>
        </div>
        <button
          type="button"
          aria-pressed={locked}
          aria-label="Keep this hook when cutting again"
          title={
            locked
              ? 'Kept when you cut again'
              : 'Keep this hook when you cut again'
          }
          onClick={onLock}
          className={`${plainIconButton} -my-3 -mr-3 aria-pressed:text-amber`}
        >
          {locked ? (
            <Lock size={16} aria-hidden="true" />
          ) : (
            <LockOpen size={16} aria-hidden="true" />
          )}
        </button>
      </div>

      <div
        className={`transition-opacity duration-200 ${
          contentVisible && !isRewriting ? 'opacity-100' : 'opacity-45'
        }`}
      >
        {editing ? (
          <HookEditor
            text={hook.text}
            hookWindow={hookWindow}
            onCancel={closeEditor}
            onSave={(text) => {
              onEdit(text);
              closeEditor();
            }}
          />
        ) : (
          <h2
            className={`break-words font-display font-semibold text-primary ${
              compact
                ? 'text-lg leading-6'
                : 'text-xl leading-[1.15] sm:text-2xl sm:leading-[1.1]'
            }`}
          >
            {hook.text}
          </h2>
        )}
        <NumberWarning numbers={hook.check_numbers} />
        {hook.outdated && !editing ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 text-sm leading-6 text-secondary">
            <p>You changed the words, so the old scores don't count.</p>
            <button
              type="button"
              disabled={isRewriting}
              onClick={() => onRewrite({ task: 'check' })}
              className={`${quietButton} -mx-2 !text-amber`}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Score the new words
            </button>
          </div>
        ) : null}
        {hook.outdated ? null : (
          <button
            type="button"
            aria-expanded={detailsOpen}
            aria-controls={`${panelId}-details`}
            onClick={() => setDetailsOpen((open) => !open)}
            className={`${compact ? '' : 'sm:hidden'} -mb-1 mt-1 inline-flex min-h-11 items-center gap-1 text-sm text-secondary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber`}
          >
            {detailsOpen ? 'Hide details' : 'Why it works, first frame, scores'}
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={`transition-transform duration-200 ${detailsOpen ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      <div
        id={`${panelId}-details`}
        className={`transition-opacity duration-200 ${
          hook.outdated
            ? 'hidden'
            : detailsOpen
              ? ''
              : compact
                ? 'hidden'
                : 'hidden sm:block'
        } ${contentVisible && !isRewriting ? 'opacity-100' : 'opacity-45'}`}
      >
        <p className="mt-2 text-sm leading-6 text-secondary sm:mt-3">
          {hook.why}
        </p>
        {hook.on_screen_text || hook.visual ? (
          <div className="mt-4 space-y-2 rounded-md border border-white/10 bg-bg/40 p-3 text-sm leading-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
              First frame
            </p>
            <dl className="space-y-1.5">
              {hook.on_screen_text ? (
                <div className="flex gap-2">
                  <dt className="shrink-0 pt-0.5 text-cyan">
                    <Type size={14} aria-label="On-screen text" />
                  </dt>
                  <dd className="font-semibold text-primary">
                    {hook.on_screen_text}
                  </dd>
                </div>
              ) : null}
              {hook.visual ? (
                <div className="flex gap-2">
                  <dt className="shrink-0 pt-0.5 text-cyan">
                    <Clapperboard size={14} aria-label="Visual" />
                  </dt>
                  <dd className="text-secondary">{hook.visual}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        ) : null}
        <div className="mt-4">
          <GradeBreakdown scores={hook.scores} showNote={false} />
        </div>
      </div>

      <div className="mt-auto pt-3 sm:pt-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void actions.copy()}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-amber px-4 text-sm font-semibold text-bg transition hover:brightness-110 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            {actions.copied ? (
              <Check size={16} aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
            {actions.copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            className={iconButton}
            title={saved ? 'Remove from saved hooks' : 'Save hook'}
            aria-label={saved ? 'Remove from saved hooks' : 'Save hook'}
            aria-pressed={saved}
            onClick={onSave}
          >
            <Bookmark
              size={17}
              className={saved ? 'fill-amber text-amber' : ''}
            />
          </button>
          <button
            type="button"
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border px-3 text-sm transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
              panel === 'rewrite'
                ? 'border-amber/60 text-amber'
                : 'border-white/10 text-secondary hover:border-cyan/50 hover:text-cyan'
            }`}
            title="Rewrite this hook"
            aria-expanded={panel === 'rewrite'}
            aria-controls={`${panelId}-rewrite`}
            onClick={() => togglePanel('rewrite')}
          >
            {isRewriting ? (
              <LoaderCircle
                size={16}
                className="animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Wand2 size={16} aria-hidden="true" />
            )}
            Rewrite
          </button>
          <button
            type="button"
            className={`${iconButton} ${panel === 'more' ? 'border-cyan/60 text-cyan' : ''}`}
            title="More actions"
            aria-label="More actions"
            aria-expanded={panel === 'more'}
            aria-controls={`${panelId}-more`}
            onClick={() => togglePanel('more')}
          >
            <MoreHorizontal
              size={18}
              className={`transition-transform duration-200 ${panel === 'more' ? 'rotate-90' : ''}`}
            />
          </button>
        </div>

        {compact ? null : nextSteps}

        <Reveal open={panel === 'rewrite'} id={`${panelId}-rewrite`}>
          <div className="pt-3">
            <div className="mb-2 flex min-h-6 items-center justify-between gap-3">
              <p className="text-xs text-muted">Rewrite it to be…</p>
              {canUndo ? (
                <button
                  type="button"
                  onClick={onUndo}
                  className="inline-flex min-h-11 items-center gap-1 text-xs text-amber transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  Undo change
                </button>
              ) : null}
            </div>
            <RewriteChips
              disabled={isRewriting}
              onRewrite={(direction) => onRewrite({ direction })}
            />
            <form
              className="mt-3 flex flex-col gap-2 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault();
                if (instruction.trim().length < 3 || isRewriting) return;
                onRewrite({ instruction: instruction.trim() });
              }}
            >
              <input
                type="text"
                aria-label="Say what should change in this hook"
                placeholder="Say what should change"
                value={instruction}
                maxLength={maxInstructionLength}
                onChange={(event) => setInstruction(event.target.value)}
                className={field}
              />
              <button
                type="submit"
                disabled={isRewriting || instruction.trim().length < 3}
                className={`${secondaryButton} shrink-0`}
              >
                Rewrite
              </button>
            </form>
            <button
              type="button"
              disabled={isRewriting}
              onClick={() => onRewrite({ task: 'fresh' })}
              className={`${quietButton} -mx-2 mt-1`}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Write a different one instead
            </button>
          </div>
        </Reveal>

        <Reveal open={panel === 'more'} id={`${panelId}-more`}>
          {compact ? nextSteps : null}
          <div className="flex flex-wrap gap-2 pt-3">
            <button type="button" className={menuButton} onClick={onPractice}>
              <Mic size={15} aria-hidden="true" />
              Practice saying it
            </button>
            <button
              type="button"
              className={menuButton}
              onClick={() => void actions.share()}
            >
              {actions.linkCopied ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Link2 size={15} aria-hidden="true" />
              )}
              {actions.linkCopied ? 'Link copied' : 'Share link'}
            </button>
            <button
              type="button"
              className={menuButton}
              disabled={actions.exporting}
              onClick={actions.downloadImage}
            >
              {actions.exporting ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <ImageDown size={15} aria-hidden="true" />
              )}
              Save as image
            </button>
            <button
              type="button"
              className={menuButton}
              disabled={isExpanding}
              onClick={onExpand}
            >
              {isExpanding ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <FileText size={15} aria-hidden="true" />
              )}
              {isExpanding ? 'Building outline…' : 'Turn into script outline'}
            </button>
            {onPosted ? (
              <button
                type="button"
                className={`${menuButton} ${posted ? 'border-cyan/50 text-cyan' : ''}`}
                aria-pressed={posted}
                onClick={onPosted}
              >
                {posted ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Send size={15} aria-hidden="true" />
                )}
                I posted this
              </button>
            ) : null}
            {reportedText === hook.text ? null : (
              <button
                type="button"
                className={menuButton}
                aria-expanded={askingReason}
                onClick={() => setAskingReason((value) => !value)}
              >
                <ThumbsDown size={15} aria-hidden="true" />
                Bad hook
              </button>
            )}
          </div>
          {posted ? (
            <p role="status" className="mt-2 text-xs leading-5 text-secondary">
              Added to your results. Say how it did in a couple of days, in your
              Library under Results.
            </p>
          ) : null}
          {reportedText === hook.text ? (
            <p role="status" className="mt-2 text-xs leading-5 text-secondary">
              Thanks, that's counted. Only the reason is sent, never the hook.
            </p>
          ) : askingReason ? (
            <div
              role="group"
              aria-label="What is wrong with this hook?"
              className="mt-3 flex flex-wrap gap-2"
            >
              {badHookReasons.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  className="min-h-11 rounded-full border border-white/10 px-3.5 text-sm text-secondary transition hover:border-cyan/50 hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                  onClick={() => {
                    setReportedText(hook.text);
                    setAskingReason(false);
                    onBad(reason);
                  }}
                >
                  {badReasonLabels[reason]}
                </button>
              ))}
            </div>
          ) : null}
        </Reveal>

        {canUndo && panel !== 'rewrite' ? (
          <button
            type="button"
            onClick={onUndo}
            className="mt-2 inline-flex min-h-11 items-center gap-1 text-xs text-amber transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            <RotateCcw size={12} aria-hidden="true" />
            Undo change
          </button>
        ) : null}
        {actions.error || expandError ? (
          <p role="alert" className="mt-2 text-xs leading-5 text-amber">
            {actions.error || expandError}
          </p>
        ) : null}
      </div>
    </article>
  );
}
