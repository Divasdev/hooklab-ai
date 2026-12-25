import { Check, LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { entryPath, projectPath, scriptsPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import { useCalendar, useCalendarZone } from '../../hooks/useCalendar';
import type { ProposalActions } from '../../hooks/useProposal';
import { useScripts } from '../../hooks/useScripts';
import type { Scene } from '../../types/scripts';
import { sceneName } from '../../utils/askContext';
import {
  changeProposal,
  type ChatTurn,
  type StoredProposal,
} from '../../utils/chat';
import { longDay } from '../../utils/research';
import { placeEntries } from '../../utils/planEntries';
import { sceneFromDraft, sceneSeconds } from '../../utils/scripts';
import { formatTime } from '../../utils/timeZone';
import { Notice } from '../Notice';
import { NumberWarning } from '../NumberWarning';
import {
  primaryButton,
  quietButton,
  secondaryButton,
  textLink,
} from '../styles';

type Proposal<Kind extends StoredProposal['kind']> = Extract<
  StoredProposal,
  { kind: Kind }
>;

const when = (day: string | null, time: string | null): string =>
  day ? `${longDay(day)}${time ? `, ${formatTime(time)}` : ''}` : 'No day yet';

const headings: Record<StoredProposal['kind'], string> = {
  idea: 'A new idea',
  scene: 'A new text for one scene',
  plan: 'A new video in your calendar',
  move: 'Another day for a planned video',
};
const acceptLabels: Record<StoredProposal['kind'], string> = {
  idea: 'Save this idea',
  scene: 'Use this version',
  plan: 'Put it in the calendar',
  move: 'Move it',
};

/** How it is now next to how it would be. */
function BeforeAfter({
  before,
  after,
  isDone,
}: {
  before: ReactNode;
  after: ReactNode;
  isDone: boolean;
}) {
  return (
    <dl className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <div className="min-w-0">
        <dt className="text-sm text-secondary">{isDone ? 'Before' : 'Now'}</dt>
        <dd className="mt-1 break-words text-sm leading-6 text-secondary">
          {before}
        </dd>
      </div>
      <div className="min-w-0">
        <dt className="text-sm font-semibold text-primary">
          {isDone ? 'After' : 'Suggested'}
        </dt>
        <dd className="mt-1 break-words text-sm leading-6 text-primary">
          {after}
        </dd>
      </div>
    </dl>
  );
}

function SceneText({
  scene,
}: {
  scene: Pick<Scene, 'spoken' | 'onScreen' | 'visual' | 'hold' | 'fillIn'>;
}) {
  return (
    <>
      <p className="whitespace-pre-wrap text-base leading-7">
        {scene.spoken || 'Nothing is said in this scene.'}
      </p>
      {scene.onScreen ? <p>On screen: {scene.onScreen}</p> : null}
      {scene.visual ? <p>Shot: {scene.visual}</p> : null}
      {scene.fillIn ? (
        <p className="text-amber">You add: {scene.fillIn}</p>
      ) : null}
      <p className="text-secondary">About {sceneSeconds(scene)} s</p>
    </>
  );
}

function IdeaText({ proposal }: { proposal: Proposal<'idea'> }) {
  const { idea } = proposal;
  return (
    <div className="text-sm leading-6">
      <p className="font-display text-lg font-semibold leading-snug">
        {idea.title}
      </p>
      {idea.angle ? <p className="mt-1 text-secondary">{idea.angle}</p> : null}
      {idea.hook ? (
        <p className="mt-2 text-base font-medium leading-7">“{idea.hook}”</p>
      ) : null}
      {idea.shots.length > 0 ? (
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-secondary marker:text-muted">
          {idea.shots.map((shot, index) => (
            <li key={`${index}-${shot}`}>{shot}</li>
          ))}
        </ol>
      ) : null}
      {idea.fill_in ? (
        <p className="mt-2 text-amber">You add: {idea.fill_in}</p>
      ) : null}
      <NumberWarning numbers={idea.check_numbers} />
    </div>
  );
}

/** One suggested change. Nothing happens before the button is pressed. */
export function ProposalCard({
  turn,
  proposal,
  actions,
}: {
  turn: ChatTurn;
  proposal: StoredProposal;
  actions: ProposalActions;
}) {
  const hasAccount = useAccountId() !== '';
  const scripts = useScripts();
  const calendar = useCalendar();
  const { zone } = useCalendarZone();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const titleId = useId();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const { state } = proposal;
  const isDone = state === 'done';

  if (state === 'dismissed') {
    return (
      <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm leading-6 text-secondary">
        You didn't take this suggestion.
        <button
          type="button"
          onClick={() => changeProposal(turn.id, { state: 'open' })}
          className={quietButton}
        >
          Show it again
        </button>
      </p>
    );
  }

  const run = async (action: ProposalActions['accept']): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const refused = await action(turn);
    if (!alive.current) return;
    setBusy(false);
    setProblem(refused);
  };

  let body: ReactNode = null;
  let gone: string | null = null;
  let warning: string | null = null;
  let goTo: { to: string; label: string } | null = null;

  if (proposal.kind === 'idea') {
    body = <IdeaText proposal={proposal} />;
    goTo =
      turn.about?.type === 'project'
        ? { to: projectPath(turn.about.id), label: 'Open the project' }
        : { to: '/app/library', label: 'See your saved ideas' };
  } else if (proposal.kind === 'scene') {
    const script = scripts.data?.find(({ id }) => id === proposal.scriptId);
    const scene = script?.scenes.find(({ id }) => id === proposal.sceneId);
    const next = sceneFromDraft(proposal.draft, proposal.sceneId);
    const before = isDone
      ? proposal.undo?.kind === 'scene'
        ? proposal.undo.before
        : undefined
      : scene;
    if (!isDone && !scripts.isPending && !scene) {
      gone = 'That scene is gone, so this can no longer be used.';
    }
    const { asked } = proposal;
    if (
      !isDone &&
      scene &&
      asked &&
      (asked.spoken !== scene.spoken ||
        asked.onScreen !== scene.onScreen ||
        asked.visual !== scene.visual)
    ) {
      warning =
        'You changed this scene after asking. Using this replaces those changes too.';
    }
    body = (
      <>
        {script ? (
          <p className="text-sm leading-6 text-secondary">
            “{script.title}”, {sceneName(script.scenes, proposal.sceneId)}
          </p>
        ) : null}
        <BeforeAfter
          isDone={isDone}
          before={before ? <SceneText scene={before} /> : 'Not there any more.'}
          after={
            <>
              <SceneText scene={next} />
              <NumberWarning numbers={proposal.draft.check_numbers} />
            </>
          }
        />
      </>
    );
    goTo = {
      to: scriptsPath(hasAccount, proposal.scriptId),
      label: 'Open the script',
    };
  } else if (proposal.kind === 'plan') {
    body = (
      <>
        <p className="text-base font-medium leading-7 text-primary">
          {proposal.title}
        </p>
        <BeforeAfter
          isDone={isDone}
          before="Not in your calendar"
          after={when(proposal.day, proposal.time)}
        />
      </>
    );
    goTo = {
      to:
        proposal.undo?.kind === 'plan'
          ? entryPath(proposal.undo.entryId)
          : '/app/plan',
      label: 'See it in the calendar',
    };
  } else {
    const entry = placeEntries(calendar.entries, zone).find(
      ({ id }) => id === proposal.entryId,
    );
    if (!isDone && !calendar.loading && !entry) {
      gone = "That video isn't in your calendar any more.";
    }
    const back = proposal.undo?.kind === 'move' ? proposal.undo.before : null;
    body = (
      <>
        {entry ? (
          <p className="text-base font-medium leading-7 text-primary">
            {entry.title}
          </p>
        ) : null}
        <BeforeAfter
          isDone={isDone}
          before={
            isDone && back
              ? when(back.day, back.time)
              : entry
                ? when(entry.shown.day, entry.shown.time)
                : 'Not there any more.'
          }
          after={when(proposal.day, proposal.time)}
        />
      </>
    );
    goTo = {
      to: entryPath(proposal.entryId),
      label: 'See it in the calendar',
    };
  }

  return (
    <section
      aria-labelledby={titleId}
      aria-busy={busy}
      className="mt-4 rounded-lg bg-surface-elevated p-4 sm:p-5"
    >
      <h3 id={titleId} className="text-sm font-semibold text-primary">
        {headings[proposal.kind]}
      </h3>
      {proposal.why ? (
        <p className="mb-3 mt-1 max-w-[60ch] text-sm leading-6 text-secondary">
          {proposal.why}
        </p>
      ) : (
        <div className="h-2" />
      )}
      {body}
      {warning ? (
        <p className="mt-3 text-sm leading-6 text-amber">{warning}</p>
      ) : null}
      {problem ? (
        <div className="mt-4">
          <Notice>{problem}</Notice>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        {isDone ? (
          <>
            <p
              role="status"
              className="flex items-center gap-2 text-sm font-medium text-cyan"
            >
              <Check size={16} aria-hidden="true" />
              Done
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(actions.undo)}
              className={secondaryButton}
            >
              {busy ? 'Undoing…' : 'Undo'}
            </button>
            {goTo ? (
              <Link
                to={goTo.to}
                className={`${textLink} inline-flex min-h-11 items-center text-sm`}
              >
                {goTo.label}
              </Link>
            ) : null}
          </>
        ) : gone ? (
          <p className="text-sm leading-6 text-amber">{gone}</p>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(actions.accept)}
              className={primaryButton}
            >
              {busy ? (
                <LoaderCircle
                  size={16}
                  aria-hidden="true"
                  className="animate-spin"
                />
              ) : null}
              {acceptLabels[proposal.kind]}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => changeProposal(turn.id, { state: 'dismissed' })}
              className={quietButton}
            >
              No thanks
            </button>
            <p className="text-xs leading-5 text-secondary">
              Nothing changes until you say so.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
