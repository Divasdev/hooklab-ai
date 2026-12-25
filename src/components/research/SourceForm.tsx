import { BookOpenText, LoaderCircle } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { useAccount } from '../../hooks/useAccount';
import { useCanRead } from '../../hooks/useResearch';
import { errorMessage } from '../../services/api';
import { readPage } from '../../services/researchService';
import {
  researchLimits,
  type ReadPage,
  type ResearchPlace,
  type ResearchSource,
  type SourceKind,
} from '../../types/research';
import { remaining } from '../../utils/account';
import { toDay } from '../../utils/dates';
import {
  changeSource,
  checkSource,
  cleanLink,
  kindLabels,
  newSource,
  sourceFromPage,
  type SourceErrors,
} from '../../utils/research';
import { ChoiceGroup } from '../ChoiceGroup';
import { Notice } from '../Notice';
import {
  field,
  primaryButton,
  quietButton,
  secondaryButton,
  textArea,
} from '../styles';
import { DayInput } from '../ui/DayInput';
import { Field } from '../ui/Field';

/** The one that can back a fact comes first. */
const kinds: SourceKind[] = ['excerpt', 'note', 'link'];

interface SourceFormProps {
  /** Where a new one goes. */
  place: ResearchPlace;
  /** Set when an existing one is changed. */
  source?: ResearchSource;
  /** Starts as this kind, such as text for a link that has none yet. */
  startAs?: SourceKind;
  /** False means it wasn't saved, and the form stays. */
  onSave: (
    source: ResearchSource,
    /** What was changed, as it was when the form opened. */
    seen: ResearchSource,
  ) => Promise<boolean>;
  onClose: () => void;
}

