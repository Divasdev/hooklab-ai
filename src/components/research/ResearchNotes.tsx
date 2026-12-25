import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { useReadStates, type Research } from '../../hooks/useResearch';
import type {
  ResearchPlace,
  ResearchSource,
  SourceKind,
} from '../../types/research';
import { Notice } from '../Notice';
import { quietButton, secondaryButton } from '../styles';
import { SkeletonRows } from '../ui/Skeleton';
import { SourceForm } from './SourceForm';
import { SourceItem } from './SourceItem';

interface ResearchNotesProps {
  research: Research;
  /** Where a new one is kept. */
  place: ResearchPlace;
  /** Names of scripts, for sources that belong to just one of them. */
  scriptTitles?: Map<string, string>;
  /** For someone in a team who only reads. */
  readOnly?: boolean;
}

/** Notes, links and texts from sources, for whatever they are about. */
export function ResearchNotes({
  research,
  place,
  scriptTitles,
  readOnly = false,
}: ResearchNotesProps) {
  const { sources, loading, error, retry, add, change, remove } = research;
  const readState = useReadStates(sources);
  const [form, setForm] = useState<
    'new' | { id: string; startAs?: SourceKind } | null
  >(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const hadForm = useRef(false);

  // The form took the focus, so closing it gives the focus back.
  useEffect(() => {
    if (!form && hadForm.current) addRef.current?.focus();
    hadForm.current = form !== null;
  }, [form]);

  if (loading) return <SkeletonRows rows={2} label="Loading the notes" />;
  if (error) {
    return (
      <Notice
        action={
          <button type="button" onClick={retry} className={quietButton}>
            Try again
          </button>
        }
      >
        {error}
      </Notice>
    );
  }

  const close = (): void => setForm(null);
  const edit = (source: ResearchSource): void =>
    setForm({
      id: source.id,
      // Someone who changes a bare link wants to add what it says.
      ...(source.kind === 'link' ? { startAs: 'excerpt' as const } : {}),
    });

  return (
    <div>
      {sources.length === 0 && form === null ? (
        <p className="max-w-[60ch] text-sm leading-6 text-secondary">
          {readOnly
            ? 'No notes or sources yet.'
            : 'Nothing here yet. Add prices, dates and quotes with where they come from. Ask and the fact check use them, and tell you when nothing backs a fact.'}
        </p>
      ) : null}
      {sources.length > 0 ? (
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {sources.map((source) =>
            typeof form === 'object' && form?.id === source.id ? (
              <li key={source.id} className="py-4">
                <SourceForm
                  place={source.place}
                  source={source}
                  startAs={form.startAs}
                  onSave={change}
                  onClose={close}
                />
              </li>
            ) : (
              <SourceItem
                key={source.id}
                source={source}
                read={readState(source)}
                scriptTitle={
                  source.place.type === 'script' && place.type !== 'script'
                    ? scriptTitles?.get(source.place.id)
                    : undefined
                }
                onEdit={readOnly ? undefined : () => edit(source)}
                onRemove={readOnly ? undefined : () => remove(source)}
              />
            ),
          )}
        </ul>
      ) : null}
      {readOnly ? null : (
        <div className="mt-4">
          {form === 'new' ? (
            <SourceForm place={place} onSave={add} onClose={close} />
          ) : (
            <button
              ref={addRef}
              type="button"
              onClick={() => setForm('new')}
              className={secondaryButton}
            >
              <Plus size={16} aria-hidden="true" />
              Add a note or source
            </button>
          )}
        </div>
      )}
    </div>
  );
}
