import { FileUp } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { metricLabels } from '../../data/results';
import { useResultsPlace, type Results } from '../../hooks/useResults';
import { platforms, type Platform } from '../../types/hooks';
import { metrics } from '../../types/results';
import { fileLimits, readTable } from '../../utils/csv';
import { formatDay, isDay, toDay } from '../../utils/dates';
import { formatCount, formatMetric, plural } from '../../utils/results';
import {
  findDayOrder,
  guessColumns,
  guessPlatform,
  outcomeOf,
  planImport,
  targets,
  type DayOrder,
  type ImportRow,
  type ImportSettings,
  type Target,
} from '../../utils/resultsFile';
import { resultsPath } from '../../utils/resultsPath';
import { ChoiceGroup } from '../ChoiceGroup';
import { Notice } from '../Notice';
import {
  field,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textLink,
} from '../styles';
import { DayInput } from '../ui/DayInput';
import { Field } from '../ui/Field';

const targetLabels: Record<Target, string> = {
  title: 'Title',
  day: 'Day it was posted',
  url: 'Address or video code',
  platform: 'Platform',
  measured: 'Day the numbers are from',
  ...metricLabels,
  seconds: 'Length',
  hook: 'First line',
  framework: 'Hook style',
  purpose: 'Purpose',
  verdict: 'How it did',
};

const orderLabels: Record<DayOrder, string> = {
  dmy: 'The day (31/12)',
  mdy: 'The month (12/31)',
};

interface OpenFile {
  name: string;
  table: { rows: string[][]; lines: number[] };
  settings: ImportSettings;
}

const openTable = (
  file: File,
  table: OpenFile['table'],
  today: string,
): OpenFile => {
  const columns = guessColumns(table.rows);
  const daysIn = (target: Target): string[] => {
    const at = columns.indexOf(target);
    return at < 0 ? [] : table.rows.slice(1).map((cells) => cells[at]);
  };
  // Numbers are from the day the file was made, as far as it says so.
  const saved = toDay(new Date(file.lastModified));
  return {
    name: file.name,
    table,
    settings: {
      columns,
      order: findDayOrder([...daysIn('day'), ...daysIn('measured')]),
      year: null,
      platform: guessPlatform(table.rows),
      measured: isDay(saved) && saved <= today ? saved : today,
    },
  };
};

const pageSize = 25;

function PreviewRow({ row }: { row: ImportRow }) {
  const { video, line, title, problems, notes, known } = row;
  const [numbers] = video?.numbers ?? [];
  return (
    <li className="grid gap-x-4 py-2.5 text-sm leading-6 sm:grid-cols-[4.5rem_minmax(0,1fr)]">
      <p className="tabular-nums text-secondary">Row {line}</p>
      <div className="min-w-0">
        <p className="break-words text-primary">{title || 'No title'}</p>
        {video ? (
          <p className="break-words text-secondary">
            {video.platform}, {formatDay(video.day)}
            {numbers
              ? ` · ${metrics
                  .flatMap((metric) => {
                    const value = numbers[metric];
                    return value === null
                      ? []
                      : `${metricLabels[metric]} ${formatMetric(metric, value)}`;
                  })
                  .join(', ')}`
              : ''}
          </p>
        ) : null}
        {known ? (
          <p className="break-words text-secondary">
            Here already as “{known.title}”
          </p>
        ) : null}
        {problems.map((problem) => (
          <p key={problem} className="break-words text-amber">
            {problem}
          </p>
        ))}
        {notes.map((note) => (
          <p key={note} className="break-words text-secondary">
            {note}
          </p>
        ))}
      </div>
    </li>
  );
}

