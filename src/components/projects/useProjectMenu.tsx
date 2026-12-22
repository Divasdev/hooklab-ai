import {
  Archive,
  ArchiveRestore,
  Copy,
  Star,
  StarOff,
  Trash2,
} from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { projectPath } from '../../config/routes';
import { useProjectActions } from '../../hooks/useProjects';
import { cloudMessage } from '../../services/cloud';
import type { Project } from '../../types/projects';
import { showToast } from '../../utils/toast';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { MenuItem } from '../ui/Menu';

const fail = (error: Error): void =>
  showToast(cloudMessage(error), { tone: 'problem' });

/** What can be done with a whole project, the same everywhere it is shown. */
export const useProjectMenu = (
  project: Project,
  onDeleted?: () => void,
): { items: MenuItem[]; dialog: ReactNode; toggleFavorite: () => void } => {
  const navigate = useNavigate();
  const { update, duplicate, remove } = useProjectActions();
  const [deleting, setDeleting] = useState(false);
  const closeDelete = useCallback(() => setDeleting(false), []);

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
      {
        label: 'Delete…',
        Icon: Trash2,
        tone: 'danger',
        onSelect: () => setDeleting(true),
      },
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
        This deletes the idea, the notes and every hook in the project. It can't
        be undone. Hooks in your library stay.
      </ConfirmDialog>
    ) : null,
  };
};
