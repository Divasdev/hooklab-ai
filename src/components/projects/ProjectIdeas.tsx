import type { OpenCreate } from '../../utils/handoff';
import type { OpenScript } from '../../utils/scripts';
import { IdeaCard } from '../IdeaCard';
import { useIdeaActions } from '../ideas/useIdeaActions';
import { ideaGrid, sectionTitle } from '../styles';

/** The ideas a project was started from, or that were added to it later. */
export function ProjectIdeas({
  projectId,
  onCreate,
  onScript,
}: {
  projectId: string;
  onCreate: OpenCreate;
  onScript: OpenScript;
}) {
  const actions = useIdeaActions(onCreate, onScript);
  const ideas = actions.saved.ideas.filter(
    (idea) => idea.projectId === projectId,
  );
  if (ideas.length === 0) return null;
  return (
    <section aria-labelledby="project-ideas" className="min-w-0">
      <h2 id="project-ideas" className={`${sectionTitle} mb-3`}>
        {ideas.length === 1 ? 'The idea' : 'Ideas'}
      </h2>
      <div className={ideaGrid}>
        {ideas.map((idea) => (
          <IdeaCard
            key={idea.id}
            idea={idea}
            saved
            menu={actions.menu(idea)}
            onSave={() => actions.toggleSaved(idea)}
            onWrite={() => actions.writeHooks(idea)}
            onScript={() => actions.writeScript(idea)}
          />
        ))}
      </div>
      {actions.dialogs}
    </section>
  );
}
