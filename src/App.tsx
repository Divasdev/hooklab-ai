import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';

import { AppShell } from './components/AppShell';
import { EmptyState } from './components/EmptyState';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Notice } from './components/Notice';
import { PageHeader } from './components/PageHeader';
import { PageFallback } from './components/RouteHelpers';
import { quietButton, textLink } from './components/styles';
import { Skeleton } from './components/ui/Skeleton';
import { Toaster } from './components/ui/Toaster';
import {
  isOpenAppPath,
  projectPath,
  readId,
  scriptsPath,
  studioPath,
} from './config/routes';
import { useProfile, useTeamId } from './hooks/useAccountData';
import { useAccountSync } from './hooks/useAccountSync';
import { useAuth } from './hooks/useAuth';
import { useLocalStore } from './hooks/useLocalStore';
import { usePageMeta } from './hooks/usePageMeta';
import { useCan } from './hooks/useTeams';
import { getAccountId } from './lib/accountScope';
import { Setup } from './pages/Setup';
import { Today } from './pages/Today';
import { You } from './pages/You';
import { QueryProvider } from './providers/QueryProvider';
import { WorkspaceProvider } from './providers/WorkspaceProvider';
import { creatorTypes } from './types/creator';
import type { ProjectFields } from './types/projects';
import type { CreateHandoff } from './utils/handoff';
import type { ScriptSeed } from './utils/scripts';
import { setupStore, startSetup } from './utils/scriptSetup';
import { showToast } from './utils/toast';
import { signInPath } from './utils/returnPath';
import { profileStore } from './utils/workspace';

const loadWorkspace = () => import('./layouts/WorkspaceLayout');
// Signed in already, so it will be needed: fetch it together with the account.
if (getAccountId()) void loadWorkspace().catch(() => undefined);

const WorkspaceLayout = lazy(loadWorkspace);

