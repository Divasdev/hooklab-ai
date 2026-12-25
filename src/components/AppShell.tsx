import {
  CalendarDays,
  FileText,
  Lightbulb,
  Library,
  LogIn,
  MessageCircle,
  Scissors,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';

import { accountsAvailable } from '../config/supabase';
import { useAccount } from '../hooks/useAccount';
import { remaining } from '../utils/account';

const tabs: Array<{ to: string; label: string; Icon: LucideIcon }> = [
  { to: '/app', label: 'Today', Icon: Lightbulb },
  { to: '/app/create', label: 'Create', Icon: Scissors },
  { to: '/app/scripts', label: 'Scripts', Icon: FileText },
  { to: '/app/ask', label: 'Ask', Icon: MessageCircle },
  { to: '/app/plan', label: 'Plan', Icon: CalendarDays },
  { to: '/app/library', label: 'Library', Icon: Library },
];

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber';

const brand = (
  <Link
    to="/"
    aria-label="HookLab.AI home"
    className={`inline-flex min-h-11 items-center rounded-md font-mono text-xs font-medium uppercase tracking-[0.22em] text-amber ${focusRing}`}
  >
    HookLab.AI
  </Link>
);

/** Navigation around every page of the app: a side bar, or tabs on a phone. */
export function AppShell({ children }: { children: ReactNode }) {
  const { status } = useAccount();
  const isPro = status?.plan === 'pro';
  const cuts = remaining(status, 'generate');

  return (
    <div className="min-h-screen bg-bg text-primary md:grid md:grid-cols-[13.5rem_minmax(0,1fr)]">
      <a
        href="#page"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-amber focus:px-4 focus:py-2 focus:text-bg"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-screen flex-col border-r border-border px-3 py-4 md:flex">
        <div className="px-3">{brand}</div>
        <nav aria-label="App" className="mt-5 space-y-1">
          {tabs.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/app'}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors ${focusRing} ${
                  isActive
                    ? 'bg-surface-elevated font-semibold text-amber'
                    : 'text-secondary hover:bg-white/5 hover:text-primary'
                }`
              }
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-2">
          {cuts !== null ? (
            <p className="px-3 text-xs leading-5 text-secondary">
              {isPro ? 'Pro' : 'Free'} · {cuts} {cuts === 1 ? 'cut' : 'cuts'}{' '}
              left today
            </p>
          ) : null}
          <NavLink
            to="/app/you"
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors ${focusRing} ${
                isActive
                  ? 'bg-surface-elevated font-semibold text-amber'
                  : 'text-secondary hover:bg-white/5 hover:text-primary'
              }`
            }
          >
            <UserRound size={18} aria-hidden="true" />
            You
          </NavLink>
          {accountsAvailable ? (
            <Link
              to="/login"
              className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm text-secondary transition-colors hover:bg-white/5 hover:text-primary ${focusRing}`}
            >
              <LogIn size={18} aria-hidden="true" />
              Sign in
            </Link>
          ) : null}
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between border-b border-border px-4 py-1.5 md:hidden">
          {brand}
          <div className="flex items-center gap-1">
            {accountsAvailable ? (
              <Link
                to="/login"
                className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm text-secondary ${focusRing}`}
              >
                Sign in
              </Link>
            ) : null}
            <NavLink
              to="/app/you"
              aria-label="You: profile, voice, plan and data"
              className={({ isActive }) =>
                `grid h-11 w-11 place-items-center rounded-md ${focusRing} ${
                  isActive ? 'text-amber' : 'text-secondary'
                }`
              }
            >
              <UserRound size={20} aria-hidden="true" />
            </NavLink>
          </div>
        </header>

        <main
          id="page"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-[calc(96px+env(safe-area-inset-bottom,0px))] pt-5 outline-none sm:px-6 md:pb-12 md:pt-7 lg:px-9"
        >
          {children}
        </main>

        <nav
          aria-label="App"
          data-tab-bar=""
          className="pb-safe fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-surface md:hidden"
        >
          {tabs.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/app'}
              className={({ isActive }) =>
                `relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${focusRing} ${
                  isActive ? 'text-amber' : 'text-secondary'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <span className="absolute left-1/2 top-0 h-0.5 w-9 -translate-x-1/2 rounded-full bg-amber" />
                  ) : null}
                  <Icon size={20} aria-hidden="true" />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
