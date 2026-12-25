import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { cloudKeys } from '../lib/queryClient';
import { productionsOf } from '../services/productionService';
import type { ProductionContent } from '../types/production';
import type { Stored, Unsaved } from '../utils/documentSession';
import { guestProductions } from '../utils/guestProductions';
import { createLocalStore } from '../utils/localStore';
import { parsePlan, parseProgress } from '../utils/production';
import { isRecord } from '../utils/scripts';
import { useTeamId, useWorkspaceId } from './useAccountData';
import { useDocumentSession } from './useDocumentSession';

const parseContent = (value: unknown): ProductionContent => {
  const content = isRecord(value) ? value : {};
  return {
    plan: parsePlan(content.plan),
    progress: parseProgress(content.progress),
  };
};

/** Filming notes that haven't reached storage yet. */
export const unsavedProductionsStore = createLocalStore(
  'hooklab_unsaved_productions',
  (value): Unsaved<ProductionContent>[] =>
    (Array.isArray(value) ? value : []).flatMap((item) =>
      isRecord(item) && typeof item.id === 'string'
        ? [
            {
              id: item.id,
              content: parseContent(item.content),
              base: parseContent(item.base),
            },
          ]
        : [],
    ),
);

const useStorage = () => {
  const teamId = useTeamId();
  return useWorkspaceId() ? productionsOf(teamId) : guestProductions;
};

export const useProduction = (scriptId: string) => {
  const userId = useWorkspaceId();
  const storage = useStorage();
  return useQuery({
    queryKey: cloudKeys.production(userId, scriptId),
    queryFn: () => storage.load(scriptId),
    networkMode: 'always',
  });
};

export const useProductionSession = (
  scriptId: string,
  stored: Stored<ProductionContent>,
) => {
  const userId = useWorkspaceId();
  const storage = useStorage();
  const client = useQueryClient();
  const onSaved = useCallback(
    (saved: Stored<ProductionContent>): void => {
      client.setQueryData(cloudKeys.production(userId, scriptId), saved);
      // Filming counts as work on the project.
      if (userId) {
        void client.invalidateQueries({
          queryKey: cloudKeys.projects(userId),
          refetchType: 'none',
        });
      }
    },
    [client, userId, scriptId],
  );
  return useDocumentSession(scriptId, stored, {
    save: storage.save,
    unsaved: unsavedProductionsStore,
    onSaved,
  });
};
