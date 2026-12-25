import { useState, type FormEvent } from 'react';

import { contentTypeLabels } from '../../data/projects';
import { useDna } from '../../hooks/useAccountData';
import { useLocalStore } from '../../hooks/useLocalStore';
import { useProjectActions } from '../../hooks/useProjects';
import { useTeam } from '../../hooks/useTeams';
import { cloudMessage } from '../../services/cloud';
import { platforms } from '../../types/hooks';
import {
  contentTypes,
  projectLimits,
  type Project,
  type ProjectFields,
} from '../../types/projects';
import { defaultsStore } from '../../utils/creatorDna';
import { checkProject, type FormErrors } from '../../utils/projectForm';
import { titleFrom } from '../../utils/projects';
import { Notice } from '../Notice';
import { field, primaryButton, quietButton, textArea } from '../styles';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';

interface ProjectDialogProps {
  /** Given, the form changes this project instead of making one. */
  project?: Project;
  initial?: Partial<ProjectFields>;
  onSaved: (project: Project) => void;
  onClose: () => void;
}

export default function ProjectDialog({
  project,
  initial = {},
  onSaved,
  onClose,
}: ProjectDialogProps) {
  const defaults = useLocalStore(defaultsStore);
  const dna = useDna().data;
  const team = useTeam();
  const { create, update } = useProjectActions();
  const [fields, setFields] = useState<ProjectFields>(() => ({
    title: project?.title ?? titleFrom(initial.originalIdea ?? ''),
    description: project?.description ?? '',
    platform: project?.platform ?? defaults?.platform ?? 'Instagram Reels',
    contentType: project?.contentType ?? dna?.content_format ?? 'talking_head',
    originalIdea: project?.originalIdea ?? '',
    notes: project?.notes ?? '',
    ...initial,
  }));
  const [opened] = useState(fields);
  const [errors, setErrors] = useState<FormErrors<ProjectFields>>({});
  const saving = create.isPending || update.isPending;
  const failure = create.error ?? update.error;

  const set = (change: Partial<ProjectFields>): void => {
    setFields((current) => ({ ...current, ...change }));
    setErrors({});
  };

  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (saving) return;
    const checked = checkProject(fields);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    if (project) {
      // Only what was changed here, so what others changed meanwhile stays.
      const change = Object.fromEntries(
        Object.entries(checked.fields).filter(
          ([name, value]) => value !== opened[name as keyof ProjectFields],
        ),
      );
      update.mutate(
        { id: project.id, change, seen: opened },
        { onSuccess: onSaved },
      );
    } else {
      create.mutate(checked.fields, { onSuccess: onSaved });
    }
  };

  return (
    <Dialog
      title={project ? 'Project details' : 'New project'}
      onClose={onClose}
    >
      <form noValidate onSubmit={save} className="space-y-5 pt-1">
        <Field
          label="Name"
          error={errors.title}
          count={{ length: fields.title.length, max: projectLimits.title }}
        >
          {(control) => (
            <input
              {...control}
              type="text"
              value={fields.title}
              maxLength={projectLimits.title}
              placeholder="Jaipur in one day under ₹1500"
              onChange={(event) => set({ title: event.target.value })}
              className={field}
            />
          )}
        </Field>
        <Field
          label="Video idea"
          optional
          hint="Hooks are written from this. A few honest sentences are enough."
          error={errors.originalIdea}
          count={{
            length: fields.originalIdea.length,
            max: projectLimits.idea,
          }}
        >
          {(control) => (
            <textarea
              {...control}
              rows={4}
              value={fields.originalIdea}
              maxLength={projectLimits.idea}
              onChange={(event) => set({ originalIdea: event.target.value })}
              className={textArea}
            />
          )}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Platform"
            value={fields.platform}
            options={platforms}
            onChange={(platform) => platform && set({ platform })}
          />
          <SelectField
            label="Kind of video"
            value={fields.contentType}
            options={contentTypes}
            formatValue={(value) => contentTypeLabels[value]}
            onChange={(contentType) => contentType && set({ contentType })}
          />
        </div>
        <Field
          label="Description"
          optional
          error={errors.description}
          count={{
            length: fields.description.length,
            max: projectLimits.description,
          }}
        >
          {(control) => (
            <input
              {...control}
              type="text"
              value={fields.description}
              maxLength={projectLimits.description}
              placeholder="Who it is for, or which series it belongs to"
              onChange={(event) => set({ description: event.target.value })}
              className={field}
            />
          )}
        </Field>
        {project ? null : (
          <Field
            label="Notes"
            optional
            error={errors.notes}
            count={{ length: fields.notes.length, max: projectLimits.notes }}
          >
            {(control) => (
              <textarea
                {...control}
                rows={2}
                value={fields.notes}
                maxLength={projectLimits.notes}
                placeholder="Locations, props, who to ask"
                onChange={(event) => set({ notes: event.target.value })}
                className={textArea}
              />
            )}
          </Field>
        )}
        {team && !project ? (
          <p className="text-sm leading-6 text-secondary">
            It belongs to “{team.name}”: everyone in the team can see it.
          </p>
        ) : null}
        {failure ? <Notice>{cloudMessage(failure)}</Notice> : null}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving ? 'Saving…' : project ? 'Save changes' : 'Create project'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
