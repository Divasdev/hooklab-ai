import {
  CalendarDays,
  Dna,
  FileText,
  FolderKanban,
  Handshake,
  House,
  Library,
  Lightbulb,
  LogOut,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Scissors,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';

import { useAccount } from '../../hooks/useAccount';
import { useAvatarUrl, useProfile } from '../../hooks/useAccountData';
import { useAuth } from '../../hooks/useAuth';
import { useCan, useTeam } from '../../hooks/useTeams';
import { remaining } from '../../utils/account';
import { homePath } from '../../utils/returnPath';
import { plainIconButton } from '../styles';
import { CreatorChoice } from '../team/CreatorChoice';
import { WorkspaceSwitch } from '../team/WorkspaceSwitch';
import { Avatar } from '../ui/Avatar';
import { Menu } from '../ui/Menu';
import { Tooltip } from '../ui/Tooltip';
import { NewMenu } from './NewMenu';

interface NavItem {
  to: string;
  label: string;
  Icon: LucideIcon;
}
const groups: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Workspace',
    items: [
      { to: homePath, label: 'Home', Icon: House },
      { to: '/projects', label: 'Projects', Icon: FolderKanban },
      { to: '/deals', label: 'Brand deals', Icon: Handshake },
      { to: '/app/library', label: 'Library', Icon: Library },
    ],
  },
  {
    label: 'Create',
    items: [
      { to: '/studio/hooks', label: 'Hook Studio', Icon: Scissors },
      { to: '/studio/scripts', label: 'Script Studio', Icon: FileText },
      { to: '/app', label: 'Ideas', Icon: Lightbulb },
      { to: '/app/ask', label: 'Ask', Icon: MessageCircle },
      { to: '/app/plan', label: 'Plan', Icon: CalendarDays },
    ],
  },
  {
    label: 'Personalization',
    items: [{ to: '/creator-profile', label: 'Creator DNA', Icon: Dna }],
  },
  {
    label: 'Account',
    items: [{ to: '/settings', label: 'Settings', Icon: Settings }],
  },
];

const teamItem: NavItem = { to: '/team', label: 'Team', Icon: Users };
/** Someone who only reads has no use for the pages that make something. */
const readerPages = [
  homePath,
  '/projects',
  '/studio/scripts',
  '/app/plan',
  '/deals',
];

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber';

interface SidebarContentProps {
  /** Icons only, with names on hover and focus. */
  narrow: boolean;
  onNewProject: () => void;
  onNavigate?: () => void;
  onToggle?: () => void;
}

function Usage({
  narrow,
  onNavigate,
}: Pick<SidebarContentProps, 'narrow' | 'onNavigate'>) {
  const { status } = useAccount();
  const left = remaining(status, 'generate');
  const limit = status?.usage.generate?.limit;
  if (left === null || !limit) return null;

  const plan = status?.plan === 'pro' ? 'Pro' : 'Free';
  const text = `${plan} plan, ${left} of ${limit} cuts left today`;
  if (narrow) {
    return (
      <Tooltip text={text}>
        <Link
          to="/settings#plan"
          aria-label={text}
          className={`grid h-11 place-items-center rounded-md text-sm font-semibold tabular-nums transition-colors hover:bg-white/5 ${focusRing} ${left === 0 ? 'text-amber' : 'text-secondary'}`}
        >
          {left}
        </Link>
      </Tooltip>
    );
  }
  return (
    <Link
      to="/settings#plan"
      onClick={onNavigate}
      className={`block rounded-md px-3 py-2.5 transition-colors hover:bg-white/5 ${focusRing}`}
    >
      <span className="flex justify-between gap-2 text-xs text-secondary">
        <span>{plan} plan</span>
        <span className="tabular-nums">
          {left} of {limit} cuts left
        </span>
      </span>
      <span
        aria-hidden="true"
        className="mt-2 block h-1 overflow-hidden rounded-full bg-white/10"
      >
        <span
          className={`block h-full rounded-full ${left === 0 ? 'bg-amber' : 'bg-cyan'}`}
          style={{ width: `${Math.min(100, ((limit - left) / limit) * 100)}%` }}
        />
      </span>
    </Link>
  );
}

