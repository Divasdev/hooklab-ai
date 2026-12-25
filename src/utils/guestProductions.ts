import { CloudError } from '../services/cloud';
import type { ProductionStorage } from '../services/productionService';
import type { Production } from '../types/production';
import { NewerVersion } from './documentSession';
import { createLocalStore } from './localStore';
import { newProduction, parseProduction } from './production';

/** How a guest's scripts are filmed, in this browser only. */
export const guestProductionsStore = createLocalStore(
  'hooklab_productions',
  (value): Production[] =>
    Array.isArray(value)
      ? value.flatMap((item) => parseProduction(item) ?? []).slice(0, 100)
      : [],
);

const later = <T>(work: () => T): Promise<T> =>
  new Promise((resolve) => resolve(work()));

const find = (scriptId: string): Production | undefined =>
  guestProductionsStore.get().find((item) => item.scriptId === scriptId);

export const guestProductions: ProductionStorage = {
  load: (scriptId) =>
    later(() => {
      const found = find(scriptId);
      return found
        ? {
            revision: found.revision,
            content: { plan: found.plan, progress: found.progress },
          }
        : { revision: 0, content: newProduction() };
    }),

  save: (scriptId, revision, content) =>
    later(() => {
      const current = find(scriptId);
      // Notes only disappear together with their script.
      if (!current && revision > 0) throw new CloudError('missing');
      if (current && current.revision !== revision) {
        const { plan, progress } = current;
        throw new NewerVersion({
          revision: current.revision,
          content: { plan, progress },
        });
      }
      const next: Production = { scriptId, revision: revision + 1, ...content };
      const isKept = guestProductionsStore.set((items) => [
        next,
        ...items.filter((item) => item.scriptId !== scriptId),
      ]);
      if (!isKept) {
        throw new CloudError(
          'full',
          "This browser's storage is full, so the filming notes aren't saved. Download them, or delete an old script.",
        );
      }
      return { revision: next.revision, content };
    }),
};

export const removeGuestProduction = (scriptId: string): void => {
  if (find(scriptId)) {
    guestProductionsStore.set((items) =>
      items.filter((item) => item.scriptId !== scriptId),
    );
  }
};
