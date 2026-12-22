import { ChevronDown, Trophy } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import type { CompareHooksResponse, Platform } from '../types/hooks';
import type { NewProjectHook } from '../types/projects';
import { HookActions } from './HookActions';

interface CompareCardProps {
  compare: CompareHooksResponse;
  hookA: string;
  hookB: string;
  isExpandingWinner?: boolean;
  expandError?: string;
  onExpandWinner?: () => void;
  platform: Platform;
  winnerSaved: boolean;
  improvedSaved: boolean;
  onSaveWinner: () => void;
  onSaveImproved: () => void;
  /** For accounts: puts the hook in a project. */
  projectControl?: (hook: NewProjectHook) => ReactNode;
}

interface CollapsibleSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

function CollapsibleSection({
  title,
  defaultOpen = false,
  children,
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-surface">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex min-h-11 w-full items-center justify-between gap-3 border-b border-white/5 bg-black/20 px-6 py-4 text-left transition-colors hover:bg-black/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber"
      >
        <h3 className="font-mono text-xs uppercase tracking-[0.15em] text-muted">
          {title}
        </h3>
        <ChevronDown
          size={16}
          className={`shrink-0 text-muted transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      <div
        className={`transition-all duration-200 ${
          isOpen
            ? 'max-h-[2000px] opacity-100'
            : 'max-h-0 overflow-hidden opacity-0'
        }`}
      >
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function CompareCard({
  compare,
  hookA,
  hookB,
  isExpandingWinner = false,
  expandError,
  onExpandWinner,
  platform,
  winnerSaved,
  improvedSaved,
  onSaveWinner,
  onSaveImproved,
  projectControl,
}: CompareCardProps) {
  const metrics = [
    { name: 'Clarity', data: compare.analysis.clarity },
    { name: 'Curiosity', data: compare.analysis.curiosity },
    { name: 'Emotion', data: compare.analysis.emotion },
    { name: 'Retention', data: compare.analysis.retention },
  ];

  return (
    <div className="space-y-4">
      {/* Winner — always expanded */}
      <CollapsibleSection title="Winner" defaultOpen>
        <div className="flex flex-col items-center justify-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-cyan/15 text-cyan">
            <Trophy size={28} />
          </div>
          <div className="mb-2 font-mono text-sm tracking-widest text-cyan uppercase">
            Winner: Hook {compare.winner}
          </div>
          <div className="mb-4 font-display text-3xl font-bold text-primary">
            {compare.confidence}% Confidence
          </div>
          <p className="max-w-md text-base text-primary/90">
            {compare.summary}
          </p>
          <p className="my-4 max-w-md break-words text-lg text-primary">
            {compare.winner === 'A' ? hookA : hookB}
          </p>
          <HookActions
            text={compare.winner === 'A' ? hookA : hookB}
            framework="COMPARE WINNER"
            platform={platform}
            saved={winnerSaved}
            onSave={onSaveWinner}
          />
          {projectControl?.({
            text: compare.winner === 'A' ? hookA : hookB,
            framework: 'COMPARE WINNER',
            platform,
          })}
          {onExpandWinner ? (
            <div className="mt-5">
              <button
                type="button"
                disabled={isExpandingWinner}
                onClick={onExpandWinner}
                className="min-h-11 rounded-[4px] border border-white/10 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted transition-colors hover:border-cyan/70 hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:cursor-wait disabled:opacity-60"
              >
                {isExpandingWinner
                  ? 'Building outline...'
                  : 'Expand into outline →'}
              </button>
              {expandError ? (
                <p className="mt-2 font-mono text-[11px] leading-5 text-amber">
                  {expandError}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </CollapsibleSection>

      {/* Hook A — collapsed */}
      <CollapsibleSection title="Hook A">
        <p className="text-sm leading-6 text-primary">&ldquo;{hookA}&rdquo;</p>
      </CollapsibleSection>

      {/* Hook B — collapsed */}
      <CollapsibleSection title="Hook B">
        <p className="text-sm leading-6 text-primary">&ldquo;{hookB}&rdquo;</p>
      </CollapsibleSection>

      {/* Score Breakdown — collapsed */}
      <CollapsibleSection title="Score Breakdown">
        <div className="divide-y divide-white/5">
          {metrics.map((metric) => (
            <div
              key={metric.name}
              className="grid gap-4 py-4 first:pt-0 last:pb-0 sm:grid-cols-[120px_60px_1fr] sm:items-center"
            >
              <div className="font-semibold text-primary">{metric.name}</div>
              <div className="flex justify-center">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-sm font-bold ${
                    metric.data.winner === compare.winner
                      ? 'bg-cyan/15 text-cyan'
                      : 'bg-white/10 text-muted'
                  }`}
                >
                  {metric.data.winner}
                </span>
              </div>
              <div className="text-sm text-muted">{metric.data.reason}</div>
            </div>
          ))}
        </div>
      </CollapsibleSection>

      {/* Improved Hook */}
      <div className="rounded-xl border border-cyan/20 bg-black/40 p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-mono text-xs uppercase tracking-[0.15em] text-cyan">
            Improved Final Hook
          </h3>
        </div>
        <p className="font-display text-xl leading-relaxed text-primary">
          {compare.improvedHook}
        </p>
        <div className="mt-4">
          <HookActions
            text={compare.improvedHook}
            framework="IMPROVED HOOK"
            platform={platform}
            saved={improvedSaved}
            onSave={onSaveImproved}
          />
          {projectControl?.({
            text: compare.improvedHook,
            framework: 'IMPROVED HOOK',
            platform,
          })}
        </div>
      </div>
    </div>
  );
}
