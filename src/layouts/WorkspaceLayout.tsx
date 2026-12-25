import { Menu as MenuIcon, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link, useLocation } from 'react-router-dom';

import { plainIconButton } from '../components/styles';
import { ImportBanner } from '../components/workspace/ImportBanner';
import { NewMenu } from '../components/workspace/NewMenu';
import { SidebarContent } from '../components/workspace/SidebarContent';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { useLocalStore } from '../hooks/useLocalStore';
import { useCan, useTeam } from '../hooks/useTeams';
import { homePath } from '../utils/returnPath';
import { sidebarStore } from '../utils/sidebar';

interface WorkspaceLayoutProps {
  /** Hides the menu for a task that comes before the workspace. */
  bare: boolean;
  onNewProject: () => void;
  children: ReactNode;
}

const brandLink =
  'inline-flex min-h-11 items-center rounded-md font-mono text-xs font-medium uppercase tracking-[0.22em] text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber';

/** Room for the full menu next to a page; below this it starts narrow. */
const wideScreen = '(min-width: 1100px)';

function useIsWide(): boolean {
  const [isWide, setIsWide] = useState(
    () => window.matchMedia(wideScreen).matches,
  );
  useEffect(() => {
    const query = window.matchMedia(wideScreen);
    const update = (): void => setIsWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return isWide;
}

/** The menu on a phone: slides over the page and closes when you go anywhere. */
function Drawer({
  onClose,
  onNewProject,
}: {
  onClose: () => void;
  onNewProject: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(true, panelRef, onClose);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 md:hidden"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        id="workspace-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className="pb-safe flex h-full w-[min(19rem,86vw)] flex-col border-r border-border bg-surface px-3 pt-2 motion-safe:animate-drawerIn"
      >
        <div className="flex items-center justify-between pl-3">
          <Link to={homePath} onClick={onClose} className={brandLink}>
            HookLab.AI
          </Link>
          <button
            type="button"
            aria-label="Close menu"
            onClick={onClose}
            className={plainIconButton}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <SidebarContent
          narrow={false}
          onNavigate={onClose}
          onNewProject={onNewProject}
        />
      </div>
    </div>
  );
}

/** The frame around every page of a signed-in creator. */
export default function WorkspaceLayout({
  bare,
  onNewProject,
  children,
}: WorkspaceLayoutProps) {
  const { pathname } = useLocation();
  const stored = useLocalStore(sidebarStore);
  const isWide = useIsWide();
  const narrow = stored ? stored === 'narrow' : !isWide;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const team = useTeam();
  const canWrite = useCan()('work.write');

  // Going back with the phone's own gesture closes the menu too.
  useEffect(() => closeDrawer(), [pathname, closeDrawer]);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    query.addEventListener('change', closeDrawer);
    return () => query.removeEventListener('change', closeDrawer);
  }, [closeDrawer]);

  const skipLink = (
    <a
      href="#page"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-amber focus:px-4 focus:py-2 focus:text-bg"
    >
      Skip to content
    </a>
  );

  // The page keeps its place in the tree, so leaving the setup steps doesn't
  // restart anything.
  return (
    <div
      className={`min-h-screen bg-bg text-primary ${
        bare
          ? ''
          : `md:grid ${
              narrow
                ? 'md:grid-cols-[4.5rem_minmax(0,1fr)]'
                : 'md:grid-cols-[15.5rem_minmax(0,1fr)]'
            }`
      }`}
    >
      {skipLink}
      {bare ? null : (
        <aside
          aria-label="Workspace menu"
          className="sticky top-0 hidden h-screen flex-col border-r border-border px-3 pb-3 pt-3 md:flex"
        >
          <SidebarContent
            narrow={narrow}
            onNewProject={onNewProject}
            onToggle={() => sidebarStore.set(narrow ? 'open' : 'narrow')}
          />
        </aside>
      )}

      <div className="flex min-w-0 flex-col">
        <header
          className={`sticky top-0 z-30 flex items-center gap-1 border-b border-border bg-bg px-2 py-1 ${bare ? 'justify-center' : 'md:hidden'}`}
        >
          {bare ? (
            <span className={`${brandLink} px-2`}>HookLab.AI</span>
          ) : (
            <>
              <button
                type="button"
                aria-label="Open menu"
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
                className={`${plainIconButton} text-primary`}
              >
                <MenuIcon size={20} aria-hidden="true" />
              </button>
              <Link
                to={homePath}
                className={`mr-auto px-1 ${
                  // Which workspace this is has to be clear with the menu shut.
                  team
                    ? 'inline-flex min-h-11 min-w-0 items-center rounded-md text-sm font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber'
                    : brandLink
                }`}
              >
                {team ? (
                  <span className="truncate">{team.name}</span>
                ) : (
                  'HookLab.AI'
                )}
              </Link>
              {canWrite ? (
                <NewMenu compact onNewProject={onNewProject} />
              ) : null}
            </>
          )}
        </header>

        <main
          id="page"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-[calc(56px+env(safe-area-inset-bottom,0px))] pt-5 outline-none sm:px-6 md:pt-8 lg:px-9"
        >
          {/* What a guest made goes into their own workspace, not a team's. */}
          {bare || team ? null : <ImportBanner />}
          {children}
        </main>
      </div>
      {drawerOpen ? (
        <Drawer onClose={closeDrawer} onNewProject={onNewProject} />
      ) : null}
    </div>
  );
}
