import { Plus, Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';

import { verdictLabels } from '../data/studio';
import { useAccount } from '../hooks/useAccount';
import { useLocalStore } from '../hooks/useLocalStore';
import { hookFrameworks, platforms, type Platform } from '../types/hooks';
import { countEvent } from '../utils/appEvents';
import { describeDay } from '../utils/dates';
import {
  addPosted,
  frameworkRecords,
  profileStore,
  removePosted,
  resultsForPattern,
  resultsStore,
  updatePosted,
  verdicts,
  type PostedHook,
} from '../utils/workspace';
import { ChoiceGroup } from './ChoiceGroup';
import {
  field,
  fieldLabel,
  iconButton,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
} from './styles';

const readable = (framework: string): string =>
  framework.charAt(0) + framework.slice(1).toLowerCase();

function AddPosted({ onDone }: { onDone: () => void }) {
  const profile = useLocalStore(profileStore);
  const [text, setText] = useState('');
  const [framework, setFramework] = useState('');
  const [platform, setPlatform] = useState<Platform>(
    profile?.platform ?? 'Instagram Reels',
  );
  const id = useId();

  const add = (event: FormEvent): void => {
    event.preventDefault();
    if (!text.trim()) return;
    addPosted({ text: text.trim(), framework, platform });
    countEvent('hook_posted');
    onDone();
  };

  return (
    <form onSubmit={add} className="mt-4 max-w-2xl space-y-4">
      <div>
        <label htmlFor={`${id}-text`} className={fieldLabel}>
          The first line you said
        </label>
        <textarea
          id={`${id}-text`}
          rows={2}
          maxLength={400}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className={`${field} resize-y py-2.5 leading-6`}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-platform`} className={fieldLabel}>
            Posted on
          </label>
          <select
            id={`${id}-platform`}
            value={platform}
            onChange={(event) => setPlatform(event.target.value as Platform)}
            className={field}
          >
            {platforms.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-style`} className={fieldLabel}>
            Style <span className="font-normal">(if you know it)</span>
          </label>
          <select
            id={`${id}-style`}
            value={framework}
            onChange={(event) => setFramework(event.target.value)}
            className={field}
          >
            <option value="">Not sure</option>
            {hookFrameworks.map((value) => (
              <option key={value} value={value}>
                {readable(value)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={!text.trim()} className={primaryButton}>
          Add it
        </button>
        <button type="button" onClick={onDone} className={quietButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function PostedRow({ hook }: { hook: PostedHook }) {
  const [views, setViews] = useState(hook.views?.toString() ?? '');
  const viewsId = useId();

  return (
    <li className="grid gap-x-8 gap-y-3 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
      <div className="min-w-0">
        <p className="break-words text-base font-medium leading-7 text-primary">
          {hook.text}
        </p>
        <p className="mt-0.5 text-xs text-secondary">
          {hook.framework ? `${readable(hook.framework)} · ` : ''}
          {hook.platform} · posted {describeDay(hook.day)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ChoiceGroup
          label={`How did "${hook.text}" do?`}
          labelHidden
          values={verdicts}
          selectedValue={hook.verdict}
          formatValue={(verdict) => verdictLabels[verdict]}
          onChange={(verdict) =>
            updatePosted(hook.id, {
              verdict: verdict === hook.verdict ? undefined : verdict,
            })
          }
        />
        <label htmlFor={viewsId} className="sr-only">
          Views for "{hook.text}"
        </label>
        <input
          id={viewsId}
          type="text"
          inputMode="numeric"
          placeholder="Views"
          value={views}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, '').slice(0, 10);
            setViews(digits);
            updatePosted(hook.id, {
              views: digits ? Number(digits) : undefined,
            });
          }}
          className={`${field} !w-28`}
        />
        <button
          type="button"
          onClick={() => removePosted(hook.id)}
          aria-label={`Remove "${hook.text}" from results`}
          className={iconButton}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

/** What was posted and how it did: the only real evidence of what works. */
export function ResultsPanel() {
  const { status } = useAccount();
  const posted = useLocalStore(resultsStore);
  const [adding, setAdding] = useState(false);

  const records = frameworkRecords(posted);
  const judged = posted.filter((item) => item.verdict && item.framework).length;
  const isPro = status?.plan === 'pro';

  return (
    <div>
      <p className="max-w-[65ch] text-sm leading-6 text-secondary">
        Mark hooks as posted, then say how they did.{' '}
        {isPro
          ? 'New hooks and ideas learn from the ones that worked.'
          : 'You see which styles work for you. With Pro, new hooks also learn from the ones that worked.'}
      </p>

      {adding ? (
        <AddPosted onDone={() => setAdding(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className={`${secondaryButton} mt-4`}
        >
          <Plus size={16} aria-hidden="true" />
          Add a hook you posted
        </button>
      )}

      {records.length > 0 ? (
        <section className="mt-8 max-w-lg" aria-labelledby="works-for-you">
          <h2 id="works-for-you" className={sectionTitle}>
            What works for you
          </h2>
          <dl className="mt-3 divide-y divide-white/10 border-y border-white/10">
            {records.map((record) => (
              <div
                key={record.framework}
                className="flex items-baseline justify-between gap-4 py-2.5 text-sm"
              >
                <dt className="text-primary">{readable(record.framework)}</dt>
                <dd className="tabular-nums text-secondary">
                  worked {record.worked} of {record.total}{' '}
                  {record.total === 1 ? 'time' : 'times'}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : judged > 0 && judged < resultsForPattern ? (
        <p className="mt-6 text-sm text-secondary">
          {resultsForPattern - judged} more with a result, and you'll see which
          styles work for you.
        </p>
      ) : null}

      {posted.length > 0 ? (
        <section className="mt-8" aria-labelledby="posted-hooks">
          <h2 id="posted-hooks" className={sectionTitle}>
            Posted hooks
          </h2>
          <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
            {posted.map((hook) => (
              <PostedRow key={hook.id} hook={hook} />
            ))}
          </ul>
        </section>
      ) : (
        <p className="mt-8 max-w-[60ch] text-sm leading-6 text-secondary">
          Nothing posted yet. On any hook, open the three dots and tap “I posted
          this”, or add one you posted before.
        </p>
      )}
    </div>
  );
}
