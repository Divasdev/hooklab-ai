import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { cloudKeys } from '../lib/queryClient';
import {
  addProjectHook,
  createProject,
  deleteProject,
  duplicateProject,
  listFinalHooks,
  listProjectHooks,
  listProjects,
  loadProject,
  removeProjectHook,
  selectProjectHook,
  updateProject,
} from '../services/projectService';
import type {
  NewProjectHook,
  Project,
  ProjectChange,
  ProjectFields,
} from '../types/projects';
import { useAccountId } from './useAccountData';

export const useProjects = () => {
  const userId = useAccountId();
  return useQuery({
    queryKey: cloudKeys.projects(userId),
    queryFn: listProjects,
    enabled: Boolean(userId),
  });
};

export const useFinalHooks = () => {
  const userId = useAccountId();
  return useQuery({
    queryKey: cloudKeys.finalHooks(userId),
    queryFn: listFinalHooks,
    enabled: Boolean(userId),
  });
};

export const useProject = (projectId: string | undefined) => {
  const userId = useAccountId();
  const client = useQueryClient();
  return useQuery({
    queryKey: cloudKeys.project(userId, projectId ?? ''),
    queryFn: () => loadProject(projectId ?? ''),
    enabled: Boolean(userId && projectId),
    // Coming from the list, the page can show what the list already knew.
    initialData: () =>
      client
        .getQueryData<Project[]>(cloudKeys.projects(userId))
        ?.find(({ id }) => id === projectId),
    initialDataUpdatedAt: () =>
      client.getQueryState(cloudKeys.projects(userId))?.dataUpdatedAt,
  });
};

export const useProjectHooks = (projectId: string | undefined) => {
  const userId = useAccountId();
  return useQuery({
    queryKey: cloudKeys.projectHooks(userId, projectId ?? ''),
    queryFn: () => listProjectHooks(projectId ?? ''),
    enabled: Boolean(userId && projectId),
  });
};

/** Every change refreshes the lists it can appear in, on every open page. */
export const useProjectActions = () => {
  const userId = useAccountId();
  const client = useQueryClient();
  // "projects" is the start of every project key, so this covers all of them.
  const refresh = () =>
    client.invalidateQueries({ queryKey: cloudKeys.projects(userId) });
  const show = (project: Project): void => {
    client.setQueryData(cloudKeys.project(userId, project.id), project);
    client.setQueryData<Project[]>(cloudKeys.projects(userId), (projects) =>
      projects
        ? [project, ...projects.filter(({ id }) => id !== project.id)]
        : projects,
    );
  };

  return {
    create: useMutation({
      mutationFn: (fields: ProjectFields) => createProject(fields),
      onSuccess: (project) => {
        show(project);
        void refresh();
      },
    }),
    update: useMutation({
      mutationFn: ({ id, change }: { id: string; change: ProjectChange }) =>
        updateProject(id, change),
      onSuccess: (project) => {
        show(project);
        void refresh();
      },
    }),
    remove: useMutation({
      mutationFn: (id: string) => deleteProject(id),
      onSuccess: (_, id) => {
        client.setQueryData<Project[]>(cloudKeys.projects(userId), (projects) =>
          projects?.filter((project) => project.id !== id),
        );
        client.removeQueries({ queryKey: cloudKeys.project(userId, id) });
        void refresh();
      },
    }),
    duplicate: useMutation({
      mutationFn: (id: string) => duplicateProject(id),
      onSuccess: refresh,
    }),
    addHook: useMutation({
      mutationFn: ({
        projectId,
        hook,
      }: {
        projectId: string;
        hook: NewProjectHook;
      }) => addProjectHook(projectId, hook),
      onSuccess: refresh,
    }),
    removeHook: useMutation({
      mutationFn: (id: string) => removeProjectHook(id),
      onSuccess: refresh,
    }),
    selectHook: useMutation({
      mutationFn: ({
        projectId,
        hookId,
      }: {
        projectId: string;
        hookId: string | null;
      }) => selectProjectHook(projectId, hookId),
      onSuccess: refresh,
    }),
  };
};