/** The menu itself, the same on the side of a computer and in a phone drawer. */
export function SidebarContent({
  narrow,
  onNewProject,
  onNavigate,
  onToggle,
}: SidebarContentProps) {
  const { user, signOut } = useAuth();
  const { data: profile } = useProfile();
  const avatarUrl = useAvatarUrl();
  const name = profile?.name || user?.email.split('@')[0] || 'Your account';

  const link = ({ to, label, Icon }: NavItem): ReactNode => (
    <NavLink
      to={to}
      end={to === '/app'}
      onClick={onNavigate}
      aria-label={narrow ? label : undefined}
      className={({ isActive }) =>
        `flex min-h-11 items-center rounded-md text-sm transition-colors md:min-h-10 ${focusRing} ${
          narrow ? 'justify-center' : 'gap-3 px-3'
        } ${
          isActive
            ? 'bg-surface-elevated font-semibold text-amber'
            : 'text-secondary hover:bg-white/5 hover:text-primary'
        }`
      }
    >
      <Icon size={18} aria-hidden="true" className="shrink-0" />
      {narrow ? null : label}
    </NavLink>
  );
  const ToggleIcon = narrow ? PanelLeftOpen : PanelLeftClose;
  const team = useTeam();
  const canWrite = useCan()('work.write');
  const shown = groups
    .map((group) => ({
      ...group,
      items: [
        ...group.items.filter(
          ({ to }) =>
            canWrite || readerPages.includes(to) || group.label === 'Account',
        ),
        ...(team && group.label === 'Workspace' ? [teamItem] : []),
      ],
    }))
    .filter(({ items }) => items.length > 0);

  return (
    <>
      {onToggle ? (
        <div
          className={`flex items-center ${narrow ? 'justify-center' : 'justify-between pl-3'}`}
        >
          {narrow ? null : (
            <Link
              to={homePath}
              className={`inline-flex min-h-11 items-center rounded-md font-mono text-xs font-medium uppercase tracking-[0.22em] text-amber ${focusRing}`}
            >
              HookLab.AI
            </Link>
          )}
          <button
            type="button"
            aria-label={narrow ? 'Open the menu' : 'Make the menu narrow'}
            aria-expanded={!narrow}
            onClick={onToggle}
            className={plainIconButton}
          >
            <ToggleIcon size={18} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <WorkspaceSwitch narrow={narrow} onNavigate={onNavigate} />
      {team && canWrite && !narrow ? (
        <div className="mt-3 px-1 empty:hidden">
          <CreatorChoice />
        </div>
      ) : null}
      {canWrite ? (
        <div className="mt-2">
          <NewMenu
            compact={narrow}
            align="start"
            onNewProject={onNewProject}
            onNavigate={onNavigate}
          />
        </div>
      ) : null}

      <nav
        aria-label="Workspace"
        // Tooltips stick out of a narrow menu, so only a full one scrolls.
        className={`mt-3 min-h-0 flex-1 ${narrow ? 'space-y-2' : 'space-y-3 overflow-y-auto'}`}
      >
        {shown.map((group) => (
          <div key={group.label}>
            {narrow ? null : (
              <p
                id={`menu-${group.label}`}
                className="px-3 pb-1 pt-1 text-xs text-muted"
              >
                {group.label}
              </p>
            )}
            <ul
              aria-labelledby={narrow ? undefined : `menu-${group.label}`}
              aria-label={narrow ? group.label : undefined}
              className={
                narrow
                  ? 'border-t border-white/10 pt-2 first:border-0'
                  : 'space-y-0.5'
              }
            >
              {group.items.map((item) => (
                <li key={item.to}>
                  {narrow ? (
                    <Tooltip text={item.label}>{link(item)}</Tooltip>
                  ) : (
                    link(item)
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-2 space-y-1 border-t border-border pt-2">
        <Usage narrow={narrow} onNavigate={onNavigate} />
        <Menu
          label={`${name} ${user?.email ?? ''}, account menu`}
          side="top"
          align="start"
          buttonClassName={`flex w-full items-center rounded-md py-2 text-left transition-colors hover:bg-white/5 ${focusRing} ${narrow ? 'justify-center' : 'gap-3 px-2.5'}`}
          header={
            <>
              <p className="truncate text-sm font-medium text-primary">
                {name}
              </p>
              <p className="max-w-52 truncate text-xs text-secondary">
                {user?.email}
              </p>
            </>
          }
          items={[
            canWrite && {
              label: 'Creator DNA',
              Icon: Dna,
              to: '/creator-profile',
              onSelect: onNavigate,
            },
            {
              label: 'Settings',
              Icon: Settings,
              to: '/settings',
              onSelect: onNavigate,
            },
            {
              label: 'Sign out',
              Icon: LogOut,
              onSelect: () => void signOut(),
            },
          ]}
        >
          <Avatar name={name} src={avatarUrl} size={32} />
          {narrow ? null : (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-primary">
                {name}
              </span>{' '}
              <span className="block truncate text-xs text-secondary">
                {user?.email}
              </span>
            </span>
          )}
        </Menu>
      </div>
    </>
  );
}
