import { Check, ExternalLink } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { useTeamId } from '../../hooks/useAccountData';
import {
  useCalendar,
  useCalendarZone,
  useToday,
} from '../../hooks/useCalendar';
import { useProjectActions, useProjects } from '../../hooks/useProjects';
import { cloudMessage } from '../../services/cloud';
import type { PlanEntry } from '../../types/calendar';
import {
  postLimits,
  type PostSource,
  type PostVersion,
} from '../../types/publishing';
import { formatDay } from '../../utils/dates';
import { toLink } from '../../utils/publishing';
import { resultsPath } from '../../utils/resultsPath';
import { showToast } from '../../utils/toast';
import { PutOnCalendar } from '../calendar/PutOnCalendar';
import {
  field,
  primaryButton,
  quietButton,
  secondaryButton,
  textLink,
} from '../styles';
import { DayInput } from '../ui/DayInput';
import { Field } from '../ui/Field';

/**
 * The creator posts it in the app itself and says so here. HookLab has no
 * access to their accounts there, and never posts anything.
 */
export function PostedPanel({
  version: { id: platform, posted },
  source,
  planFields,
  onChange,
}: {
  version: PostVersion;
  source: PostSource;
  /** What a new entry in the plan starts with. */
  planFields: Partial<PlanEntry> & { title: string };
  onChange: (posted: PostVersion['posted']) => void;
}) {
  const { zone } = useCalendarZone();
  const today = useToday(zone);
  const calendar = useCalendar();
  const [form, setForm] = useState<{ day: string; url: string } | null>(null);
  const [problem, setProblem] = useState<{ day?: string; url?: string }>({});
  // The entry for this video that is meant for this app, or for any.
  const planned =
    source.kind === 'script'
      ? calendar.entries.find(
          (entry) =>
            // Planned from the project, an entry knows no script.
            (entry.scriptId === source.id ||
              (entry.scriptId === null &&
                entry.projectId !== null &&
                entry.projectId === planFields.projectId)) &&
            entry.status !== 'posted' &&
            (entry.platform === platform || entry.platform === null),
        )
      : undefined;

  const { data: projects } = useProjects();
  const { update } = useProjectActions();
  const teamId = useTeamId();
  const openProject = projects?.find(
    ({ id, status }) => id === planFields.projectId && status !== 'published',
  );

  /** What else says how far this video is, in one go. */
  const markRest = async (): Promise<void> => {
    if (planned) {
      // It says so itself when it fails; then the project stays as it is, too.
      const done = await calendar.change(planned.id, { status: 'posted' });
      if (!done) return;
    }
    if (openProject) {
      try {
        await update.mutateAsync({
          id: openProject.id,
          change: { status: 'published' },
        });
      } catch (error) {
        showToast(cloudMessage(error), { tone: 'problem' });
        return;
      }
    }
    showToast(
      openProject
        ? `“${openProject.title}” is marked as published.`
        : 'Marked as posted in your plan.',
    );
  };

  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (!form) return;
    const url = toLink(form.url);
    const found = {
      ...(form.day > today ? { day: 'Choose today or an earlier day.' } : {}),
      ...(url === null
        ? { url: 'That is not a web address. Leave it empty if you like.' }
        : {}),
    };
    setProblem(found);
    if (url === null || found.day) return;
    onChange({ day: form.day, url });
    setForm(null);
  };

  if (form) {
    return (
      <form onSubmit={save} noValidate className="space-y-4">
        <Field label="Posted on" error={problem.day}>
          {(control) => (
            <DayInput
              {...control}
              required
              max={today}
              value={form.day}
              onChange={(day) => setForm({ ...form, day })}
              className={field}
            />
          )}
        </Field>
        <Field label="Link to the post" optional error={problem.url}>
          {(control) => (
            <input
              {...control}
              type="url"
              inputMode="url"
              autoComplete="off"
              value={form.url}
              maxLength={postLimits.url}
              placeholder="https://"
              onChange={(event) =>
                setForm({ ...form, url: event.target.value })
              }
              className={field}
            />
          )}
        </Field>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className={primaryButton}>
            Save
          </button>
          <button
            type="button"
            onClick={() => setForm(null)}
            className={secondaryButton}
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  if (!posted) {
    return (
      <div>
        <p className="text-sm leading-6 text-secondary">
          You post it in the app yourself. Mark it here to keep track.
        </p>
        <button
          type="button"
          onClick={() => {
            setProblem({});
            setForm({ day: today, url: '' });
          }}
          className={`${secondaryButton} mt-3`}
        >
          <Check size={16} aria-hidden="true" />
          Mark as posted
        </button>
        {source.kind === 'script' ? (
          <div className="mt-1">
            <PutOnCalendar
              fields={planFields}
              className={`${quietButton} -mx-2`}
            />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <p className="flex items-center gap-2 text-sm font-medium leading-6 text-cyan">
        <Check size={16} aria-hidden="true" className="shrink-0" />
        Posted on {formatDay(posted.day)}
      </p>
      {posted.url ? (
        <a
          href={posted.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${textLink} inline-flex min-h-11 items-center gap-1.5 text-sm`}
        >
          Open the post
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      ) : null}
      <div className="-mx-2 flex flex-wrap">
        <button
          type="button"
          onClick={() => {
            setProblem({});
            setForm(posted);
          }}
          className={quietButton}
        >
          Change
        </button>
        <button
          type="button"
          onClick={() => onChange(null)}
          className={quietButton}
        >
          Not posted yet
        </button>
      </div>
      {planned || openProject ? (
        <div className="mt-2">
          <p className="text-sm leading-6 text-secondary">
            {planned
              ? `“${planned.title}” is still open in your plan${openProject ? ', and so is its project' : ''}.`
              : `The project “${openProject?.title}” isn't marked as published yet.`}
          </p>
          <button
            type="button"
            disabled={update.isPending}
            onClick={() => void markRest()}
            className={`${secondaryButton} mt-2`}
          >
            {planned
              ? openProject
                ? 'Mark both as posted'
                : 'Mark it posted in the plan'
              : 'Mark the project as published'}
          </button>
        </div>
      ) : null}
      {/* Results are personal, so a team's script has none. */}
      {source.kind === 'script' && !teamId ? (
        <p className="mt-3 text-sm leading-6 text-secondary">
          In a few days,{' '}
          <Link
            to={resultsPath('videos', {
              from: { kind: 'script', id: source.id },
            })}
            className={textLink}
          >
            add its numbers
          </Link>
          . They show what works for you.
        </p>
      ) : null}
    </div>
  );
}
