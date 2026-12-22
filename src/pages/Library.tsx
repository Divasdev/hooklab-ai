import { Link, useSearchParams } from 'react-router-dom';

import { EmptyState } from '../components/EmptyState';
import { HistoryPanel } from '../components/HistoryPanel';
import { IdeaCard } from '../components/IdeaCard';
import { PageHeader } from '../components/PageHeader';
import { ResultsPanel } from '../components/ResultsPanel';
import { SavedHooksPanel } from '../components/SavedHooksPanel';
import { ideaGrid } from '../components/styles';
import { useHistory } from '../hooks/useHistory';
import { useLocalStore } from '../hooks/useLocalStore';
import { useSavedHooks } from '../hooks/useSavedHooks';
import type { OpenCreate } from '../utils/handoff';
import {
  ideaToScript,
  profileStore,
  resultsStore,
  savedIdeasStore,
  toggleSavedIdea,
} from '../utils/workspace';

const tabs = [
  { id: 'hooks', label: 'Hooks' },
  { id: 'ideas', label: 'Ideas' },
  { id: 'results', label: 'Results' },
  { id: 'history', label: 'History' },
] as const;

function SavedIdeas({ onCreate }: { onCreate: OpenCreate }) {
  const ideas = useLocalStore(savedIdeasStore);
  const profile = useLocalStore(profileStore);

  if (ideas.length === 0) {
    return (
      <EmptyState
        title="No saved ideas yet"
        action={{ to: '/app', label: 'Get ideas' }}
      >
        Save an idea on Today and it waits here until you film it.
      </EmptyState>
    );
  }

  return (
    <div className={ideaGrid}>
      {ideas.map((idea) => (
        <IdeaCard
          key={idea.id}
          idea={idea}
          saved
          onSave={() => toggleSavedIdea(idea)}
          onWrite={() =>
            onCreate({
              kind: 'write',
              script: ideaToScript(idea),
              fillIn: idea.fill_in,
              platform: profile?.platform,
              language: profile?.language,
            })
          }
        />
      ))}
    </div>
  );
}

export function LibraryPage({ onCreate }: { onCreate: OpenCreate }) {
  const [params] = useSearchParams();
  const asked = params.get('tab');
  const tab = tabs.find(({ id }) => id === asked)?.id ?? 'hooks';
  const counts = {
    hooks: useSavedHooks().savedHooks.length,
    ideas: useLocalStore(savedIdeasStore).length,
    results: useLocalStore(resultsStore).length,
    history: useHistory().entries.length,
  };

  return (
    <div>
      <PageHeader title="Library" />
      <nav
        aria-label="Library"
        className="no-scrollbar -mx-4 mt-3 flex overflow-x-auto border-b border-white/10 px-4 sm:mx-0 sm:px-0"
      >
        {tabs.map(({ id, label }) => (
          <Link
            key={id}
            to={`/app/library?tab=${id}`}
            replace
            aria-current={tab === id ? 'page' : undefined}
            className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber ${
              tab === id
                ? 'border-amber font-semibold text-primary'
                : 'border-transparent text-secondary hover:text-cyan'
            }`}
          >
            {label}
            {counts[id] > 0 ? (
              <span className="tabular-nums text-secondary">{counts[id]}</span>
            ) : null}
          </Link>
        ))}
      </nav>
      <div className="mt-6">
        {tab === 'hooks' ? <SavedHooksPanel onCreate={onCreate} /> : null}
        {tab === 'ideas' ? <SavedIdeas onCreate={onCreate} /> : null}
        {tab === 'results' ? <ResultsPanel /> : null}
        {tab === 'history' ? <HistoryPanel onCreate={onCreate} /> : null}
      </div>
    </div>
  );
}
