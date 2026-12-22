import { Copy, Download, Flame, Scissors } from 'lucide-react';
import { useState } from 'react';

import { useAccountId } from '../hooks/useAccountData';
import { useSavedHooks } from '../hooks/useSavedHooks';
import { platforms } from '../types/hooks';
import { copyToClipboard } from '../utils/clipboard';
import { downloadTextFile } from '../utils/export';
import type { OpenCreate } from '../utils/handoff';
import { buildSavedHooksCsv, buildSavedHooksText } from '../utils/savedHooks';
import { EmptyState } from './EmptyState';
import { HookActions } from './HookActions';
import { Notice } from './Notice';
import { HookProjectControl } from './projects/HookProjectControl';
import { field, quietButton } from './styles';
import { SkeletonRows } from './ui/Skeleton';

export function SavedHooksPanel({ onCreate }: { onCreate: OpenCreate }) {
  const {
    savedHooks: hooks,
    loading,
    error,
    remove,
    setLabels,
  } = useSavedHooks();
  const inAccount = useAccountId() !== '';
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState('');

  const visible = hooks.filter(
    (hook) =>
      (!platform || hook.platform === platform) &&
      `${hook.text} ${hook.framework} ${hook.labels}`
        .toLocaleLowerCase()
        .includes(query.toLocaleLowerCase().trim()),
  );
  const picked = visible.filter((hook) => selected.has(hook.id));
  const allSelected = visible.length > 0 && picked.length === visible.length;
  const canCompare =
    picked.length === 2 && picked[0].platform === picked[1].platform;

  const toggle = (id: string): void =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  if (loading) return <SkeletonRows label="Loading your saved hooks" />;
  if (hooks.length === 0) {
    return error ? (
      <Notice>{error}</Notice>
    ) : (
      <EmptyState
        title="No saved hooks yet"
        action={{ to: '/app/create', label: 'Write hooks' }}
      >
        Tap the bookmark on any hook to keep it here.
      </EmptyState>
    );
  }

  return (
    <div>
      {error ? (
        <div className="mb-4">
          <Notice>{error}</Notice>
        </div>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-[minmax(0,24rem)_12rem]">
        <input
          type="search"
          aria-label="Search saved hooks"
          placeholder="Search hooks, styles, labels"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={field}
        />
        <select
          aria-label="Filter saved hooks by platform"
          value={platform}
          onChange={(event) => setPlatform(event.target.value)}
          className={field}
        >
          <option value="">All platforms</option>
          {platforms.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3">
        <label className="mr-auto flex min-h-11 items-center gap-2.5 text-sm text-secondary">
          <input
            type="checkbox"
            checked={allSelected}
            disabled={visible.length === 0}
            onChange={() =>
              setSelected(
                allSelected ? new Set() : new Set(visible.map(({ id }) => id)),
              )
            }
            className="h-4 w-4 accent-cyan"
          />
          {picked.length > 0
            ? `${picked.length} selected`
            : `Select all ${visible.length}`}
        </label>
        {picked.length > 0 ? (
          <>
            <button
              type="button"
              className={quietButton}
              onClick={() => {
                void copyToClipboard(buildSavedHooksText(picked)).then((ok) =>
                  setNotice(
                    ok
                      ? 'Selected hooks copied.'
                      : 'Copy failed. Please try again.',
                  ),
                );
              }}
            >
              <Copy size={16} aria-hidden="true" />
              Copy
            </button>
            <button
              type="button"
              className={quietButton}
              onClick={() =>
                downloadTextFile(
                  'hooklab-saved-hooks.csv',
                  buildSavedHooksCsv(picked),
                  'text/csv;charset=utf-8',
                )
              }
            >
              <Download size={16} aria-hidden="true" />
              Export CSV
            </button>
            <button
              type="button"
              disabled={!canCompare}
              title="Pick two hooks for the same platform"
              className={quietButton}
              onClick={() =>
                onCreate({
                  kind: 'write',
                  script: picked[0].text,
                  hookB: picked[1].text,
                  platform: picked[0].platform,
                  mode: 'compare',
                })
              }
            >
              <Scissors size={16} aria-hidden="true" />
              Compare 2
            </button>
          </>
        ) : null}
      </div>
      <p role="status" className="text-xs text-secondary">
        {notice}
      </p>

      {visible.length === 0 ? (
        <p className="py-10 text-sm text-secondary">
          No hooks match. Try fewer words or all platforms.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-white/10 border-y border-white/10">
          {visible.map((hook) => (
            <li key={hook.id} className="flex gap-3 py-4">
              <input
                type="checkbox"
                aria-label={`Select ${hook.text}`}
                checked={selected.has(hook.id)}
                onChange={() => toggle(hook.id)}
                className="mt-1.5 h-4 w-4 shrink-0 accent-cyan"
              />
              <div className="min-w-0 flex-1">
                <p className="break-words text-base font-medium leading-7 text-primary">
                  {hook.text}
                </p>
                <p className="mt-0.5 text-xs text-secondary">
                  {hook.framework} · {hook.platform}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <HookActions
                    text={hook.text}
                    framework={hook.framework}
                    platform={hook.platform}
                    saved
                    onSave={() => remove(hook.id)}
                  />
                  <button
                    type="button"
                    className={quietButton}
                    onClick={() =>
                      onCreate({
                        kind: 'write',
                        script: hook.text,
                        platform: hook.platform,
                        mode: 'roast',
                      })
                    }
                  >
                    <Flame size={16} aria-hidden="true" />
                    Roast it
                  </button>
                  <input
                    aria-label={`Labels for ${hook.text}`}
                    maxLength={120}
                    value={hook.labels}
                    onChange={(event) => setLabels(hook.id, event.target.value)}
                    placeholder="Add labels"
                    className={`${field} sm:ml-auto sm:max-w-52`}
                  />
                </div>
                {inAccount ? (
                  <div className="-ml-2">
                    <HookProjectControl hook={hook} projectId={null} />
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
