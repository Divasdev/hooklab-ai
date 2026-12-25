import { ArrowRight, FileText, Scissors } from 'lucide-react';
import { Link } from 'react-router-dom';

import type { Project } from '../../types/projects';
import type { OpenCreate } from '../../utils/handoff';
import type { ProjectStep } from '../../utils/projectStep';
import { projectHandoff } from '../../utils/projects';
import { scriptFromProject, type OpenScript } from '../../utils/scripts';

/** Leads to what the project needs next. */
export function NextStepButton({
  project,
  step,
  finalHook,
  onCreate,
  onScript,
  className,
  inList = false,
}: {
  project: Project;
  step: ProjectStep;
  finalHook: string;
  onCreate: OpenCreate;
  onScript: OpenScript;
  className: string;
  /** Among others, so its name says which project it is about. */
  inList?: boolean;
}) {
  const name = inList ? `${step.label}: ${project.title}` : undefined;
  if (step.kind === 'page') {
    return (
      <Link to={step.to} aria-label={name} className={className}>
        {inList ? null : <ArrowRight size={17} aria-hidden="true" />}
        {step.label}
      </Link>
    );
  }
  const Icon = step.kind === 'hooks' ? Scissors : FileText;
  return (
    <button
      type="button"
      aria-label={name}
      onClick={() =>
        step.kind === 'hooks'
          ? onCreate(projectHandoff(project))
          : onScript(scriptFromProject(project, finalHook))
      }
      className={className}
    >
      {inList ? null : <Icon size={17} aria-hidden="true" />}
      {step.label}
    </button>
  );
}
