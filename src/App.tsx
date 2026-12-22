import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useLocalStore } from './hooks/useLocalStore';
import { usePageMeta } from './hooks/usePageMeta';
import { Ask } from './pages/Ask';
import { Create } from './pages/Create';
import { LibraryPage } from './pages/Library';
import { PlanPage } from './pages/Plan';
import { Setup } from './pages/Setup';
import { Today } from './pages/Today';
import { You } from './pages/You';
import { creatorTypes } from './types/creator';
import type { CreateHandoff } from './utils/handoff';
import { profileStore } from './utils/workspace';

const titles = {
  today: 'What to film today',
  create: 'Create hooks',
  ask: 'Ask',
  plan: 'Your week',
  library: 'Library',
  you: 'You',
  setup: 'What do you make?',
} as const;
type Page = keyof typeof titles;

/** These keep their place, and finish running requests, while you look around. */
const keptPages: readonly Page[] = ['today', 'create', 'ask', 'plan'];

const pageAt = (pathname: string): Page | undefined => {
  const name = pathname.replace(/^\/app\/?/, '').replace(/\/$/, '');
  if (name === '') return 'today';
  return (Object.keys(titles) as Page[]).find(
    (page) => page === name && page !== 'today',
  );
};

/** Links made before Create had its own address: shared hooks, bookmarks. */
const isOldCreateLink = (search: string): boolean =>
  ['mode', 'lang', 'run', 'h'].some((name) =>
    new URLSearchParams(search).has(name),
  );

const returnPath = (state: unknown): string => {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/app')
    ? from
    : '/app/you';
};

function App() {
  const location = useLocation();
  const { pathname, search } = location;
  const state: unknown = location.state;
  const navigate = useNavigate();
  const profile = useLocalStore(profileStore);
  const page = pageAt(pathname);
  const [visited, setVisited] = useState<ReadonlySet<Page>>(new Set());
  const [handoff, setHandoff] = useState<CreateHandoff | null>(null);
  const [fetchIdeas, setFetchIdeas] = useState(false);
  const scrollPositions = useRef<Partial<Record<Page, number>>>({});

  if (page && keptPages.includes(page) && !visited.has(page)) {
    setVisited(new Set(visited).add(page));
  }

  usePageMeta(`${page ? titles[page] : 'App'} – HookLab.AI`, '/app');

  useLayoutEffect(() => {
    if (!page) return;
    window.scrollTo({
      top: scrollPositions.current[page] ?? 0,
      behavior: 'instant',
    });
    // The pressed control may be gone with its page; start from the new one.
    const focused = document.activeElement;
    if (!focused || focused === document.body || !focused.checkVisibility?.()) {
      document.getElementById('page')?.focus({ preventScroll: true });
    }
    const remember = (): void => {
      scrollPositions.current[page] = window.scrollY;
    };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [page]);

  const openCreate = useCallback(
    (next: CreateHandoff) => {
      scrollPositions.current.create = 0;
      setHandoff({ ...next });
      void navigate('/app/create');
    },
    [navigate],
  );
  const ideasFetched = useCallback(() => setFetchIdeas(false), []);

  if (!page) return <Navigate to="/app" replace />;
  if (page === 'today' && isOldCreateLink(search)) {
    return <Navigate to={`/app/create${search}`} replace />;
  }

  const asksFirst =
    !profile && (page === 'today' || page === 'ask' || page === 'plan');
  const wantedType = new URLSearchParams(search).get('type');

  const keep = (name: Page, content: ReactNode): ReactNode =>
    visited.has(name) || page === name ? (
      <div key={name} hidden={page !== name || asksFirst}>
        <ErrorBoundary resetKey={pathname}>{content}</ErrorBoundary>
      </div>
    ) : null;

  return (
    <AppShell>
      {page === 'setup' || asksFirst ? (
        <ErrorBoundary resetKey={pathname}>
          <Setup
            initialType={creatorTypes.find((type) => type === wantedType)}
            onDone={(isNew) => {
              if (page === 'setup') {
                void navigate(isNew ? '/app' : returnPath(state));
              }
              if (isNew && (page === 'setup' || page === 'today')) {
                setFetchIdeas(true);
              }
            }}
            onCancel={() => void navigate(returnPath(state))}
          />
        </ErrorBoundary>
      ) : null}
      {profile
        ? keep(
            'today',
            <Today
              profile={profile}
              fetchNow={fetchIdeas}
              onFetched={ideasFetched}
              onCreate={openCreate}
            />,
          )
        : null}
      {keep('create', <Create active={page === 'create'} handoff={handoff} />)}
      {profile
        ? keep(
            'ask',
            <Ask
              profile={profile}
              active={page === 'ask'}
              onCreate={openCreate}
            />,
          )
        : null}
      {profile
        ? keep('plan', <PlanPage profile={profile} onCreate={openCreate} />)
        : null}
      {page === 'library' ? (
        <ErrorBoundary resetKey={pathname}>
          <LibraryPage onCreate={openCreate} />
        </ErrorBoundary>
      ) : null}
      {page === 'you' ? (
        <ErrorBoundary resetKey={pathname}>
          <You />
        </ErrorBoundary>
      ) : null}
    </AppShell>
  );
}

export default App;
