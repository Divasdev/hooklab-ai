import { MessageCircle } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { useResearch } from '../../hooks/useResearch';
import { useScripts } from '../../hooks/useScripts';
import type { Project } from '../../types/projects';
import type { ResearchPlace } from '../../types/research';
import { askSubjectStore } from '../../utils/chat';
import { quietButton, sectionTitle } from '../styles';
import { ResearchNotes } from './ResearchNotes';

/** What is known for a project: its own notes and those of its scripts. */
export function ProjectResearch({
  project,
  readOnly,
}: {
  project: Pick<Project, 'id' | 'title'>;
  readOnly?: boolean;
}) {
  const navigate = useNavigate();
  const { id, title } = project;
  const scripts = useScripts().data;
  const titles = useMemo(
    () =>
      new Map(
        (scripts ?? [])
          .filter(({ projectId }) => projectId === id)
          .map((script) => [script.id, script.title]),
      ),
    [scripts, id],
  );
  const places = useMemo<ResearchPlace[]>(
    () => [
      { type: 'project', id },
      ...[...titles.keys()].map((scriptId) => ({
        type: 'script' as const,
        id: scriptId,
      })),
    ],
    [id, titles],
  );
  const research = useResearch(places);

  return (
    <section aria-labelledby="project-research" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="project-research" className={sectionTitle}>
          Research
        </h2>
        {readOnly ? null : (
          <button
            type="button"
            onClick={() => {
              askSubjectStore.set({ type: 'project', id, title });
              void navigate('/app/ask');
            }}
            className={`${quietButton} -mr-2`}
          >
            <MessageCircle size={16} aria-hidden="true" />
            Ask about this project
          </button>
        )}
      </div>
      <ResearchNotes
        research={research}
        place={places[0]}
        scriptTitles={titles}
        readOnly={readOnly}
      />
    </section>
  );
}