/** The big pages behind the main tabs, by the start of their address. */
const mainPages = {
  '/app/create': () => import('./pages/Create'),
  '/app/ask': () => import('./pages/Ask'),
  '/app/plan': () => import('./pages/Plan'),
  '/app/library': () => import('./pages/Library'),
};
const Create = lazy(() =>
  mainPages['/app/create']().then((page) => ({ default: page.Create })),
);
const Ask = lazy(() =>
  mainPages['/app/ask']().then((page) => ({ default: page.Ask })),
);
const PlanPage = lazy(() =>
  mainPages['/app/plan']().then((page) => ({ default: page.PlanPage })),
);
const LibraryPage = lazy(() =>
  mainPages['/app/library']().then((page) => ({ default: page.LibraryPage })),
);
// The one that is asked for right away; the rest once there is nothing to do,
// so that changing tabs never waits.
for (const [address, load] of Object.entries(mainPages)) {
  const fetchIt = (): void => void load().catch(() => undefined);
  const isWanted =
    window.location.pathname.startsWith(address) ||
    (address === '/app/create' &&
      window.location.pathname.startsWith('/studio/hooks'));
  if (isWanted) fetchIt();
  else window.setTimeout(fetchIt, 2500);
}

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Scripts = lazy(() => import('./pages/Scripts'));
const Projects = lazy(() => import('./pages/Projects'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const Deals = lazy(() => import('./pages/Deals'));
const DealDetail = lazy(() => import('./pages/DealDetail'));
const MediaKit = lazy(() => import('./pages/MediaKit'));
const ProjectDialog = lazy(() => import('./components/projects/ProjectDialog'));
const CreatorProfile = lazy(() => import('./pages/CreatorProfile'));
const Settings = lazy(() => import('./pages/Settings'));
const Team = lazy(() => import('./pages/Team'));
const PlanReader = lazy(() =>
  import('./pages/PlanReader').then((page) => ({ default: page.PlanReader })),
);
const Onboarding = lazy(() => import('./pages/Onboarding'));

const titles = {
  today: 'What to film today',
  create: 'Create hooks',
  scripts: 'Scripts',
  ask: 'Ask',
  plan: 'Plan',
  library: 'Library',
  you: 'You',
  setup: 'What do you make?',
  dashboard: 'Home',
  projects: 'Projects',
  project: 'Project',
  deals: 'Brand deals',
  deal: 'Brand deal',
  mediakit: 'Media kit',
  creator: 'Creator DNA',
  settings: 'Settings',
  team: 'Team',
  onboarding: 'Set up your workspace',
} as const;
type Page = keyof typeof titles;

const openPages: readonly Page[] = [
  'create',
  'scripts',
  'ask',
  'plan',
  'library',
  'you',
  'setup',
];
const accountPages: Record<string, Page> = {
  '/dashboard': 'dashboard',
  '/studio/hooks': 'create',
  '/studio/scripts': 'scripts',
  '/projects': 'projects',
  '/deals': 'deals',
  '/deals/media-kit': 'mediakit',
  '/creator-profile': 'creator',
  '/settings': 'settings',
  '/team': 'team',
  '/onboarding': 'onboarding',
};

/** These keep their place, and finish running requests, while you look around. */
const keptPages: readonly Page[] = [
  'today',
  'create',
  'scripts',
  'ask',
  'plan',
  'creator',
];

/** Pages that make something. In a team, someone who only reads has none. */
const writersPages: readonly Page[] = ['today', 'create', 'ask', 'library'];

const pageAt = (address: string): Page | undefined => {
  const pathname = address.replace(/(.)\/$/, '$1');
  if (pathname === '/app') return 'today';
  if (pathname in accountPages) return accountPages[pathname];
  if (readId(pathname.replace('/projects/', ''))) return 'project';
  if (readId(pathname.replace('/deals/', ''))) return 'deal';
  return openPages.find((page) => pathname === `/app/${page}`);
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

/** Where an account keeps what a guest finds on another page. */
const accountAddress = (
  page: Page | undefined,
  pathname: string,
  search: string,
  hash: string,
): string | null => {
  if (page === 'create' && isOpenAppPath(pathname)) {
    return `${studioPath()}${search}`;
  }
  if (page === 'scripts' && isOpenAppPath(pathname)) {
    return `${scriptsPath(true)}${search}`;
  }
  if (page === 'setup') return '/creator-profile';
  if (page === 'you') {
    return hash === '#voice' || hash === '#profile'
      ? `/creator-profile${hash === '#voice' ? '#my-voice' : ''}`
      : `/settings${hash === '#look' ? '#appearance' : hash}`;
  }
  return null;
};

function PageLoading() {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="mt-3 h-4 w-80 max-w-full" />
        <Skeleton className="mt-10 h-4 w-full max-w-2xl" />
        <Skeleton className="mt-3 h-4 w-3/4 max-w-xl" />
      </div>
    </div>
  );
}

interface AppPagesProps {
  hasAccount: boolean;
  /** Said above every page, such as "you are working as a guest". */
  notice?: ReactNode;
}

function AppPages({ hasAccount, notice }: AppPagesProps) {
  const location = useLocation();
  const { pathname, search, hash } = location;
  const state: unknown = location.state;
  const navigate = useNavigate();
  const profile = useLocalStore(profileStore);
  const account = useProfile().data;
  const teamId = useTeamId();
  const canWrite = useCan()('work.write');
  const page = pageAt(pathname);
  const [visited, setVisited] = useState<ReadonlySet<Page>>(new Set());
  const [handoff, setHandoff] = useState<CreateHandoff | null>(null);
  const [fetchIdeas, setFetchIdeas] = useState(false);
  const [newProject, setNewProject] = useState<Partial<ProjectFields> | null>(
    null,
  );
  const scrollPositions = useRef<Partial<Record<string, number>>>({});

  if (page && keptPages.includes(page) && !visited.has(page)) {
    setVisited(new Set(visited).add(page));
  }

  // Two projects or scripts are two places, everything else is one per page.
  const place =
    page === 'project' || page === 'deal'
      ? pathname
      : page === 'scripts'
        ? `scripts${search}`
        : page;
  useLayoutEffect(() => {
    if (!place) return;
    window.scrollTo({
      top: scrollPositions.current[place] ?? 0,
      behavior: 'instant',
    });
    // The pressed control may be gone with its page; start from the new one.
    const focused = document.activeElement;
    if (!focused || focused === document.body || !focused.checkVisibility?.()) {
      document.getElementById('page')?.focus({ preventScroll: true });
    }
    const remember = (): void => {
      scrollPositions.current[place] = window.scrollY;
    };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [place]);

  const openCreate = useCallback(
    (next: CreateHandoff) => {
      scrollPositions.current.create = 0;
      setHandoff({ ...next });
      const projectId =
        next.kind === 'write' ? next.project?.id : next.entry.projectId;
      void navigate(hasAccount ? studioPath(projectId) : '/app/create');
    },
    [navigate, hasAccount],
  );
  const openScript = useCallback(
    (seed: ScriptSeed) => {
      const unfinished = startSetup(seed);
      if (unfinished) {
        showToast('The script you were setting up was put aside.', {
          action: {
            label: 'Bring it back',
            run: () => setupStore.set(unfinished),
          },
        });
      }
      scrollPositions.current['scripts?new=1'] = 0;
      void navigate(`${scriptsPath(hasAccount)}?new=1`);
    },
    [navigate, hasAccount],
  );
  const openNewProject = useCallback(
    (fields: Partial<ProjectFields> = {}) => setNewProject(fields),
    [],
  );
  const ideasFetched = useCallback(() => setFetchIdeas(false), []);

  if (!page) {
    const home =
      ['/projects', '/deals'].find((path) => pathname.startsWith(path)) ??
      '/app';
    return <Navigate to={home} replace />;
  }
  if (page === 'today' && isOldCreateLink(search)) {
    return <Navigate to={`/app/create${search}`} replace />;
  }
  if (!canWrite && writersPages.includes(page)) {
    return <Navigate to="/dashboard" replace />;
  }
  if (hasAccount) {
    const address = accountAddress(page, pathname, search, hash);
    if (address) return <Navigate to={address} replace />;
    // The setup steps are about one's own work, so a team's home comes without.
    if (
      page === 'dashboard' &&
      !teamId &&
      account &&
      !account.onboardingCompleted
    ) {
      return <Navigate to="/onboarding" replace />;
    }
  }

  const needsProfile = page === 'today' || page === 'ask';
  const asksFirst = !profile && needsProfile;
  const wantedType = new URLSearchParams(search).get('type');

  const keep = (name: Page, content: ReactNode): ReactNode =>
    visited.has(name) || page === name ? (
      <div key={name} hidden={page !== name || asksFirst}>
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<PageLoading />}>{content}</Suspense>
        </ErrorBoundary>
      </div>
    ) : null;
  const show = (name: Page, content: ReactNode): ReactNode =>
    page === name ? (
      <ErrorBoundary key={place} resetKey={pathname}>
        <Suspense fallback={<PageLoading />}>{content}</Suspense>
      </ErrorBoundary>
    ) : null;

  const content = (
    <>
      <PageTitle page={page} />
      {notice}
      {asksFirst && hasAccount ? (
        <>
          <PageHeader title={titles[page]} />
          <EmptyState
            title={
              teamId
                ? 'First, what does this team make?'
                : 'First, what do you make?'
            }
            action={{ to: '/creator-profile', label: 'Open Creator DNA' }}
          >
            {teamId
              ? 'Ideas and answers are written for one kind of videos. An admin picks it in Creator DNA and this page starts working.'
              : 'Ideas and answers are written for your kind of videos. Pick what you make in Creator DNA and this page starts working.'}
          </EmptyState>
        </>
      ) : page === 'setup' || asksFirst ? (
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
              onScript={openScript}
            />,
          )
        : null}
      {keep(
        'create',
        <Create
          active={page === 'create'}
          handoff={handoff}
          onScript={openScript}
        />,
      )}
      {keep('scripts', <Scripts active={page === 'scripts'} />)}
      {profile
        ? keep(
            'ask',
            <Ask
              profile={profile}
              active={page === 'ask'}
              onCreate={openCreate}
              onScript={openScript}
            />,
          )
        : null}
      {keep(
        'plan',
        canWrite ? (
          <PlanPage
            active={page === 'plan'}
            onCreate={openCreate}
            onScript={openScript}
          />
        ) : (
          <PlanReader />
        ),
      )}
      {show(
        'library',
        <LibraryPage onCreate={openCreate} onScript={openScript} />,
      )}
      {show('you', <You />)}
      {hasAccount ? (
        <>
          {show(
            'dashboard',
            <Dashboard
              onCreate={openCreate}
              onScript={openScript}
              onNewProject={openNewProject}
            />,
          )}
          {show('projects', <Projects onNewProject={openNewProject} />)}
          {show(
            'project',
            <ProjectDetail
              projectId={pathname.replace(/^\/projects\/|\/$/g, '')}
              onCreate={openCreate}
              onScript={openScript}
            />,
          )}
          {show('deals', <Deals />)}
          {show(
            'deal',
            <DealDetail dealId={pathname.replace(/^\/deals\/|\/$/g, '')} />,
          )}
          {show('mediakit', <MediaKit />)}
          {keep(
            'creator',
            <Suspense fallback={<PageLoading />}>
              <CreatorProfile active={page === 'creator'} />
            </Suspense>,
          )}
          {show('settings', <Settings />)}
          {show('team', <Team />)}
          {show('onboarding', <Onboarding onNewProject={openNewProject} />)}
        </>
      ) : null}
    </>
  );

  if (!hasAccount) return <AppShell>{content}</AppShell>;
  return (
    <WorkspaceLayout
      // The setup steps are one task; the menu comes after them.
      bare={page === 'onboarding'}
      onNewProject={openNewProject}
    >
      {content}
      {newProject ? (
        <Suspense fallback={null}>
          <ProjectDialog
            initial={newProject}
            onClose={() => setNewProject(null)}
            onSaved={(project) => {
              setNewProject(null);
              void navigate(projectPath(project.id));
            }}
          />
        </Suspense>
      ) : null}
    </WorkspaceLayout>
  );
}

/** Comes before the pages, so a page can still set a more exact title. */
function PageTitle({ page }: { page: Page }) {
  usePageMeta(`${titles[page]} – HookLab.AI`, '/app');
  return null;
}

/** Waits for what the pages start from: Creator DNA and preferences. */
function AccountPages() {
  const synced = useAccountSync();
  const { isPending } = useProfile();
  return synced && !isPending ? <AppPages hasAccount /> : <PageFallback />;
}

function Unreachable({ onRetry }: { onRetry: () => Promise<void> }) {
  const [trying, setTrying] = useState(false);
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-5 text-primary">
      <div role="alert" className="max-w-md">
        <h1 className="font-display text-2xl font-semibold">
          Your account can't be reached
        </h1>
        <p className="mt-2 text-sm leading-6 text-secondary">
          Check your connection and try again. Your projects are safe. You can
          also write hooks without your account meanwhile.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <button
            type="button"
            disabled={trying}
            onClick={() => {
              setTrying(true);
              void onRetry().finally(() => setTrying(false));
            }}
            className={`${quietButton} border border-white/15 px-4 text-primary`}
          >
            {trying ? 'Trying…' : 'Try again'}
          </button>
          <Link to="/app" className={textLink}>
            Use without your account
          </Link>
        </div>
      </div>
    </main>
  );
}

/** Decides whose app this is, and sends people without a session to sign in. */
function Gate() {
  const { status, user, ended, connect } = useAuth();
  const { pathname, search } = useLocation();
  const isOpen = isOpenAppPath(pathname);
  // True from being signed in until the next page after signing out.
  const justLeft = useRef(false);
  useEffect(() => {
    if (user) justLeft.current = true;
    else if (isOpen && status !== 'loading') justLeft.current = false;
  }, [user, isOpen, status]);

  if (status === 'loading') return <PageFallback />;
  if (user) {
    return (
      <Suspense fallback={<PageFallback />}>
        <WorkspaceProvider key={user.id}>
          {(workspace) => <AccountPages key={workspace} />}
        </WorkspaceProvider>
      </Suspense>
    );
  }
  if (!isOpen) {
    if (status === 'unreachable') return <Unreachable onRetry={connect} />;
    // The next person here should not be sent to the last one's project.
    if (ended === 'left' && justLeft.current)
      return <Navigate to="/app" replace />;
    return (
      <Navigate
        to={signInPath(`${pathname}${search}`)}
        state={{ expired: ended === 'expired' }}
        replace
      />
    );
  }

  const notice =
    status === 'unreachable' ? (
      <Notice
        action={
          <button
            type="button"
            onClick={() => void connect()}
            className={quietButton}
          >
            Try again
          </button>
        }
      >
        Your account can't be reached, so this is a separate copy without it.
        What you make here stays in this browser.
      </Notice>
    ) : ended === 'expired' ? (
      <Notice
        action={
          <Link to={signInPath(`${pathname}${search}`)} className={textLink}>
            Sign in
          </Link>
        }
      >
        Your session ended, so this page no longer shows your account.
      </Notice>
    ) : null;
  return (
    <AppPages
      key="guest"
      hasAccount={false}
      notice={notice ? <div className="mb-6">{notice}</div> : null}
    />
  );
}

export default function App() {
  return (
    <QueryProvider>
      <Gate />
      <Toaster />
    </QueryProvider>
  );
}
