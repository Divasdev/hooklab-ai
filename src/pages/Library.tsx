import { Link, useSearchParams } from 'react-router-dom';

import { HistoryPanel } from '../components/HistoryPanel';
import { SavedIdeas } from '../components/ideas/SavedIdeas';
import { PageHeader } from '../components/PageHeader';
import { ResultsPanel } from '../components/ResultsPanel';
import { SavedHooksPanel } from '../components/SavedHooksPanel';
import { LibraryScripts } from '../components/scripts/LibraryScripts';
import { secondaryButton } from '../components/styles';
import { useHistory } from '../hooks/useHistory';
import { useResults } from '../hooks/useResults';
import { useSavedHooks } from '../hooks/useSavedHooks';
import { useSavedIdeas } from '../hooks/useSavedIdeas';
import { useScripts } from '../hooks/useScripts';
import { useOpenWorkspace, useTeam } from '../hooks/useTeams';
import type { OpenCreate } from '../utils/handoff';
import type { OpenScript } from '../utils/scripts';

const tabs = [
  { id: 'hooks', label: 'Hooks' },
  { id: 'ideas', label: 'Ideas' },
  { id: 'scripts', label: 'Scripts' },
  { id: 'results', label: 'Results' },
  { id: 'history', label: 'History' },
] as const;

export function LibraryPage({
  onCreate,
  onScript,
}: {
  onCreate: OpenCreate;
  onScript: OpenScript;
}) {
  const [params] = useSearchParams();
  const asked = params.get('tab');
  const team = useTeam();
  const open = useOpenWorkspace();
  const tab = tabs.find(({ id }) => id === asked)?.id ?? 'hooks';
  const results = useResults();
  const counts = {
    hooks: useSavedHooks().savedHooks.length,
    ideas: useSavedIdeas().ideas.length,
    scripts: useScripts().data?.length ?? 0,
    results: results.videos.length,
    history: useHistory().total,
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
      {team ? (
        <p className="mt-4 max-w-[65ch] text-sm leading-6 text-secondary">
          {tab === 'ideas' || tab === 'scripts'
            ? `These belong to “${team.name}”. Everyone in the team sees them.`
            : tab === 'results'
              ? 'Results belong to a person, not to a team, so none are kept or shown here.'
              : 'Only you see these, also while a team is open.'}
        </p>
      ) : null}
      <div className="mt-6">
        {tab === 'hooks' ? <SavedHooksPanel onCreate={onCreate} /> : null}
        {tab === 'ideas' ? (
          <SavedIdeas onCreate={onCreate} onScript={onScript} />
        ) : null}
        {tab === 'scripts' ? <LibraryScripts onScript={onScript} /> : null}
        {tab !== 'results' ? null : team ? (
          <button
            type="button"
            onClick={() => open(null, '/app/library?tab=results')}
            className={secondaryButton}
          >
            Open your own results
          </button>
        ) : (
          <ResultsPanel results={results} />
        )}
        {tab === 'history' ? <HistoryPanel onCreate={onCreate} /> : null}
      </div>
    </div>
  );
}
