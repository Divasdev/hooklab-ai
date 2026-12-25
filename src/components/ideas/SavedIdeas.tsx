import { Plus, RotateCcw } from 'lucide-react';
import { useId, useState } from 'react';

import { goalLabels } from '../../data/scripts';
import { effortLabels } from '../../data/studio';
import { useLocalStore } from '../../hooks/useLocalStore';
import { efforts, purposes } from '../../types/studio';
import type { OpenCreate } from '../../utils/handoff';
import {
  filterIdeas,
  forgetDismissed,
  noFilter,
  type IdeaFilter,
} from '../../utils/ideas';
import type { OpenScript } from '../../utils/scripts';
import { dismissedStore, type KnownIdea } from '../../utils/workspace';
import { EmptyState } from '../EmptyState';
import { IdeaCard } from '../IdeaCard';
import { Notice } from '../Notice';
import {
  field,
  ideaGrid,
  primaryButton,
  quietButton,
  secondaryButton,
} from '../styles';
import { SelectField } from '../ui/SelectField';
import { SkeletonRows } from '../ui/Skeleton';
import { useIdeaActions } from './useIdeaActions';

interface SavedIdeasProps {
  onCreate: OpenCreate;
  onScript: OpenScript;
}

/** Ideas marked "Not for me", which can still turn out to be good ones. */
function Dismissed({ onRestore }: { onRestore: (idea: KnownIdea) => void }) {
  const ideas = useLocalStore(dismissedStore);
  const [open, setOpen] = useState(false);
  if (ideas.length === 0) return null;
  return (
    <section className="mt-10 border-t border-white/10 pt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`${quietButton} -mx-2`}
      >
        {open ? 'Hide' : 'Show'} {ideas.length}{' '}
        {ideas.length === 1 ? 'idea' : 'ideas'} you passed on
      </button>
      {open ? (
        <ul className="mt-1 max-w-3xl divide-y divide-white/10">
          {ideas.map((idea) => (
            <li key={idea.id} className="flex items-center gap-4 py-2">
              <p className="min-w-0 flex-1 break-words text-sm leading-6 text-primary">
                {idea.title}
              </p>
              <button
                type="button"
                aria-label={`Bring back "${idea.title}"`}
                onClick={() => onRestore(idea)}
                className={quietButton}
              >
                <RotateCcw size={15} aria-hidden="true" />
                Bring back
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Every idea that was kept, whoever thought of it. */
export function SavedIdeas({ onCreate, onScript }: SavedIdeasProps) {
  const actions = useIdeaActions(onCreate, onScript);
  const { ideas, loading, error, retry } = actions.saved;
  const [filter, setFilter] = useState<IdeaFilter>(noFilter);
  const searchId = useId();
  const change = (next: Partial<IdeaFilter>): void =>
    setFilter((current) => ({ ...current, ...next }));
  const series = [
    ...new Set(ideas.flatMap((idea) => (idea.series ? [idea.series] : []))),
  ];
  // Taking the last idea out of a series takes its choice away too.
  const chosen = {
    ...filter,
    series: series.includes(filter.series) ? filter.series : '',
  };
  const visible = filterIdeas(ideas, chosen);

  const add = (
    <button type="button" onClick={actions.startOwn} className={primaryButton}>
      <Plus size={17} aria-hidden="true" />
      Add your own
    </button>
  );

  return (
    <div>
      {loading ? (
        <SkeletonRows label="Loading your ideas" />
      ) : error ? (
        <Notice
          action={
            <button type="button" onClick={retry} className={quietButton}>
              Try again
            </button>
          }
        >
          {error}
        </Notice>
      ) : ideas.length === 0 ? (
        <>
          <EmptyState
            title="No saved ideas yet"
            action={{ to: '/app', label: 'Get ideas' }}
          >
            Save an idea on Today, or write down one of your own. It waits here
            until you film it.
          </EmptyState>
          <button
            type="button"
            onClick={actions.startOwn}
            className={`${secondaryButton} mt-3`}
          >
            <Plus size={17} aria-hidden="true" />
            Add your own
          </button>
        </>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-end gap-3">
            {add}
            {ideas.length > 3 ? (
              <>
                <div className="min-w-0 flex-1 basis-56">
                  <label
                    htmlFor={searchId}
                    className="mb-2 block text-sm font-medium text-secondary"
                  >
                    Search ideas
                  </label>
                  <input
                    id={searchId}
                    type="search"
                    value={filter.query}
                    onChange={(event) => change({ query: event.target.value })}
                    className={field}
                  />
                </div>
                <div className="min-w-0 basis-36">
                  <SelectField
                    label="Effort"
                    value={filter.effort}
                    options={efforts}
                    formatValue={(value) => effortLabels[value]}
                    emptyLabel="Any"
                    onChange={(effort) => change({ effort })}
                  />
                </div>
                <div className="min-w-0 basis-40">
                  <SelectField
                    label="Goal"
                    value={filter.goal}
                    options={purposes}
                    formatValue={(value) => goalLabels[value]}
                    emptyLabel="Any"
                    onChange={(goal) => change({ goal })}
                  />
                </div>
                {series.length > 0 ? (
                  <div className="min-w-0 basis-44">
                    <SelectField
                      label="Series"
                      value={chosen.series}
                      options={series}
                      emptyLabel="Any"
                      onChange={(value) => change({ series: value })}
                    />
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
          {visible.length === 0 ? (
            <p className="text-sm leading-6 text-secondary">
              No idea fits that.{' '}
              <button
                type="button"
                onClick={() => setFilter(noFilter)}
                className={quietButton}
              >
                Show all {ideas.length}
              </button>
            </p>
          ) : (
            <div className={ideaGrid}>
              {visible.map((idea) => (
                <IdeaCard
                  key={idea.id}
                  idea={idea}
                  saved
                  project={actions.projectOf(idea)}
                  menu={actions.menu(idea)}
                  onSave={() => actions.toggleSaved(idea)}
                  onWrite={() => actions.writeHooks(idea)}
                  onScript={() => actions.writeScript(idea)}
                />
              ))}
            </div>
          )}
        </>
      )}
      <Dismissed
        onRestore={(idea) => {
          void actions.saved.save(idea).then((done) => {
            if (done) forgetDismissed(idea);
          });
        }}
      />
      {actions.dialogs}
    </div>
  );
}
