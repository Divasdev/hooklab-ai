import { Check, Copy, FileText, Scissors } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { ProposalActions } from '../../hooks/useProposal';
import type { ChatTurn } from '../../utils/chat';
import { copyToClipboard } from '../../utils/clipboard';
import { FactList } from '../research/FactList';
import { quietButton } from '../styles';
import { ProposalCard } from './ProposalCard';

/** One answer, with what backs it and the change it suggests. */
export function Answer({
  turn,
  actions,
  onCreate,
  onScript,
}: {
  turn: ChatTurn;
  actions: ProposalActions;
  onCreate: (script: string) => void;
  onScript: (idea: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const { video_idea: idea, facts, proposal } = turn;

  return (
    <div>
      <p className="whitespace-pre-wrap break-words text-base leading-7 text-primary">
        {turn.text}
      </p>
      <div className="-ml-2 mt-1 flex flex-wrap items-center gap-x-2">
        <button
          type="button"
          onClick={() => {
            void copyToClipboard(turn.text).then(setCopied);
          }}
          className={quietButton}
        >
          {copied ? (
            <Check size={15} aria-hidden="true" />
          ) : (
            <Copy size={15} aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
        {idea ? (
          <>
            <button
              type="button"
              onClick={() => onCreate(idea)}
              className={`${quietButton} !text-amber`}
            >
              <Scissors size={15} aria-hidden="true" />
              Write hooks for this
            </button>
            <button
              type="button"
              onClick={() => onScript(idea)}
              className={quietButton}
            >
              <FileText size={15} aria-hidden="true" />
              Write a script
            </button>
          </>
        ) : null}
      </div>
      {facts && facts.length > 0 ? (
        <div className="mt-3">
          <FactList facts={facts} />
        </div>
      ) : null}
      {proposal ? (
        <ProposalCard turn={turn} proposal={proposal} actions={actions} />
      ) : null}
    </div>
  );
}
