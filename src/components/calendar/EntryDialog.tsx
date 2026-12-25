import { ChevronDown, Trash2 } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { goalLabels } from '../../data/scripts';
import { effortLabels, entryStatusLabels } from '../../data/studio';
import { useAccountId } from '../../hooks/useAccountData';
import { useProjects } from '../../hooks/useProjects';
import {
  entryLimits,
  entryStatuses,
  type EntryChange,
  type PlanEntry,
} from '../../types/calendar';
import { platforms } from '../../types/hooks';
import { purposes } from '../../types/studio';
import { addDays, formatDay } from '../../utils/dates';
import { minutesFor, placeAt, placeOf } from '../../utils/planEntries';
import { isTime, zoneName } from '../../utils/timeZone';
import { Notice } from '../Notice';
import { NumberWarning } from '../NumberWarning';
import { Reveal } from '../Reveal';
import {
  field,
  primaryButton,
  quietButton,
  secondaryButton,
  textArea,
} from '../styles';
import { DayInput } from '../ui/DayInput';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import type { MenuItem } from '../ui/Menu';
import { SelectField } from '../ui/SelectField';

interface EntryDialogProps {
  /** What the form starts with. Its id decides which entry is saved. */
  entry: PlanEntry;
  /** Not in the calendar yet. */
  isNew: boolean;
  /** Another device deleted it while this was open. */
  isGone?: boolean;
  zone: string;
  today: string;
  /** Called with only what was changed. */
  onSave: (entry: PlanEntry, change: EntryChange) => void;
  onDelete?: () => void;
  onClose: () => void;
  /** Hooks, script, filming and posting for this video. */
  work?: (entry: PlanEntry) => MenuItem[];
}

interface Form {
  title: string;
  status: PlanEntry['status'];
  platform: NonNullable<PlanEntry['platform']> | '';
  purpose: NonNullable<PlanEntry['purpose']> | '';
  day: string;
  time: string;
  filmDay: string;
  filmMinutes: string;
  projectId: string;
  notes: string;
}

const formOf = (entry: PlanEntry, zone: string): Form => {
  const { day, time } = placeOf(entry, zone);
  return {
    title: entry.title,
    status: entry.status,
    platform: entry.platform ?? '',
    purpose: entry.purpose ?? '',
    day: day ?? '',
    time: time ?? '',
    filmDay: entry.filmDay ?? '',
    filmMinutes: entry.filmMinutes === null ? '' : String(entry.filmMinutes),
    projectId: entry.projectId ?? '',
    notes: entry.notes,
  };
};

/** Only the fields that differ, so another device's change to the rest stays. */
const changeOf = (before: Form, form: Form, zone: string): EntryChange => {
  const has = (...names: Array<keyof Form>): boolean =>
    names.some((name) => before[name] !== form[name]);
  const minutes = Number(form.filmMinutes);
  return {
    ...(has('title') ? { title: form.title.trim() } : {}),
    ...(has('status') ? { status: form.status } : {}),
    ...(has('platform') ? { platform: form.platform || null } : {}),
    ...(has('purpose') ? { purpose: form.purpose || null } : {}),
    ...(has('day', 'time')
      ? placeAt(form.day || null, form.time || null, zone)
      : {}),
    ...(has('filmDay') ? { filmDay: form.filmDay || null } : {}),
    ...(has('filmMinutes')
      ? { filmMinutes: form.filmMinutes ? Math.round(minutes) : null }
      : {}),
    ...(has('projectId') ? { projectId: form.projectId || null } : {}),
    ...(has('notes') ? { notes: form.notes } : {}),
  };
};

