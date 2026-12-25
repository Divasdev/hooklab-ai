import { Check, ExternalLink } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import {
  useCalendar,
  useCalendarZone,
  useToday,
} from '../../hooks/useCalendar';
import type { PlanEntry } from '../../types/calendar';
import {
  postLimits,
  type PostSource,
  type PostVersion,
} from '../../types/publishing';
import { formatDay } from '../../utils/dates';
import { toLink } from '../../utils/publishing';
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
  // The entry for this script that is meant for this app, or for any.
  const planned =
    source.kind === 'script'
      ? calendar.entries.find(
          (entry) =>
            entry.scriptId === source.id &&
            entry.status !== 'posted' &&
            (entry.platform === platform || entry.platform === null),
        )
      : undefined;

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
      {planned ? (
        <div className="mt-2">
          <p className="text-sm leading-6 text-secondary">
            “{planned.title}” is still open in your plan.
          </p>
          <button
            type="button"
            onClick={() =>
              void calendar
                .change(planned.id, { status: 'posted' })
                .then((done) => {
                  if (done) showToast('Marked as posted in your plan.');
                })
            }
            className={`${secondaryButton} mt-2`}
          >
            Mark it posted in the plan
          </button>
        </div>
      ) : null}
    </div>
  );
}
