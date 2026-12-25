import { useState, type FormEvent } from 'react';

import { useLocalStore } from '../../hooks/useLocalStore';
import { useProjectActions } from '../../hooks/useProjects';
import { cloudMessage } from '../../services/cloud';
import type { Deal, Deliverable } from '../../types/deals';
import { platforms } from '../../types/hooks';
import { projectLimits, type Project } from '../../types/projects';
import { defaultsStore } from '../../utils/creatorDna';
import { originOf, projectFor } from '../../utils/deals';
import { Notice } from '../Notice';
import { field, primaryButton, quietButton, textArea } from '../styles';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';

/**
 * Makes the project for a deliverable. The brief is shown first, because from
 * here on it is the project's idea, and that is what the AI gets to read.
 */
export function StartProject({
  deal,
  deliverable,
  onStarted,
  onClose,
}: {
  deal: Deal;
  deliverable: Deliverable;
  onStarted: (project: Project) => void;
  onClose: () => void;
}) {
  const defaults = useLocalStore(defaultsStore);
  const { createFrom } = useProjectActions();
  const [draft, setDraft] = useState(() =>
    projectFor(deal, deliverable, defaults?.platform ?? 'Instagram Reels'),
  );
  const isReady = draft.title.trim() !== '';

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!isReady || createFrom.isPending) return;
    createFrom.mutate(
      { fields: draft, originId: originOf(deliverable) },
      { onSuccess: onStarted },
    );
  };

  return (
    <Dialog title="Start a project for this" onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-5 pt-1">
        <Field label="Name">
          {(control) => (
            <input
              {...control}
              type="text"
              value={draft.title}
              maxLength={projectLimits.title}
              onChange={(event) =>
                setDraft({ ...draft, title: event.target.value })
              }
              className={field}
            />
          )}
        </Field>
        <SelectField
          label="Platform"
          value={draft.platform}
          options={platforms}
          onChange={(platform) => platform && setDraft({ ...draft, platform })}
        />
        <Field
          label="Video idea"
          hint="Taken from your brief. The AI reads this when you ask it for hooks or a script, so take out what should stay between you and the brand."
          count={{
            length: draft.originalIdea.length,
            max: projectLimits.idea,
          }}
        >
          {(control) => (
            <textarea
              {...control}
              rows={7}
              value={draft.originalIdea}
              maxLength={projectLimits.idea}
              onChange={(event) =>
                setDraft({ ...draft, originalIdea: event.target.value })
              }
              className={textArea}
            />
          )}
        </Field>
        {createFrom.error ? (
          <Notice>{cloudMessage(createFrom.error)}</Notice>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={!isReady || createFrom.isPending}
            className={primaryButton}
          >
            {createFrom.isPending ? 'Creating…' : 'Create project'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