/** Adds or changes a note, a text from a source, or a link. */
export function SourceForm({
  place,
  source: current,
  startAs,
  onSave,
  onClose,
}: SourceFormProps) {
  const { status } = useAccount();
  // A newer one may arrive while someone types here. Storing it brings both together.
  const [source] = useState(current);
  const canRead = useCanRead();
  const [kind, setKind] = useState<SourceKind>(
    startAs ?? source?.kind ?? 'excerpt',
  );
  const [title, setTitle] = useState(source?.title ?? '');
  const [link, setLink] = useState(source?.url ?? '');
  const [text, setText] = useState(source?.text ?? '');
  const [sourceDay, setSourceDay] = useState(source?.sourceDay ?? '');
  const [errors, setErrors] = useState<SourceErrors>({});
  const [page, setPage] = useState<ReadPage | null>(null);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    alive.current = true;
    formRef.current?.querySelector<HTMLElement>('input, textarea')?.focus();
    return () => {
      alive.current = false;
    };
  }, []);

  const left = remaining(status, 'ask');
  const url = cleanLink(link);
  const isAsRead = page !== null && page.text === text && page.url === url;
  const wasRead =
    source?.read && source.kind === kind && source.url === url
      ? source.text === text.trim()
      : null;

  const read = async (): Promise<void> => {
    if (reading) return;
    if (!url) {
      setErrors({ url: 'Paste the address of the page first.' });
      return;
    }
    setReading(true);
    setProblem(null);
    setErrors({});
    try {
      const found = await readPage(url);
      if (!alive.current) return;
      setPage(found);
      setKind('excerpt');
      setLink(found.url);
      setText(found.text);
      setTitle((current) => current || found.title);
      setSourceDay((current) => current || (found.sourceDay ?? ''));
    } catch (error) {
      if (alive.current) setProblem(errorMessage(error));
    } finally {
      if (alive.current) setReading(false);
    }
  };

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (saving || reading) return;
    const checked = checkSource({
      kind,
      title,
      link,
      text,
      sourceDay: sourceDay || null,
      // The day it was read is the day it came here.
      readDay:
        kind !== 'excerpt'
          ? null
          : source && source.kind === 'excerpt' && source.text === text.trim()
            ? source.readDay
            : toDay(),
    });
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    const { fields } = checked;
    const isFromPage = isAsRead && page !== null && kind === 'excerpt';
    const fresh = isFromPage
      ? {
          ...sourceFromPage(place, page),
          title: fields.title || page.title,
          sourceDay: fields.sourceDay,
        }
      : source
        ? changeSource(source, fields)
        : newSource(place, fields);
    setSaving(true);
    // A page read for an existing link takes the place of that link.
    const next = source
      ? { ...fresh, id: source.id, place: source.place }
      : fresh;
    const isSaved = await onSave(next, source ?? next);
    if (!alive.current) return;
    setSaving(false);
    if (isSaved) onClose();
  };

  return (
    <form
      ref={formRef}
      noValidate
      aria-label={source ? 'Change this source' : 'New note or source'}
      onSubmit={(event) => void save(event)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
      className="max-w-[68ch] space-y-5 rounded-lg bg-surface-elevated p-4 sm:p-5"
    >
      <ChoiceGroup
        label="What is it?"
        values={kinds}
        selectedValue={kind}
        formatValue={(value) => kindLabels[value]}
        onChange={(value) => {
          setKind(value);
          setErrors({});
        }}
      />
      {kind === 'note' ? null : (
        <div>
          <Field
            label="Link"
            optional={kind === 'excerpt'}
            error={errors.url}
            hint={
              canRead === null
                ? undefined
                : canRead
                  ? 'HookLab can open a public page and keep its text. That counts as one question.'
                  : "HookLab can't open pages on this site. Open the page yourself and paste the part you need."
            }
          >
            {(control) => (
              <input
                {...control}
                type="url"
                inputMode="url"
                autoComplete="off"
                value={link}
                maxLength={researchLimits.url}
                placeholder="https://"
                disabled={reading}
                onChange={(event) => setLink(event.target.value)}
                className={field}
              />
            )}
          </Field>
          {canRead ? (
            <button
              type="button"
              disabled={reading || left === 0}
              onClick={() => void read()}
              className={`${secondaryButton} mt-3`}
            >
              {reading ? (
                <LoaderCircle
                  size={16}
                  aria-hidden="true"
                  className="animate-spin"
                />
              ) : (
                <BookOpenText size={16} aria-hidden="true" />
              )}
              {reading ? 'Opening the page…' : 'Read this page'}
            </button>
          ) : null}
          {canRead && left === 0 ? (
            <p className="mt-2 text-sm leading-6 text-secondary">
              You've used today's questions. You can still paste the text.
            </p>
          ) : null}
        </div>
      )}
      {problem ? <Notice>{problem}</Notice> : null}
      {isAsRead ? (
        <p role="status" className="text-sm leading-6 text-cyan">
          HookLab read this page.
          {page.isCut
            ? ' It was long, so only the first part is here.'
            : ''}{' '}
          Cut it down to the part you need if you like; it is then marked as
          pasted by you.
        </p>
      ) : wasRead === false ? (
        <p className="text-sm leading-6 text-amber">
          You changed the text HookLab read, so it will be marked as pasted by
          you.
        </p>
      ) : null}
      <Field
        label={kind === 'note' ? 'Title' : 'Where it is from'}
        optional
        error={errors.title}
        hint={
          kind === 'note'
            ? undefined
            : 'The page, book, video or person. Shown with every citation.'
        }
      >
        {(control) => (
          <input
            {...control}
            type="text"
            value={title}
            maxLength={researchLimits.title}
            onChange={(event) => setTitle(event.target.value)}
            className={field}
          />
        )}
      </Field>
      {kind === 'link' ? null : (
        <Field
          label={kind === 'note' ? 'What you know' : 'The words from it'}
          error={errors.text}
          hint={
            kind === 'note'
              ? 'Prices you paid, dates, names, what you tried.'
              : 'Copy them exactly. A quote is only accepted when it is in here word for word.'
          }
          count={{ length: text.length, max: researchLimits.text }}
        >
          {(control) => (
            <textarea
              {...control}
              rows={6}
              value={text}
              maxLength={researchLimits.text}
              disabled={reading}
              onChange={(event) => setText(event.target.value)}
              className={`${textArea} resize-y`}
            />
          )}
        </Field>
      )}
      {kind === 'note' ? null : (
        <div className="max-w-60">
          <Field label="Date on the source" optional>
            {(control) => (
              <DayInput
                {...control}
                value={sourceDay}
                onChange={setSourceDay}
                className={field}
              />
            )}
          </Field>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving || reading}
          className={primaryButton}
        >
          {saving ? 'Saving…' : source ? 'Save changes' : 'Add it'}
        </button>
        <button type="button" onClick={onClose} className={quietButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}
