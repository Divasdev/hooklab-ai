import { ArrowLeft } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';

import { projectPath, scriptsPath } from '../../config/routes';
import { scriptStatusLabels } from '../../data/scripts';
import { usePageMeta } from '../../hooks/usePageMeta';
import { useProject } from '../../hooks/useProjects';
import { useResearch } from '../../hooks/useResearch';
import type { ResearchPlace } from '../../types/research';
import type { Script } from '../../types/scripts';
import { describeTime } from '../../utils/projects';
import { scriptTiming } from '../../utils/scripts';
import { ResearchNotes } from '../research/ResearchNotes';
import { quietButton, sectionTitle, textLink } from '../styles';
import { Comments } from '../team/Comments';
import { ReviewPanel } from '../team/ReviewPanel';
import { SceneTexts } from '../team/SceneTexts';

/** A team's script for someone who reads and comments but doesn't write. */
export function ScriptReader({
  script,
  active,
}: {
  script: Script;
  active: boolean;
}) {
  const { data: project } = useProject(script.projectId ?? undefined);
  usePageMeta(active ? `${script.title} – HookLab.AI` : null, '/app');
  const { id, projectId } = script;
  const places = useMemo<ResearchPlace[]>(
    () => [
      ...(projectId ? [{ type: 'project' as const, id: projectId }] : []),
      { type: 'script', id },
    ],
    [id, projectId],
  );
  const research = useResearch(places);
  const { seconds } = scriptTiming(script.scenes, script.seconds);
  return (
    <div>
      <Link
        to={scriptsPath(true)}
        className={`${quietButton} -mx-2 -mt-2 mb-1`}
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Scripts
      </Link>
      <h1 className="break-words font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-primary">
        {script.title}
      </h1>
      <p className="mt-1.5 text-sm leading-6 text-secondary">
        {script.platform}, {script.language}. About {Math.round(seconds)} of{' '}
        {script.seconds} s. {scriptStatusLabels[script.status]}. Changed{' '}
        {describeTime(script.updatedAt)}.
        {project ? (
          <>
            {' '}
            Part of{' '}
            <Link to={projectPath(project.id)} className={textLink}>
              {project.title}
            </Link>
          </>
        ) : null}
      </p>
      <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-10">
          <SceneTexts scenes={script.scenes} />
          <section aria-labelledby="script-research">
            <h2 id="script-research" className={`${sectionTitle} mb-2`}>
              Research
            </h2>
            <ResearchNotes research={research} place={places[0]} readOnly />
          </section>
        </div>
        <aside aria-label="About this script" className="min-w-0 space-y-9">
          <ReviewPanel scriptId={script.id} isSaved />
          <Comments target={{ scriptId: script.id }} scenes={script.scenes} />
        </aside>
      </div>
    </div>
  );
}
