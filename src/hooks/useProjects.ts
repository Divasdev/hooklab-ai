import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { cloudKeys } from '../lib/queryClient';
import {
  addProjectHook,
  createProject,
  createProjectFrom,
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
  ProjectTexts,
  ProjectFields,
} from '../types/projects';
import { useTeamCreator, useTeamId, useWorkspaceId } from './useAccountData';

export const useProjects = () => {
  const userId = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.projects(userId),
    queryFn: () => listProjects(teamId),
    enabled: Boolean(userId),
  });
};

export const useFinalHooks = () => {
  const userId = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.finalHooks(userId),
    queryFn: () => listFinalHooks(teamId),
    enabled: Boolean(userId),
  });
};

export const useProject = (projectId: string | undefined) => {
  const userId = useWorkspaceId();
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
  const userId = useWorkspaceId();
  return useQuery({
    queryKey: cloudKeys.projectHooks(userId, projectId ?? ''),
    queryFn: () => listProjectHooks(projectId ?? ''),
    enabled: Boolean(userId && projectId),
  });
};

/** Every change refreshes the lists it can appear in, on every open page. */
export const useProjectActions = () => {
  const userId = useWorkspaceId();
  const teamId = useTeamId();
  // In a team, a new project is for the creator being worked for.
  const creatorProfileId = useTeamCreator()?.id;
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
      mutationFn: (fields: ProjectFields) =>
        createProject({ ...fields, creatorProfileId }, teamId),
      onSuccess: (project) => {
        show(project);
        void refresh();
      },
    }),
    createFrom: useMutation({
      mutationFn: ({
        fields,
        originId,
      }: {
        fields: ProjectFields;
        originId: string;
      }) =>
        createProjectFrom({ ...fields, creatorProfileId }, originId, teamId),
      onSuccess: (project) => {
        show(project);
        void refresh();
      },
    }),
    update: useMutation({
      mutationFn: ({
        id,
        change,
        seen,
      }: {
        id: string;
        change: ProjectChange;
        seen?: ProjectTexts;
      }) => updateProject(id, change, seen),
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
        // Its planned videos stay, without the link.
        void client.invalidateQueries({ queryKey: cloudKeys.calendar(userId) });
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
      }) => addProjectHook(projectId, hook, teamId),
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
