import { useMemo } from 'react';

import { useCalendar, useCalendarZone } from '../../hooks/useCalendar';
import { useFinalHooks, useProjects } from '../../hooks/useProjects';
import { useSavedHooks } from '../../hooks/useSavedHooks';
import { useScripts } from '../../hooks/useScripts';
import type { PlanEntry } from '../../types/calendar';
import { resultLimits, type PostedVideo } from '../../types/results';
import type { Script } from '../../types/scripts';
import { placeOf } from '../../utils/planEntries';
import type { SourceKind } from '../../utils/resultsPath';

export interface VideoSource {
  /** "script:7f1c…", as in the address. */
  id: string;
  label: string;
  fields: Partial<PostedVideo> & Pick<PostedVideo, 'title'>;
}

/** The first words of a script as they are said. */
const openingOf = ({ scenes, brief }: Script): string =>
  (scenes[0]?.spoken || brief.hook).slice(0, resultLimits.hook);

/** The newest of each; whoever posts an older one can type its name. */
const most = 40;

/**
 * The creator's own work a posted video can be taken from, with everything that
 * is known about it. What is among the results already isn't offered again.
 */
export const useVideoSources = (
  videos: readonly PostedVideo[],
  today: string,
): {
  groups: Array<{ label: string; sources: VideoSource[] }>;
  fromEntry: (entry: PlanEntry) => VideoSource;
  /** One by its address, also when it is too old for the list. */
  find: (id: string) => VideoSource | undefined;
  loading: boolean;
} => {
  const { entries, loading: loadingEntries } = useCalendar();
  const { zone } = useCalendarZone();
  const { data: scripts, isPending: loadingScripts } = useScripts();
  const projects = useProjects();
  const finalHooks = useFinalHooks().data;
  const { savedHooks } = useSavedHooks();

  return useMemo(() => {
    const styleOf = (hook: string): string =>
      savedHooks.find(({ text }) => text.trim() === hook.trim())?.framework ??
      '';
    const source = (
      kind: SourceKind,
      id: string,
      fields: VideoSource['fields'],
    ): VideoSource => ({
      id: `${kind}:${id}`,
      label: fields.title,
      fields: {
        ...fields,
        framework: fields.framework ?? styleOf(fields.hook ?? ''),
      },
    });
    const fromScript = (script: Script): VideoSource =>
      source('script', script.id, {
        title: script.title,
        platform: script.platform,
        hook: openingOf(script),
        purpose: script.brief.goal,
        seconds: script.seconds,
        projectId: script.projectId,
        scriptId: script.id,
      });
    const fromEntry = (entry: PlanEntry): VideoSource => {
      const script = scripts?.find(({ id }) => id === entry.scriptId);
      const { day } = placeOf(entry, zone);
      return source('entry', entry.id, {
        ...(script ? fromScript(script).fields : {}),
        title: entry.title,
        ...(entry.platform ? { platform: entry.platform } : {}),
        ...(entry.purpose ? { purpose: entry.purpose } : {}),
        // It can't have been posted on a day that is still to come.
        ...(day && day <= today ? { day } : {}),
        hook: script ? openingOf(script) : (entry.idea?.hook ?? ''),
        projectId: entry.projectId ?? script?.projectId ?? null,
        scriptId: entry.scriptId,
        entryId: entry.id,
      });
    };

    const used = {
      entry: new Set(videos.map(({ entryId }) => entryId)),
      script: new Set(videos.map(({ scriptId }) => scriptId)),
      project: new Set(videos.map(({ projectId }) => projectId)),
      hook: new Set(videos.map(({ hook }) => hook)),
    };
    const all = {
      entry: [...entries]
        .sort(
          (a, b) =>
            Number(b.status === 'posted') - Number(a.status === 'posted') ||
            (b.day ?? '').localeCompare(a.day ?? ''),
        )
        .map(fromEntry),
      script: (scripts ?? []).map(fromScript),
      project: (projects.data ?? []).map((project) => {
        // The script it was filmed from says more, when it is clear which.
        const own = (scripts ?? []).filter(
          ({ projectId }) => projectId === project.id,
        );
        const script =
          own.find(({ status }) => status === 'approved') ??
          (own.length === 1 ? own[0] : undefined);
        return source('project', project.id, {
          platform: project.platform,
          hook: finalHooks?.[project.id] ?? '',
          ...(script ? fromScript(script).fields : {}),
          title: project.title,
          projectId: project.id,
        });
      }),
      hook: savedHooks.map((hook) =>
        source('hook', hook.id, {
          title: hook.text,
          hook: hook.text.slice(0, resultLimits.hook),
          framework: hook.framework,
          platform: hook.platform,
        }),
      ),
    };
    const isNew: Record<SourceKind, (source: VideoSource) => boolean> = {
      entry: ({ fields }) => !used.entry.has(fields.entryId ?? null),
      script: ({ fields }) => !used.script.has(fields.scriptId ?? null),
      project: ({ fields }) => !used.project.has(fields.projectId ?? null),
      hook: ({ fields }) => !used.hook.has(fields.hook ?? ''),
    };
    const labels: Array<[SourceKind, string]> = [
      ['entry', 'Planned videos'],
      ['script', 'Scripts'],
      ['project', 'Projects'],
      ['hook', 'Saved hooks'],
    ];
    return {
      fromEntry,
      groups: labels.flatMap(([kind, label]) => {
        const sources = all[kind].filter(isNew[kind]).slice(0, most);
        return sources.length > 0 ? [{ label, sources }] : [];
      }),
      find: (id: string) =>
        Object.values(all)
          .flat()
          .find((item) => item.id === id),
      loading: loadingEntries || loadingScripts || projects.isLoading,
    };
  }, [
    entries,
    zone,
    scripts,
    projects.data,
    projects.isLoading,
    finalHooks,
    savedHooks,
    videos,
    today,
    loadingEntries,
    loadingScripts,
  ]);
};
