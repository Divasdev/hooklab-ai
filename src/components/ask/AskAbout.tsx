import { ChevronDown } from 'lucide-react';
import { useId, useMemo, useState, type FormEvent } from 'react';

import type { OpenWork } from '../../hooks/useAskWork';
import { useProjects } from '../../hooks/useProjects';
import { useTopics } from '../../hooks/useResearch';
import { useScripts } from '../../hooks/useScripts';
import { researchLimits } from '../../types/research';
import { describeContext } from '../../utils/askContext';
import { subjectKey, type AskSubjectRef } from '../../utils/chat';
import { Notice } from '../Notice';
import { ResearchNotes } from '../research/ResearchNotes';
import { Reveal } from '../Reveal';
import { field, primaryButton, quietButton } from '../styles';
import { Field } from '../ui/Field';
import { Skeleton } from '../ui/Skeleton';

const newTopic = 'new';

function Toggle({
  open,
  controls,
  onToggle,
  children,
}: {
  open: boolean;
  controls: string;
  onToggle: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={quietButton}
    >
      {children}
      <ChevronDown
        size={16}
        aria-hidden="true"
        className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
      />
    </button>
  );
}

interface AskAboutProps {
  subject: AskSubjectRef | null;
  work: OpenWork;
  onChange: (subject: AskSubjectRef | null) => void;
}

/** Picks what Ask may see, and says what goes along with a question. */
export function AskAbout({ subject, work, onChange }: AskAboutProps) {
  const projects = useProjects().data;
  const scripts = useScripts().data;
  const topics = useTopics();
  const [naming, setNaming] = useState(false);
  const [topic, setTopic] = useState('');
  const [open, setOpen] = useState<'sent' | 'notes' | null>(null);
  const panelId = useId();

  const groups = useMemo(() => {
    const list = (
      type: AskSubjectRef['type'],
      items: Array<{ id: string; title: string }>,
    ): AskSubjectRef[] => {
      const refs = items.map(({ id, title }) => ({ type, id, title }));
      // What is open stays in the list, also while the rest is loading.
      return subject?.type === type &&
        !refs.some((ref) => subjectKey(ref) === subjectKey(subject))
        ? [subject, ...refs]
        : refs;
    };
    return [
      {
        label: 'Projects',
        items: list(
          'project',
          (projects ?? []).filter(({ archivedAt }) => !archivedAt),
        ),
      },
      { label: 'Scripts', items: list('script', scripts ?? []) },
      {
        label: 'Topics',
        items: list(
          'topic',
          topics.map((name) => ({ id: name, title: name })),
        ),
      },
    ].filter(({ items }) => items.length > 0);
  }, [projects, scripts, topics, subject]);

  const pick = (value: string): void => {
    setNaming(value === newTopic);
    if (value === newTopic) return;
    const found = groups
      .flatMap(({ items }) => items)
      .find((item) => subjectKey(item) === value);
    onChange(found ?? null);
  };

  const start = (event: FormEvent): void => {
    event.preventDefault();
    const name = topic.trim().replace(/\s+/g, ' ');
    if (!name) return;
    // The same topic in other letters is the same topic.
    const known = topics.find(
      (item) => item.toLowerCase() === name.toLowerCase(),
    );
    onChange({ type: 'topic', id: known ?? name, title: known ?? name });
    setNaming(false);
    setTopic('');
  };

  const toggle = (name: 'sent' | 'notes'): void =>
    setOpen((current) => (current === name ? null : name));
  const count = work.state === 'ready' ? work.research.sources.length : 0;

  return (
    <section aria-label="What Ask can see" className="mt-5">
      <div className="max-w-md">
        <Field label="Talk about">
          {(control) => (
            <select
              {...control}
              value={naming ? newTopic : subjectKey(subject)}
              onChange={(event) => pick(event.target.value)}
              className={field}
            >
              <option value="">Nothing in particular</option>
              {groups.map(({ label, items }) => (
                <optgroup key={label} label={label}>
                  {items.map((item) => (
                    <option key={item.id} value={subjectKey(item)}>
                      {item.title}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value={newTopic}>A new topic…</option>
            </select>
          )}
        </Field>
      </div>

      {naming ? (
        <form onSubmit={start} className="mt-4 max-w-md">
          <Field
            label="Name of the topic"
            hint="Collect notes and sources for it here, before there is a script."
          >
            {(control) => (
              <div className="flex gap-2">
                <input
                  {...control}
                  type="text"
                  autoFocus
                  value={topic}
                  maxLength={researchLimits.topic}
                  onChange={(event) => setTopic(event.target.value)}
                  className={field}
                />
                <button
                  type="submit"
                  disabled={!topic.trim()}
                  className={`${primaryButton} shrink-0`}
                >
                  Start
                </button>
              </div>
            )}
          </Field>
        </form>
      ) : work.state === 'none' ? (
        <p className="mt-2 max-w-[60ch] text-sm leading-6 text-secondary">
          Only this chat and what you make are sent with a question. Pick one of
          your things to let Ask read it.
        </p>
      ) : work.state === 'loading' ? (
        <div role="status" className="mt-4">
          <span className="sr-only">Loading what you picked</span>
          <Skeleton className="h-4 w-56" />
        </div>
      ) : work.state === 'missing' ? (
        <div className="mt-4 max-w-2xl">
          <Notice
            action={
              <button
                type="button"
                onClick={() => onChange(null)}
                className={quietButton}
              >
                Talk about nothing in particular
              </button>
            }
          >
            “{subject?.title}” isn't there any more. Pick something else.
          </Notice>
        </div>
      ) : work.state === 'failed' ? (
        <div className="mt-4 max-w-2xl">
          <Notice
            action={
              <button
                type="button"
                onClick={work.retry}
                className={quietButton}
              >
                Try again
              </button>
            }
          >
            {work.message} Nothing can be asked about “{subject?.title}” until
            all of it has loaded.
          </Notice>
        </div>
      ) : (
        <>
          {/* One under the other on a phone, each list below its own button. */}
          <div className="mt-1 flex flex-col items-start gap-x-3 sm:flex-row sm:flex-wrap">
            <div className="-ml-2">
              <Toggle
                open={open === 'sent'}
                controls={`${panelId}-sent`}
                onToggle={() => toggle('sent')}
              >
                What is sent with a question
              </Toggle>
            </div>
            <div className="w-full sm:order-last">
              <Reveal open={open === 'sent'} id={`${panelId}-sent`}>
                <ul className="max-w-[65ch] list-disc space-y-1 pb-2 pl-5 text-sm leading-6 text-secondary marker:text-muted">
                  {describeContext(work.context, work.research.sources).map(
                    (line) => (
                      <li key={line}>{line}</li>
                    ),
                  )}
                  <li>
                    What you told HookLab about your videos, as with every
                    question.
                  </li>
                  <li>
                    Not your other projects and scripts, and not your account.
                  </li>
                </ul>
              </Reveal>
            </div>
            <div className="-ml-2 sm:ml-0">
              <Toggle
                open={open === 'notes'}
                controls={`${panelId}-notes`}
                onToggle={() => toggle('notes')}
              >
                {`Notes and sources (${count})`}
              </Toggle>
            </div>
            <div className="w-full sm:order-last">
              <Reveal open={open === 'notes'} id={`${panelId}-notes`}>
                <div className="pb-3 pt-2">
                  <ResearchNotes
                    research={work.research}
                    place={work.places[0]}
                  />
                </div>
              </Reveal>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
