import { LoaderCircle, MessageCircle, SearchCheck } from 'lucide-react';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAccount } from '../../hooks/useAccount';
import { useWorkspaceId } from '../../hooks/useAccountData';
import { useResearch } from '../../hooks/useResearch';
import { getWorkspaceId } from '../../lib/accountScope';
import { cloudKeys } from '../../lib/queryClient';
import { errorMessage } from '../../services/api';
import { checkScriptFacts } from '../../services/scriptApi';
import type { ResearchPlace } from '../../types/research';
import type { Script } from '../../types/scripts';
import { remaining } from '../../utils/account';
import { askSubjectStore, parseFacts, type CitedFact } from '../../utils/chat';
import { nameSources, pickSources } from '../../utils/research';
import { Notice } from '../Notice';
import { quietButton, secondaryButton, sectionTitle } from '../styles';
import { FactList } from './FactList';
import { ResearchNotes } from './ResearchNotes';

type Result =
  | { state: 'asking' }
  | { state: 'failed'; message: string }
  /** `of` is what was checked, to notice when the script changed since. */
  | { state: 'ready'; facts: CitedFact[]; of: string };

/** A script's notes and sources, and the check of its facts against them. */
export function CheckFacts({ script }: { script: Script }) {
  const { status } = useAccount();
  const navigate = useNavigate();
  const titleId = useId();
  const { id, projectId } = script;
  const places = useMemo<ResearchPlace[]>(
    () => [
      ...(projectId ? [{ type: 'project' as const, id: projectId }] : []),
      { type: 'script', id },
    ],
    [id, projectId],
  );
  const research = useResearch(places);
  // A check costs one of today's rewrites, so it outlives leaving the page.
  const workspace = useWorkspaceId();
  const client = useQueryClient();
  const key = cloudKeys.facts(workspace, id);
  const { data: result } = useQuery<Result>({
    queryKey: key,
    queryFn: skipToken,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const setResult = (next: Result): void => {
    // Never into what the next person has open.
    if (getWorkspaceId() === workspace) client.setQueryData<Result>(key, next);
  };

  const { sent, links, leftOut } = pickSources(research.sources);
  const now = JSON.stringify([
    script.scenes.map(({ spoken, onScreen }) => [spoken, onScreen]),
    script.brief.facts,
    sent.map((source) => [source.id, source.text]),
  ]);
  const hasWords = script.scenes.some(
    ({ spoken, onScreen }) => spoken.trim() || onScreen.trim(),
  );
  const left = remaining(status, 'rewrite');
  const isAsking = result?.state === 'asking';

  const check = async (): Promise<void> => {
    if (isAsking) return;
    setResult({ state: 'asking' });
    try {
      const facts = parseFacts(await checkScriptFacts(script, sent));
      setResult({ state: 'ready', facts: nameSources(facts, sent), of: now });
    } catch (error) {
      setResult({ state: 'failed', message: errorMessage(error) });
    }
  };

  const notSent = [
    links > 0
      ? `${links} ${links === 1 ? 'link' : 'links'} nobody has read yet`
      : '',
    leftOut > 0
      ? `${leftOut} older ${leftOut === 1 ? 'source' : 'sources'} that didn't fit`
      : '',
  ].filter(Boolean);

  return (
    <section aria-labelledby={titleId} className="mt-10">
      <h2 id={titleId} className={sectionTitle}>
        Research and facts
      </h2>
      <p className="mb-4 mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
        {projectId
          ? 'What you know for this video, and where it is from. The whole project uses these.'
          : 'What you know for this video, and where it is from.'}
      </p>
      <ResearchNotes research={research} place={places[0]} />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={
            !hasWords ||
            isAsking ||
            research.loading ||
            research.error !== null ||
            left === 0
          }
          onClick={() => void check()}
          className={secondaryButton}
        >
          {isAsking ? (
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="animate-spin"
            />
          ) : (
            <SearchCheck size={16} aria-hidden="true" />
          )}
          {isAsking ? 'Checking the facts…' : 'Check facts'}
        </button>
        <button
          type="button"
          onClick={() => {
            askSubjectStore.set({ type: 'script', id, title: script.title });
            void navigate('/app/ask');
          }}
          className={quietButton}
        >
          <MessageCircle size={16} aria-hidden="true" />
          Ask about this script
        </button>
      </div>
      <p className="mt-2 max-w-[65ch] text-xs leading-5 text-secondary">
        {left === 0
          ? "You've used today's rewrites, and a check uses one."
          : `Sends the words of the script, its real details and ${sent.length === 0 ? 'no sources, because there are none with text yet' : `${sent.length} ${sent.length === 1 ? 'note or source' : 'notes and sources'}`}. Uses one rewrite${left === null ? '' : `, ${left} left today`}.${notSent.length > 0 ? ` Not sent: ${notSent.join(' and ')}.` : ''}`}
      </p>

      <div aria-live="polite" className="mt-5">
        {result?.state === 'failed' ? (
          <Notice
            action={
              <button
                type="button"
                onClick={() => void check()}
                className={quietButton}
              >
                Try again
              </button>
            }
          >
            {result.message}
          </Notice>
        ) : result?.state === 'ready' ? (
          <>
            {result.of === now ? null : (
              <p className="mb-3 max-w-[65ch] text-sm leading-6 text-amber">
                The script or its sources changed after this check. Check again
                before you film.
              </p>
            )}
            {result.facts.length > 0 ? (
              <FactList facts={result.facts} />
            ) : (
              <p className="max-w-[65ch] text-sm leading-6 text-primary">
                No facts to check were found: no prices, dates, numbers or
                claims about others.
              </p>
            )}
          </>
        ) : null}
      </div>
    </section>
  );
}
