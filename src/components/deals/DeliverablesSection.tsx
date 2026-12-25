import {
  ExternalLink,
  FileText,
  FolderKanban,
  FolderPlus,
  Link2,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Unlink,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';

import { projectPath, scriptsPath } from '../../config/routes';
import { deliverableLabels } from '../../data/deals';
import { scriptStatusLabels } from '../../data/scripts';
import type { Deals } from '../../hooks/useDeals';
import { useProjects } from '../../hooks/useProjects';
import { useScripts } from '../../hooks/useScripts';
import {
  deliverableStatuses,
  type Deal,
  type Deliverable,
  type DeliverableStatus,
} from '../../types/deals';
import type { Project } from '../../types/projects';
import type { Script } from '../../types/scripts';
import { formatDay } from '../../utils/dates';
import {
  isLateDeliverable,
  scriptOf,
  withDeliverableStatus,
} from '../../utils/deals';
import { createId } from '../../utils/localStore';
import { showToast } from '../../utils/toast';
import { ProjectPicker } from '../projects/ProjectPicker';
import { StatusBadge } from '../projects/StatusBadge';
import {
  field,
  plainIconButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textLink,
} from '../styles';
import { Menu } from '../ui/Menu';
import { DeliverableDialog } from './DeliverableDialog';
import { DueDay } from './DueDay';
import { DueInCalendar } from './DueInCalendar';
import { ScriptPicker } from './ScriptPicker';
import { StartProject } from './StartProject';
import { TeamApproval } from './TeamApproval';

function ScriptState({ script }: { script: Script }) {
  const own = (
    <span
      className={`text-xs ${script.status === 'approved' ? 'font-medium text-cyan' : 'text-secondary'}`}
    >
      {scriptStatusLabels[script.status]}
    </span>
  );
  return script.teamId ? (
    <TeamApproval script={script}>{own}</TeamApproval>
  ) : (
    own
  );
}

type Open = 'edit' | 'start' | 'project' | 'script' | null;

function DeliverableRow({
  deal,
  deliverable,
  projects,
  scripts,
  today,
  canEdit,
  onChange,
  onRemove,
}: {
  deal: Deal;
  deliverable: Deliverable;
  /** Undefined until they are known. */
  projects: Project[] | undefined;
  scripts: Script[] | undefined;
  today: string;
  canEdit: boolean;
  onChange: (change: Partial<Deliverable>) => Promise<boolean>;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState<Open>(null);
  const close = useCallback(() => setOpen(null), []);
  const { title, details, platform, status, dueDay, deliveredDay, link } =
    deliverable;
  // A project deleted a moment ago can still be named here.
  const project = projects?.find(({ id }) => id === deliverable.projectId);
  const script = scriptOf(deliverable, scripts ?? []);
  const isLinking = Boolean(deliverable.projectId) && !projects;

  const linkProject = (picked: Project): void => {
    close();
    if (picked.id === deliverable.projectId) return;
    // A script of the project before would be the wrong one now.
    void onChange({ projectId: picked.id, scriptId: null });
  };

  return (
    <li className="py-4">
      <div className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-start gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_10rem_2.75rem]">
        <div className="min-w-0 pt-1.5">
          <h3 className="break-words text-base font-semibold leading-6 text-primary">
            {title}
          </h3>
          <p className="flex flex-wrap gap-x-4 text-xs leading-5 text-secondary">
            {platform ? <span>{platform}</span> : null}
            {status === 'delivered' && deliveredDay ? (
              <span>Delivered {formatDay(deliveredDay)}</span>
            ) : dueDay ? (
              <DueDay
                day={dueDay}
                today={today}
                isLate={isLateDeliverable(deliverable, today)}
              />
            ) : (
              <span>No due day</span>
            )}
          </p>
        </div>
        {canEdit ? (
          <>
            <div className="sm:col-start-3 sm:row-start-1">
              <Menu
                label={`Actions for ${title}`}
                buttonClassName={plainIconButton}
                items={[
                  {
                    label: 'Edit',
                    Icon: Pencil,
                    onSelect: () => setOpen('edit'),
                  },
                  {
                    label: project ? 'Link another project' : 'Link a project',
                    Icon: Link2,
                    onSelect: () => setOpen('project'),
                  },
                  {
                    label: script ? 'Choose another script' : 'Choose a script',
                    Icon: FileText,
                    onSelect: () => setOpen('script'),
                  },
                  Boolean(project || script) && {
                    label: 'Take the project and script off',
                    Icon: Unlink,
                    onSelect: () =>
                      void onChange({ projectId: null, scriptId: null }),
                  },
                  {
                    label: 'Remove',
                    Icon: Trash2,
                    tone: 'danger',
                    onSelect: onRemove,
                  },
                ]}
              >
                <MoreHorizontal size={18} aria-hidden="true" />
              </Menu>
            </div>
            <select
              aria-label={`Status of ${title}`}
              value={status}
              onChange={(event) =>
                void onChange(
                  withDeliverableStatus(
                    deliverable,
                    event.target.value as DeliverableStatus,
                    today,
                  ),
                )
              }
              className={`${field} col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1`}
            >
              {deliverableStatuses.map((value) => (
                <option key={value} value={value}>
                  {deliverableLabels[value]}
                </option>
              ))}
            </select>
          </>
        ) : (
          <p className="col-span-2 text-sm leading-6 text-primary sm:col-start-2 sm:row-start-1 sm:pt-1.5">
            {deliverableLabels[status]}
          </p>
        )}
      </div>
      {details ? (
        <p className="mt-1.5 max-w-[65ch] whitespace-pre-wrap break-words text-sm leading-6 text-secondary">
          {details}
        </p>
      ) : null}

      {project || script ? (
        <dl className="mt-2 space-y-1 text-sm leading-6">
          {project ? (
            <div className="flex flex-wrap items-center gap-x-3">
              <dt className="text-secondary">Project</dt>
              <dd className="flex min-w-0 flex-wrap items-center gap-x-3">
                <Link
                  to={projectPath(project.id)}
                  className={`${textLink} min-w-0 break-words`}
                >
                  {project.title}
                </Link>
                <StatusBadge project={project} />
              </dd>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-3">
            <dt className="text-secondary">Script</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-x-3">
              {script ? (
                <>
                  <Link
                    to={scriptsPath(true, script.id)}
                    className={`${textLink} min-w-0 break-words`}
                  >
                    {script.title}
                  </Link>
                  <ScriptState script={script} />
                </>
              ) : scripts ? (
                <span className="text-secondary">
                  Not written yet.
                  {canEdit ? ' Open the project to write it.' : null}
                </span>
              ) : (
                <span className="text-secondary">Loading…</span>
              )}
            </dd>
          </div>
        </dl>
      ) : null}

      <div className="-mx-2 mt-1 flex flex-wrap">
        {canEdit && !project && !isLinking ? (
          <button
            type="button"
            aria-label={`Start a project for ${title}`}
            onClick={() => setOpen('start')}
            className={quietButton}
          >
            <FolderPlus size={16} aria-hidden="true" />
            Start a project
          </button>
        ) : null}
        {canEdit &&
        !project &&
        !isLinking &&
        projects &&
        projects.length > 0 ? (
          <button
            type="button"
            aria-label={`Link one I have to ${title}`}
            onClick={() => setOpen('project')}
            className={quietButton}
          >
            <FolderKanban size={16} aria-hidden="true" />
            Link one I have
          </button>
        ) : null}
        <DueInCalendar
          deal={deal}
          deliverable={deliverable}
          canEdit={canEdit}
        />
        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className={quietButton}
          >
            <ExternalLink size={16} aria-hidden="true" />
            Open the post
          </a>
        ) : null}
      </div>

      {open === 'edit' ? (
        <DeliverableDialog
          deliverable={deliverable}
          isNew={false}
          onClose={close}
          onSave={(saved) => {
            close();
            void onChange({
              title: saved.title,
              details: saved.details,
              platform: saved.platform,
              dueDay: saved.dueDay,
              link: saved.link,
            });
          }}
        />
      ) : null}
      {open === 'start' ? (
        <StartProject
          deal={deal}
          deliverable={deliverable}
          onClose={close}
          onStarted={linkProject}
        />
      ) : null}
      {open === 'project' ? (
        <ProjectPicker
          title="Which project is it?"
          newProject={{
            platform: platform ?? 'Instagram Reels',
            originalIdea: title,
          }}
          onClose={close}
          onPick={linkProject}
        />
      ) : null}
      {open === 'script' ? (
        <ScriptPicker
          scripts={scripts ?? []}
          projectId={project?.id ?? null}
          onClose={close}
          onPick={(picked) => {
            close();
            void onChange({
              scriptId: picked.id,
              projectId: picked.projectId ?? project?.id ?? null,
            });
          }}
        />
      ) : null}
    </li>
  );
}

/** What the brand gets, and how far each piece is. */
export function DeliverablesSection({
  deal,
  data,
  today,
}: {
  deal: Deal;
  data: Deals;
  today: string;
}) {
  const { deliverables, workspace } = data;
  const { data: projects } = useProjects();
  const { data: scripts } = useScripts();
  const [adding, setAdding] = useState<Deliverable | null>(null);
  const close = useCallback(() => setAdding(null), []);
  const own = deliverables.items
    .filter(({ dealId }) => dealId === deal.id)
    .sort(
      (a, b) =>
        (a.dueDay ?? '9999').localeCompare(b.dueDay ?? '9999') ||
        a.createdAt.localeCompare(b.createdAt),
    );

  const remove = (deliverable: Deliverable): void =>
    void deliverables.remove(deliverable).then((done) => {
      if (!done) return;
      showToast(`"${deliverable.title}" was removed.`, {
        action: {
          label: 'Undo',
          run: () => void deliverables.add(deliverable),
        },
      });
    });

  return (
    <section aria-labelledby="deal-deliverables" className="min-w-0">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="deal-deliverables" className={sectionTitle}>
          Deliverables
        </h2>
        {workspace.canEdit ? (
          <button
            type="button"
            onClick={() =>
              setAdding({
                id: createId(),
                dealId: deal.id,
                title: '',
                details: '',
                platform: null,
                status: 'todo',
                dueDay: null,
                deliveredDay: null,
                link: '',
                projectId: null,
                scriptId: null,
                createdAt: new Date().toISOString(),
              })
            }
            className={own.length > 0 ? quietButton : secondaryButton}
          >
            <Plus size={16} aria-hidden="true" />
            Add a deliverable
          </button>
        ) : null}
      </div>
      {own.length === 0 ? (
        <p className="max-w-[65ch] py-1 text-sm leading-6 text-secondary">
          Everything the brand gets from you, one by one: a Reel, a Short, a set
          of stories. Each can have its own project and script.
        </p>
      ) : (
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {own.map((deliverable) => (
            <DeliverableRow
              key={deliverable.id}
              deal={deal}
              deliverable={deliverable}
              projects={projects}
              scripts={scripts}
              today={today}
              canEdit={workspace.canEdit}
              onChange={(change) => deliverables.change(deliverable.id, change)}
              onRemove={() => remove(deliverable)}
            />
          ))}
        </ul>
      )}
      {adding ? (
        <DeliverableDialog
          deliverable={adding}
          isNew
          onClose={close}
          onSave={(saved) => {
            close();
            void deliverables.add(saved);
          }}
        />
      ) : null}
    </section>
  );
}
