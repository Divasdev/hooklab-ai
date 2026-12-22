import {
  Check,
  Copy,
  Flame,
  FolderPlus,
  Scale,
  Scissors,
  type LucideIcon,
} from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Notice } from '../components/Notice';
import { StatusBadge } from '../components/projects/StatusBadge';
import {
  iconButton,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textArea,
  textLink,
} from '../components/styles';
import { SkeletonRows } from '../components/ui/Skeleton';
import { UsageMeter } from '../components/UsageMeter';
import { projectPath } from '../config/routes';
import { useAccount } from '../hooks/useAccount';
import { useDna, useProfile } from '../hooks/useAccountData';
import { useHistory } from '../hooks/useHistory';
import { useHookActions } from '../hooks/useHookActions';
import { useLocalStore } from '../hooks/useLocalStore';
import { useProjects } from '../hooks/useProjects';
import { useSavedHooks } from '../hooks/useSavedHooks';
import { cloudMessage } from '../services/cloud';
import { projectLimits, type ProjectFields } from '../types/projects';
import { defaultsStore, dnaCompletion } from '../utils/creatorDna';
import type { OpenCreate } from '../utils/handoff';
import { describeTime, projectHandoff } from '../utils/projects';
import type { SavedHook } from '../utils/savedHooks';

const greeting = (hour: number): string =>
  hour >= 4 && hour < 12
    ? 'Good morning'
    : hour >= 12 && hour < 17
      ? 'Good afternoon'
      : 'Good evening';

function StartBox({
  onCreate,
  onNewProject,
}: {
  onCreate: OpenCreate;
  onNewProject: (fields?: Partial<ProjectFields>) => void;
}) {
  const defaults = useLocalStore(defaultsStore);
  const [idea, setIdea] = useState('');
  const [error, setError] = useState('');
  const id = useId();

  const need = (run: (text: string) => void): void => {
    const text = idea.trim();
    if (text) run(text);
    else setError('Write a few words about the video first.');
  };

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        need((script) =>
          onCreate({
            kind: 'write',
            script,
            platform: defaults?.platform,
            language: defaults?.language,
            mode: 'generate',
          }),
        );
      }}
    >
      <label
        htmlFor={id}
        className="mb-2.5 block font-display text-xl font-semibold text-primary"
      >
        What are you creating today?
      </label>
      <textarea
        id={id}
        rows={3}
        value={idea}
        maxLength={projectLimits.idea}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        placeholder="A video idea, a rough script, or what happened today"
        onChange={(event) => {
          setIdea(event.target.value);
          setError('');
        }}
        className={`${textArea} text-base`}
      />
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 text-sm text-amber"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="submit" className={primaryButton}>
          <Scissors size={17} aria-hidden="true" />
          Generate hooks
        </button>
        <button
          type="button"
          onClick={() => need((originalIdea) => onNewProject({ originalIdea }))}
          className={secondaryButton}
        >
          <FolderPlus size={17} aria-hidden="true" />
          Create a project
        </button>
      </div>
    </form>
  );
}

const quickLinks: Array<{ to: string; label: string; Icon: LucideIcon }> = [
  {
    to: '/studio/hooks?mode=generate',
    label: 'Generate hooks',
    Icon: Scissors,
  },
  { to: '/studio/hooks?mode=roast', label: 'Roast a hook', Icon: Flame },
  { to: '/studio/hooks?mode=compare', label: 'Compare hooks', Icon: Scale },
];