/** From a platform's own file to results, with a look at it before saving. */
export function ImportResults({
  results,
  today,
}: {
  results: Results;
  today: string;
}) {
  const { videos, applyWithUndo, retry } = results;
  const { inAccount } = useResultsPlace();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<OpenFile | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [onKnown, setOnKnown] = useState<'update' | 'skip'>('update');
  const [show, setShow] = useState<'all' | 'problems'>('all');
  const [count, setCount] = useState(pageSize);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{
    added: number;
    updated: number;
    leftOut: ImportRow[];
  } | null>(null);
  const [brokeOff, setBrokeOff] = useState(false);

  const plan = useMemo(
    () => file && planImport(file.table, file.settings, videos, today),
    [file, videos, today],
  );
  const outcome = useMemo(
    () => plan && outcomeOf(plan, onKnown),
    [plan, onKnown],
  );

  const choose = async (chosen: File | undefined): Promise<void> => {
    if (!chosen) return;
    setProblem(null);
    setDone(null);
    setBrokeOff(false);
    setFile(null);
    setShow('all');
    setCount(pageSize);
    const table = await readTable(chosen);
    if ('problem' in table) setProblem(table.problem);
    else setFile(openTable(chosen, table, today));
  };
  const set = (change: Partial<ImportSettings>): void =>
    setFile(
      (current) =>
        current && { ...current, settings: { ...current.settings, ...change } },
    );
  const setColumn = (at: number, target: Target | null): void => {
    if (!file) return;
    const { table, settings } = file;
    const columns = settings.columns.map((item, index) =>
      // One column for each thing: the newest choice takes it over.
      index === at ? target : item === target ? null : item,
    );
    set({
      columns,
      ...(target === 'day'
        ? { order: findDayOrder(table.rows.slice(1).map((cells) => cells[at])) }
        : {}),
    });
  };

  const save = async (): Promise<void> => {
    if (!plan || !outcome) return;
    const { added, updated, change } = outcome;
    setSaving(true);
    setBrokeOff(false);
    const saved = await applyWithUndo(
      change,
      `Imported: ${added} added, ${updated} updated.`,
    );
    setSaving(false);
    if (saved) {
      setDone({
        added,
        updated,
        leftOut: plan.rows.filter((row) => !row.video),
      });
      setFile(null);
    } else if (inAccount) {
      // A browser saves all or nothing; an account may have got a part. What
      // did arrive is known after this, and the button only does the rest.
      setBrokeOff(true);
      retry();
    }
  };

  const picker = (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={file || done ? secondaryButton : primaryButton}
      >
        <FileUp size={16} aria-hidden="true" />
        {file || done ? 'Choose another file' : 'Choose a CSV file'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
        className="sr-only"
        tabIndex={-1}
        aria-label="File with your results"
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          // Lets the same file be picked again.
          event.target.value = '';
        }}
      />
    </div>
  );

  const troubled =
    plan?.rows.filter(
      (row) => row.problems.length > 0 || row.notes.length > 0,
    ) ?? [];
  const listed = show === 'problems' ? troubled : (plan?.rows ?? []);
  const known = plan?.rows.filter((row) => row.known).length ?? 0;
  const nothing = !outcome || outcome.added + outcome.updated === 0;

  return (
    <div className="max-w-4xl">
      <h2 className={sectionTitle}>Import a file</h2>
      <p className="mt-1.5 max-w-[65ch] text-sm leading-6 text-secondary">
        Bring in the table a platform lets you download with your videos and
        their numbers. It is read in this browser and not uploaded. CSV, up to{' '}
        {fileLimits.bytes / 1_000_000} MB and {formatCount(fileLimits.rows)}{' '}
        rows. You see everything before it is saved.
      </p>
      <div className="mt-4">{picker}</div>
      <div aria-live="polite">
        {problem ? (
          <div className="mt-4">
            <Notice>{problem}</Notice>
          </div>
        ) : null}
        {done ? (
          <div className="mt-6">
            <p className="text-base font-semibold text-primary">
              {plural(done.added, 'video')} added, {formatCount(done.updated)}{' '}
              updated
              {done.leftOut.length > 0
                ? `, ${plural(done.leftOut.length, 'row')} left out`
                : ''}
              .
            </p>
            <p className="mt-1 flex flex-wrap gap-x-5 text-sm leading-6">
              <Link to={resultsPath('review')} className={textLink}>
                See your week
              </Link>
              <Link to={resultsPath('insights')} className={textLink}>
                See what works
              </Link>
            </p>
            {done.leftOut.length > 0 ? (
              <>
                <p className="mt-4 text-sm leading-6 text-secondary">
                  Correct these in the file and import it again. What is here
                  already won't be added twice.
                </p>
                <ul className="mt-1 divide-y divide-white/10 border-y border-white/10">
                  {done.leftOut.slice(0, 100).map((row) => (
                    <PreviewRow key={row.line} row={row} />
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {file && plan && outcome ? (
        <>
          <section className="mt-8" aria-labelledby="columns">
            <h3
              id="columns"
              className="break-words text-base font-semibold text-primary"
            >
              What the columns in {file.name} are
            </h3>
            <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
              This is a guess from the headings. Change what is wrong; columns
              you don't need are left out.
            </p>
            <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
              {file.table.rows[0].map((heading, at) => {
                const name = heading || `Column ${at + 1}`;
                const example = file.table.rows
                  .slice(1)
                  .map((cells) => cells[at])
                  .find(Boolean);
                return (
                  <li
                    key={at}
                    className="grid grid-cols-2 items-center gap-x-4 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_16rem]"
                  >
                    <span className="min-w-0 break-words text-sm leading-5 text-primary">
                      {name}
                      <span className="block truncate text-secondary sm:hidden">
                        {example ?? 'Empty'}
                      </span>
                    </span>
                    <span className="hidden truncate text-sm text-secondary sm:block">
                      {example ?? 'Empty'}
                    </span>
                    <select
                      aria-label={`What "${name}" is`}
                      value={file.settings.columns[at] ?? ''}
                      onChange={({ target: { value } }) =>
                        setColumn(at, (value || null) as Target | null)
                      }
                      className={field}
                    >
                      <option value="">Leave out</option>
                      {targets.map((target) => (
                        <option key={target} value={target}>
                          {targetLabels[target]}
                        </option>
                      ))}
                    </select>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="mt-8 space-y-5" aria-labelledby="about-file">
            <h3
              id="about-file"
              className="text-base font-semibold text-primary"
            >
              About the whole file
            </h3>
            {plan.asks.order || file.settings.order ? (
              <ChoiceGroup
                label="In dates such as 03/12, what comes first?"
                values={['dmy', 'mdy'] as const}
                selectedValue={file.settings.order ?? undefined}
                formatValue={(order) => orderLabels[order]}
                onChange={(order) => set({ order })}
              />
            ) : null}
            {plan.asks.year || file.settings.year !== null ? (
              <ChoiceGroup
                label="The dates have no year. Which one is the newest?"
                values={[0, 1, 2, 3].map(
                  (back) => Number(today.slice(0, 4)) - back,
                )}
                selectedValue={file.settings.year ?? undefined}
                formatValue={String}
                onChange={(year) => set({ year })}
              />
            ) : null}
            <ChoiceGroup<Platform>
              label="Posted on, for rows that don't say so"
              values={platforms}
              selectedValue={file.settings.platform ?? undefined}
              onChange={(platform) => set({ platform })}
            />
            {file.settings.columns.includes('measured') ? null : (
              <div className="max-w-72">
                <Field
                  label="The numbers are from"
                  hint="The day you downloaded the file. It decides how old each video was."
                >
                  {(control) => (
                    <DayInput
                      {...control}
                      required
                      max={today}
                      value={file.settings.measured}
                      onChange={(measured) => set({ measured })}
                      className={field}
                    />
                  )}
                </Field>
              </div>
            )}
          </section>

          <section className="mt-8" aria-labelledby="preview">
            <h3 id="preview" className="text-base font-semibold text-primary">
              Before you save
            </h3>
            <p
              role="status"
              className="mt-1 text-sm leading-6 tabular-nums text-secondary"
            >
              {plural(outcome.added, 'new video')},{' '}
              {formatCount(outcome.updated)} to update,{' '}
              {formatCount(outcome.same)} unchanged,{' '}
              {plural(outcome.leftOut, 'row')} left out.
            </p>
            {known > 0 ? (
              <div className="mt-3">
                <ChoiceGroup
                  label={`${plural(known, 'row')} in the file ${known === 1 ? 'is' : 'are'} here already`}
                  values={['update', 'skip'] as const}
                  selectedValue={onKnown}
                  formatValue={(value) =>
                    value === 'update'
                      ? 'Add the new numbers'
                      : 'Leave them as they are'
                  }
                  onChange={setOnKnown}
                />
              </div>
            ) : null}
            {brokeOff ? (
              <div className="mt-4">
                <Notice>
                  Saving broke off, so part of the file may be here already.
                  Press the button again: it finishes the rest, and nothing is
                  added twice.
                </Notice>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={nothing || saving}
                onClick={() => void save()}
                className={primaryButton}
              >
                {saving
                  ? 'Saving…'
                  : nothing
                    ? 'Nothing to save'
                    : outcome.added === 0
                      ? `Update ${plural(outcome.updated, 'video')}`
                      : outcome.updated === 0
                        ? `Add ${plural(outcome.added, 'video')}`
                        : `Add ${formatCount(outcome.added)} and update ${formatCount(outcome.updated)}`}
              </button>
              <button
                type="button"
                onClick={() => setFile(null)}
                className={quietButton}
              >
                Cancel
              </button>
            </div>
            {troubled.length > 0 ? (
              <div className="mt-5">
                <ChoiceGroup
                  label="Rows to show"
                  labelHidden
                  values={['all', 'problems'] as const}
                  selectedValue={show}
                  formatValue={(value) =>
                    value === 'all'
                      ? `All rows (${plan.rows.length})`
                      : `With remarks (${troubled.length})`
                  }
                  onChange={(value) => {
                    setShow(value);
                    setCount(pageSize);
                  }}
                />
              </div>
            ) : null}
            <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
              {listed.slice(0, count).map((row) => (
                <PreviewRow key={row.line} row={row} />
              ))}
            </ul>
            {listed.length > count ? (
              <button
                type="button"
                onClick={() => setCount((current) => current + pageSize)}
                className={`${secondaryButton} mt-4`}
              >
                Show {Math.min(pageSize, listed.length - count)} more of{' '}
                {listed.length}
              </button>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
