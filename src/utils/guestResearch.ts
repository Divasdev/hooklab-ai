import { CloudError } from '../services/cloud';
import type { ResearchStorage } from '../services/researchService';
import { researchLimits, type ResearchSource } from '../types/research';
import { createLocalStore } from './localStore';
import { mergeSource, newestFirst, parseSource, samePlace } from './research';

/** A guest's research, in this browser only. */
export const guestResearchStore = createLocalStore(
  'hooklab_research',
  (value): ResearchSource[] => {
    const seen = new Set<string>();
    return (Array.isArray(value) ? value : [])
      .flatMap((item) => parseSource(item) ?? [])
      .filter(({ id }) => !seen.has(id) && seen.add(id))
      .slice(0, researchLimits.guest);
  },
);

const keep = (
  change: (sources: ResearchSource[]) => ResearchSource[],
): void => {
  const before = guestResearchStore.get();
  if (guestResearchStore.set(change)) return;
  guestResearchStore.set(before);
  throw new CloudError(
    'full',
    "This browser's storage is full, so that isn't saved. Delete something you no longer need first.",
  );
};

const later = <T>(work: () => T): Promise<T> =>
  new Promise((resolve) => resolve(work()));

export const guestResearch: ResearchStorage = {
  list: (place) =>
    later(() =>
      newestFirst(
        guestResearchStore
          .get()
          .filter((source) => samePlace(source.place, place)),
      ),
    ),

  topics: () =>
    later(() => [
      ...new Set(
        newestFirst(guestResearchStore.get()).flatMap(({ place }) =>
          place.type === 'topic' ? [place.id] : [],
        ),
      ),
    ]),

  add: (sources) =>
    later(() => {
      const known = new Set(guestResearchStore.get().map(({ id }) => id));
      const fresh = sources.filter(({ id }) => !known.has(id));
      if (known.size + fresh.length > researchLimits.guest) {
        throw new CloudError(
          'full',
          `This browser keeps ${researchLimits.guest} notes and sources. Delete some old ones first.`,
        );
      }
      if (fresh.length > 0) keep((current) => [...fresh, ...current]);
      return fresh.length;
    }),

  change: (source, seen) =>
    later(() => {
      // Another tab may have changed it.
      const found = guestResearchStore.get().find(({ id }) => id === source.id);
      if (!found) throw new CloudError('missing');
      const merged = mergeSource(seen, source, found);
      keep((sources) =>
        sources.map((item) => (item.id === source.id ? merged : item)),
      );
      return merged;
    }),

  remove: (id) =>
    later(() => keep((sources) => sources.filter((item) => item.id !== id))),
};

/** The notes on a script go together with it. */
export const removeGuestScriptResearch = (scriptId: string): void => {
  const isIts = ({ place }: ResearchSource): boolean =>
    place.type === 'script' && place.id === scriptId;
  if (guestResearchStore.get().some(isIts)) {
    guestResearchStore.set((sources) =>
      sources.filter((source) => !isIts(source)),
    );
  }
};
