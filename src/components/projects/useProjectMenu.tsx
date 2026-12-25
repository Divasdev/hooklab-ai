import {
  Archive,
  ArchiveRestore,
  BarChart3,
  Copy,
  Share2,
  Star,
  StarOff,
  Trash2,
} from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { projectPath } from '../../config/routes';
import { useTeamId } from '../../hooks/useAccountData';
import { useProjectActions } from '../../hooks/useProjects';
import { useCan, useTeams } from '../../hooks/useTeams';
import { cloudMessage } from '../../services/cloud';
import { can as roleCan } from '../../config/teamPermissions';
import type { Project } from '../../types/projects';
import { resultsPath } from '../../utils/resultsPath';
import { showToast } from '../../utils/toast';
import { ShareProjectDialog } from '../team/ShareProjectDialog';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { MenuItem } from '../ui/Menu';

const fail = (error: Error): void =>
  void showToast(cloudMessage(error), { tone: 'problem' });

/** What can be done with a whole project, the same everywhere it is shown. */
export const useProjectMenu = (
  project: Project,
  onDeleted?: () => void,
): { items: MenuItem[]; dialog: ReactNode; toggleFavorite: () => void } => {
  const navigate = useNavigate();
  const { update, duplicate, remove } = useProjectActions();
  const [deleting, setDeleting] = useState(false);
  const closeDelete = useCallback(() => setDeleting(false), []);
  const [sharing, setSharing] = useState(false);
  const closeShare = useCallback(() => setSharing(false), []);
  const teamId = useTeamId();
  const { data: teams } = useTeams();
  const can = useCan();
  /** From one's own work to a team, or from a team to somewhere else. */
  const share: MenuItem[] =
    teamId || teams?.some(({ role }) => roleCan(role, 'project.copyIn'))
      ? [
          {
            label: teamId ? 'Copy or move out…' : 'Share with a team…',
            Icon: Share2,
            onSelect: () => setSharing(true),
          },
        ]
      : [];
  const shareDialog = sharing ? (
    <ShareProjectDialog
      project={project}
      onClose={closeShare}
      onMoved={onDeleted}
    />
  ) : null;

  const setArchived = (archived: boolean): void =>
    update.mutate(
      {
        id: project.id,
        change: { archivedAt: archived ? new Date().toISOString() : null },
      },
      {
        onError: fail,
        onSuccess: () => {
          if (!archived) {
            showToast(`"${project.title}" is back in your projects.`);
            return;
          }
          showToast(`"${project.title}" is archived.`, {
            action: { label: 'Undo', run: () => setArchived(false) },
          });
        },
      },
    );
  const toggleFavorite = (): void =>
    update.mutate(
      { id: project.id, change: { isFavorite: !project.isFavorite } },
      { onError: fail },
    );

  if (!can('work.write')) {
    return { toggleFavorite, items: share, dialog: shareDialog };
  }
  return {
    toggleFavorite,
    items: [
      {
        label: project.isFavorite ? 'Remove from favourites' : 'Favourite',
        Icon: project.isFavorite ? StarOff : Star,
        onSelect: toggleFavorite,
      },
      {
        label: 'Duplicate',
        Icon: Copy,
        onSelect: () =>
          duplicate.mutate(project.id, {
            onError: fail,
            onSuccess: (id) =>
              showToast('Copied with its hooks.', {
                action: {
                  label: 'Open the copy',
                  run: () => void navigate(projectPath(id)),
                },
              }),
          }),
      },
      ...(project.status === 'published' && !project.teamId
        ? [
            {
              label: 'Add its results',
              Icon: BarChart3,
              to: resultsPath('videos', {
                from: { kind: 'project' as const, id: project.id },
              }),
            },
          ]
        : []),
      project.archivedAt
        ? {
            label: 'Restore',
            Icon: ArchiveRestore,
            onSelect: () => setArchived(false),
          }
        : {
            label: 'Archive',
            Icon: Archive,
            onSelect: () => setArchived(true),
          },
      ...share,
      ...(can('project.remove')
        ? [
            {
              label: 'Delete…',
              Icon: Trash2,
              tone: 'danger' as const,
              onSelect: () => setDeleting(true),
            },
          ]
        : []),
    ],
    dialog: deleting ? (
      <ConfirmDialog
        title={`Delete "${project.title}"?`}
        confirmLabel={remove.isPending ? 'Deleting…' : 'Delete project'}
        busy={remove.isPending}
        onClose={closeDelete}
        onConfirm={() =>
          remove.mutate(project.id, {
            onError: fail,
            onSuccess: () => {
              setDeleting(false);
              showToast('Project deleted.');
              onDeleted?.();
            },
          })
        }
      >
        {`This deletes the idea, the notes and every hook in the project${
          teamId
            ? ', with its tasks and comments, for everyone in the team'
            : ''
        }. It can't be undone. Its scripts, its planned videos and the hooks in your library stay.`}
      </ConfirmDialog>
    ) : (
      shareDialog
    ),
  };
};