function Block({
  title,
  link,
  children,
}: {
  title: string;
  link?: { to: string; label: string };
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <h2 id={id} className={sectionTitle}>
          {title}
        </h2>
        {link ? (
          <Link to={link.to} className={`${quietButton} -mr-2`}>
            {link.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function ContinueWorking({ onCreate }: { onCreate: OpenCreate }) {
  const { data, error, isPending, isFetching, refetch } = useProjects();
  const recent = data?.filter((project) => !project.archivedAt).slice(0, 5);

  return (
    <Block
      title="Continue working"
      link={
        recent && recent.length > 0
          ? { to: '/projects', label: 'All projects' }
          : undefined
      }
    >
      {isPending ? (
        <SkeletonRows label="Loading your projects" />
      ) : !recent ? (
        <Notice
          action={
            <button
              type="button"
              disabled={isFetching}
              onClick={() => void refetch()}
              className={quietButton}
            >
              {isFetching ? 'Trying…' : 'Try again'}
            </button>
          }
        >
          {cloudMessage(error)}
        </Notice>
      ) : recent.length === 0 ? (
        <p className="max-w-[60ch] text-sm leading-6 text-secondary">
          Nothing in progress yet. Write an idea above and choose “Create a
          project”. It keeps the idea, its hooks and your notes together.
        </p>
      ) : (
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {recent.map((project) => (
            <li
              key={project.id}
              className="flex flex-wrap items-center gap-x-5 gap-y-1 py-3"
            >
              <div className="min-w-0 flex-1 basis-56">
                <Link
                  to={projectPath(project.id)}
                  className="line-clamp-1 break-words rounded-sm text-base font-medium text-primary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  {project.title}
                </Link>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs leading-5 text-secondary">
                  <span>{project.platform}</span>
                  <span>{describeTime(project.updatedAt)}</span>
                </p>
              </div>
              <StatusBadge project={project} />
              <button
                type="button"
                aria-label={`Resume ${project.title}`}
                onClick={() => onCreate(projectHandoff(project))}
                className={secondaryButton}
              >
                Resume
              </button>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function SavedHookRow({ hook }: { hook: SavedHook }) {
  const actions = useHookActions(hook);
  return (
    <li className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 break-words text-base leading-6 text-primary">
          {hook.text}
        </p>
        <p className="mt-0.5 text-xs text-secondary">
          {hook.framework} · {hook.platform}
        </p>
      </div>
      <button
        type="button"
        aria-label={actions.copied ? 'Copied' : `Copy "${hook.text}"`}
        title="Copy"
        onClick={() => void actions.copy()}
        className={iconButton}
      >
        {actions.copied ? (
          <Check size={16} aria-hidden="true" />
        ) : (
          <Copy size={16} aria-hidden="true" />
        )}
      </button>
    </li>
  );
}

function SavedHooks() {
  const { savedHooks, loading, error } = useSavedHooks();
  return (
    <Block
      title="Saved hooks"
      link={
        savedHooks.length > 0
          ? { to: '/app/library', label: 'Open library' }
          : undefined
      }
    >
      {loading ? (
        <SkeletonRows label="Loading saved hooks" />
      ) : savedHooks.length === 0 ? (
        error ? (
          <Notice>{error}</Notice>
        ) : (
          <p className="max-w-[60ch] text-sm leading-6 text-secondary">
            Tap the bookmark on any hook and it shows up here, on every device.
          </p>
        )
      ) : (
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {savedHooks.slice(0, 4).map((hook) => (
            <SavedHookRow key={hook.id} hook={hook} />
          ))}
        </ul>
      )}
    </Block>
  );
}

/** Counts of what is really there; a dash while one isn't known. */
function Overview() {
  const { data: projects } = useProjects();
  const { savedHooks, loading } = useSavedHooks();
  const history = useHistory();
  const active = projects?.filter(
    (project) => !project.archivedAt && project.status !== 'published',
  ).length;

  const rows: Array<[string, number | undefined]> = [
    ['Total projects', projects?.length],
    ['Active projects', active],
    ['Saved hooks', loading ? undefined : savedHooks.length],
    ['Generation runs', history.loading ? undefined : history.total],
  ];
  return (
    <Block title="Workspace">
      <dl className="text-sm">
        {rows.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-4 py-1.5">
            <dt className="text-secondary">{name}</dt>
            <dd className="font-medium tabular-nums text-primary">
              {value ?? '–'}
            </dd>
          </div>
        ))}
      </dl>
    </Block>
  );
}

function DnaPrompt() {
  const { data: dna } = useDna();
  if (!dna) return null;
  const { percent, missing } = dnaCompletion(dna);
  if (missing.length === 0) return null;
  return (
    <section
      aria-label="Creator DNA"
      className="rounded-lg bg-surface-elevated p-4"
    >
      <p className="text-sm font-semibold text-primary">
        Your Creator DNA is {percent}% filled in
      </p>
      <div
        aria-hidden="true"
        className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full rounded-full bg-amber"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-2.5 text-sm leading-6 text-secondary">
        Hooks fit you better when HookLab knows more.{' '}
        <Link to={`/creator-profile#${missing[0].id}`} className={textLink}>
          Add “{missing[0].label.toLowerCase()}”
        </Link>
      </p>
    </section>
  );
}

export default function Dashboard({
  onCreate,
  onNewProject,
}: {
  onCreate: OpenCreate;
  onNewProject: (fields?: Partial<ProjectFields>) => void;
}) {
  const { data: profile } = useProfile();
  const { status } = useAccount();
  const now = new Date();
  const firstName = profile?.name.trim().split(/\s+/)[0];

  return (
    <div>
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="min-w-0 break-words font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-primary">
          {greeting(now.getHours())}
          {firstName ? `, ${firstName}` : ''}
        </h1>
        <p className="text-sm text-secondary">
          {now.toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </p>
      </header>

      <div className="mt-7 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-10">
          <div>
            <StartBox onCreate={onCreate} onNewProject={onNewProject} />
            <nav
              aria-label="Quick actions"
              className="mt-4 border-t border-white/10 pt-2"
            >
              <div className="-mx-2 flex flex-wrap gap-x-3">
                {quickLinks.map(({ to, label, Icon }) => (
                  <Link key={to} to={to} className={quietButton}>
                    <Icon size={16} aria-hidden="true" />
                    {label}
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={() => onNewProject()}
                  className={quietButton}
                >
                  <FolderPlus size={16} aria-hidden="true" />
                  New project
                </button>
              </div>
            </nav>
          </div>
          <ContinueWorking onCreate={onCreate} />
          <SavedHooks />
        </div>
        <aside aria-label="Your workspace" className="min-w-0 space-y-8">
          <DnaPrompt />
          <Overview />
          <Block title="Today">
            <div className="[&>p]:justify-start [&>p]:text-left [&>p]:text-sm">
              <UsageMeter status={status} />
            </div>
          </Block>
        </aside>
      </div>
    </div>
  );
}