/** Plan a video, or change one that is planned. Only the title is needed. */
export function EntryDialog({
  entry,
  isNew,
  isGone = false,
  zone: calendarZone,
  today,
  onSave,
  onDelete,
  onClose,
  work,
}: EntryDialogProps) {
  const hasAccount = useAccountId() !== '';
  const { data: projects } = useProjects();
  // The hours below belong to one zone, also when the calendar's changes now.
  const [zone] = useState(calendarZone);
  const [before] = useState(() => formOf(entry, zone));
  const [form, setForm] = useState(before);
  const [problem, setProblem] = useState<
    Partial<Record<'title' | 'day' | 'time' | 'filmMinutes', string>>
  >({});
  const [open, setOpen] = useState(
    Boolean(entry.notes || entry.projectId || entry.purpose),
  );
  const moreId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const set = (change: Partial<Form>): void => {
    setForm((current) => ({ ...current, ...change }));
    setProblem({});
  };
  const { idea } = entry;
  // With what was typed, so a new title is also the title of the script.
  const steps =
    isGone || !work ? [] : work({ ...entry, ...changeOf(before, form, zone) });

  /** Saves what was changed. False when something has to be put right first. */
  const save = (): boolean => {
    const minutes = Number(form.filmMinutes);
    const found = {
      ...(form.title.trim()
        ? {}
        : { title: 'Give the video a name, so you can find it again.' }),
      ...(form.time && !form.day
        ? { day: 'A time needs a day. Pick one, or clear the time.' }
        : {}),
      // "06:--" reads as no time at all.
      ...(formRef.current?.querySelector<HTMLInputElement>('input[type="time"]')
        ?.validity.badInput
        ? { time: 'Finish the time, or clear it.' }
        : {}),
      ...(form.filmMinutes &&
      !(
        minutes >= entryLimits.minFilmMinutes &&
        minutes <= entryLimits.maxFilmMinutes
      )
        ? {
            filmMinutes: `Between ${entryLimits.minFilmMinutes} and ${entryLimits.maxFilmMinutes} minutes.`,
          }
        : {}),
    };
    if (Object.keys(found).length > 0) {
      setProblem(found);
      // The first field to put right may be out of sight.
      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
      return false;
    }
    const change = changeOf(before, form, zone);
    if (isNew || isGone || Object.keys(change).length > 0) {
      onSave(entry, change);
    }
    return true;
  };

  const quickDays: Array<[string, string]> = [
    ['Today', today],
    ['Tomorrow', addDays(today, 1)],
    ...(form.day
      ? ([
          ['A week later', addDays(form.day, 7)],
          ['No day yet', ''],
        ] as Array<[string, string]>)
      : []),
  ];
  const openProjects = (projects ?? []).filter(
    ({ archivedAt, id }) => !archivedAt || id === form.projectId,
  );

  return (
    <Dialog title={isNew ? 'Plan a video' : 'Planned video'} onClose={onClose}>
      <form
        ref={formRef}
        noValidate
        className="space-y-5 pt-1"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          // The dialog can be open over another form.
          event.stopPropagation();
          if (save()) onClose();
        }}
      >
        <Field label="Video" error={problem.title}>
          {(control) => (
            <input
              {...control}
              type="text"
              value={form.title}
              maxLength={entryLimits.title}
              placeholder="What one night in Kasol really cost"
              onChange={(event) => set({ title: event.target.value })}
              className={field}
            />
          )}
        </Field>

        <div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Goes online on" error={problem.day}>
              {(control) => (
                <DayInput
                  {...control}
                  value={form.day}
                  onChange={(day) => set({ day })}
                  className={field}
                />
              )}
            </Field>
            <Field
              label="Time"
              optional
              error={problem.time}
              hint={`In ${zoneName(zone)}`}
            >
              {(control) => (
                <input
                  {...control}
                  type="time"
                  value={form.time}
                  onChange={({ target: { value } }) => {
                    if (value === '' || isTime(value)) set({ time: value });
                  }}
                  className={field}
                />
              )}
            </Field>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3">
            {quickDays.map(([label, day]) => (
              <button
                key={label}
                type="button"
                aria-pressed={form.day === day}
                onClick={() => set(day ? { day } : { day, time: '' })}
                className={`${quietButton} -ml-2`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,4fr)_minmax(0,5fr)] gap-4 sm:grid-cols-2">
          <SelectField
            label="Status"
            value={form.status}
            options={entryStatuses}
            formatValue={(status) => entryStatusLabels[status]}
            onChange={(status) => status && set({ status })}
          />
          <SelectField
            label="Platform"
            value={form.platform}
            options={platforms}
            emptyLabel="Not decided"
            onChange={(platform) => set({ platform })}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Film it on" optional>
            {(control) => (
              <DayInput
                {...control}
                value={form.filmDay}
                onChange={(filmDay) => set({ filmDay })}
                className={field}
              />
            )}
          </Field>
          <Field label="Minutes" optional error={problem.filmMinutes}>
            {(control) => (
              <input
                {...control}
                type="number"
                inputMode="numeric"
                min={entryLimits.minFilmMinutes}
                max={entryLimits.maxFilmMinutes}
                step={5}
                value={form.filmMinutes}
                placeholder={String(minutesFor({ ...entry, status: 'todo' }))}
                onChange={(event) => set({ filmMinutes: event.target.value })}
                className={field}
              />
            )}
          </Field>
        </div>
        {form.filmDay && form.day && form.filmDay > form.day ? (
          <p className="text-sm leading-6 text-amber">
            It is filmed on {formatDay(form.filmDay)}, after it goes online.
          </p>
        ) : null}

        <div>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={moreId}
            onClick={() => setOpen((value) => !value)}
            className={`${quietButton} -mx-2`}
          >
            {hasAccount ? 'Project, goal and notes' : 'Goal and notes'}
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </button>
          <Reveal open={open} id={moreId}>
            <div className="space-y-5 px-0.5 pb-1 pt-3">
              {hasAccount ? (
                <SelectField
                  label="Project"
                  value={form.projectId}
                  options={openProjects.map(({ id }) => id)}
                  formatValue={(id) =>
                    openProjects.find((project) => project.id === id)?.title ??
                    ''
                  }
                  emptyLabel="None"
                  onChange={(projectId) => set({ projectId })}
                />
              ) : null}
              <SelectField
                label="What it is for"
                value={form.purpose}
                options={purposes}
                formatValue={(purpose) => goalLabels[purpose]}
                emptyLabel="Not decided"
                onChange={(purpose) => set({ purpose })}
              />
              <Field
                label="Notes"
                optional
                count={{ length: form.notes.length, max: entryLimits.notes }}
              >
                {(control) => (
                  <textarea
                    {...control}
                    rows={3}
                    value={form.notes}
                    maxLength={entryLimits.notes}
                    onChange={(event) => set({ notes: event.target.value })}
                    className={textArea}
                  />
                )}
              </Field>
            </div>
          </Reveal>
        </div>

        {idea && (idea.hook || idea.angle || idea.shots.length > 0) ? (
          <section
            aria-label="The idea"
            className="border-t border-white/10 pt-4 text-sm leading-6 text-secondary"
          >
            {idea.hook ? (
              <p className="text-base leading-7 text-primary">“{idea.hook}”</p>
            ) : null}
            <NumberWarning numbers={idea.check_numbers} />
            {idea.fill_in ? (
              <p className="mt-1.5 text-amber">
                <span className="font-semibold">You add:</span> {idea.fill_in}
              </p>
            ) : null}
            {idea.angle ? <p className="mt-1.5">{idea.angle}</p> : null}
            <p className="mt-1.5">
              {idea.format} · {effortLabels[idea.effort]}
            </p>
            {idea.shots.length > 0 ? (
              <ol className="mt-1.5 list-decimal space-y-1 pl-5 marker:text-muted">
                {idea.shots.map((shot, index) => (
                  <li key={`${index}-${shot}`}>{shot}</li>
                ))}
              </ol>
            ) : null}
          </section>
        ) : null}

        {steps.length > 0 ? (
          <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
            {steps.map(({ label, Icon, to, onSelect }) => {
              const content = (
                <>
                  {Icon ? <Icon size={16} aria-hidden="true" /> : null}
                  {label}
                </>
              );
              // What was typed is kept before leaving the page.
              return to === undefined ? (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    // It opens another page, which closes this one.
                    if (save()) onSelect();
                  }}
                  className={secondaryButton}
                >
                  {content}
                </button>
              ) : (
                <Link
                  key={label}
                  to={to}
                  onClick={(event) => {
                    if (!save()) event.preventDefault();
                  }}
                  className={secondaryButton}
                >
                  {content}
                </Link>
              );
            })}
          </div>
        ) : null}

        <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 flex flex-wrap items-center justify-end gap-x-3 border-t border-white/10 bg-surface px-5 py-3">
          {isGone ? (
            // Down here, because it can happen while the notes are typed.
            <div className="mb-3 w-full">
              <Notice>
                This video was deleted on another device. Saving puts it back in
                your plan.
              </Notice>
            </div>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onDelete();
              }}
              className={`${quietButton} -ml-2 mr-auto hover:!text-red`}
            >
              <Trash2 size={16} aria-hidden="true" />
              Delete
            </button>
          ) : null}
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            {isNew ? 'Add to the plan' : isGone ? 'Put it back' : 'Save'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
