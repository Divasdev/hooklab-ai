import {
  ArrowLeft,
  Download,
  FileUp,
  MoreHorizontal,
  Plus,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import type { Results } from '../hooks/useResults';
import { useLocalStore } from '../hooks/useLocalStore';
import { useCalendar } from '../hooks/useCalendar';
import type { PostedVideo } from '../types/results';
import { countEvent } from '../utils/appEvents';
import { toDay } from '../utils/dates';
import { downloadTextFile } from '../utils/export';
import { newVideo } from '../utils/results';
import { buildResultsCsv } from '../utils/resultsFile';
import {
  resultsPath,
  resultViews,
  type ResultsView,
} from '../utils/resultsPath';
import { profileStore } from '../utils/workspace';
import { Notice } from './Notice';
import { ImportResults } from './results/ImportResults';
import { KeepInAccount } from './results/KeepInAccount';
import { VideoDialog } from './results/VideoDialog';
import { VideoList } from './results/VideoList';
import { WeekReview } from './results/WeekReview';
import { WhatWorks } from './results/WhatWorks';
import {
  iconButton,
  primaryButton,
  quietButton,
  secondaryButton,
} from './styles';
import { Menu } from './ui/Menu';
import { SkeletonRows } from './ui/Skeleton';

const tabs: Array<{ view: Exclude<ResultsView, 'import'>; label: string }> = [
  { view: 'review', label: 'Your week' },
  { view: 'insights', label: 'What works' },
  { view: 'videos', label: 'Videos' },
];

interface Editing {
  video: PostedVideo;
  isNew: boolean;
  sourceId?: string;
}

/** What was posted and how it did: the only real evidence of what works. */
export function ResultsPanel({ results }: { results: Results }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const profile = useLocalStore(profileStore);
  const { entries } = useCalendar();
  const today = toDay();
  const [editing, setEditing] = useState<Editing | null>(null);
  const { videos, loading, error, retry } = results;

  const asked = params.get('view');
  const view = resultViews.find((item) => item === asked) ?? 'review';
  const platform = profile?.platform ?? 'Instagram Reels';
  const startNew = useCallback(
    (sourceId?: string): void =>
      setEditing({
        video: newVideo({ title: '', platform }),
        isNew: true,
        sourceId,
      }),
    [platform],
  );

  // A link from a planned video or a project opens the form, once.
  const from = params.get('from');
  useEffect(() => {
    if (!from || loading) return;
    startNew(from);
    setParams(
      (current) => {
        current.delete('from');
        return current;
      },
      { replace: true },
    );
  }, [from, loading, startNew, setParams]);

  const addButton = (
    <button type="button" onClick={() => startNew()} className={primaryButton}>
      <Plus size={16} aria-hidden="true" />
      Add a video
    </button>
  );
  const waitingInPlan = entries.filter(
    ({ status }) => status === 'posted',
  ).length;

  const body = loading ? (
    error ? (
      <Notice
        action={
          <button type="button" onClick={retry} className={quietButton}>
            Try again
          </button>
        }
      >
        {error}
      </Notice>
    ) : (
      <SkeletonRows label="Loading your results" />
    )
  ) : view === 'import' ? (
    <>
      <Link
        to={resultsPath('review')}
        className={`${quietButton} -ml-2 mb-3 -mt-2`}
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Back to results
      </Link>
      <ImportResults results={results} today={today} />
    </>
  ) : videos.length === 0 ? (
    <div className="max-w-xl py-4">
      <h2 className="font-display text-lg font-semibold text-primary">
        Add what you posted, and see what works for you
      </h2>
      <p className="mt-1.5 text-sm leading-6 text-secondary">
        Your own numbers say more than any general advice. Once a few videos are
        here, this page shows which ones did better than your usual, which kind
        of opening they had, and what to do next.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {addButton}
        <Link to={resultsPath('import')} className={secondaryButton}>
          <FileUp size={16} aria-hidden="true" />
          Import a file
        </Link>
      </div>
      <p className="mt-4 text-sm leading-6 text-secondary">
        {waitingInPlan > 0
          ? `${waitingInPlan === 1 ? 'A video' : `${waitingInPlan} videos`} in your plan ${waitingInPlan === 1 ? 'is' : 'are'} marked as posted. Press “Add a video” and take it from your work.`
          : 'On any hook you can also open the three dots and choose “I posted this”.'}
      </p>
    </div>
  ) : (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <nav aria-label="Results" className="flex flex-wrap gap-2">
          {tabs.map(({ view: id, label }) => (
            <Link
              key={id}
              to={resultsPath(id)}
              aria-current={view === id ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
                view === id
                  ? 'border-amber bg-amber/15 font-semibold text-amber'
                  : 'border-white/15 text-secondary hover:border-cyan/50 hover:text-cyan'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2">
          {addButton}
          <Menu
            label="More for results"
            buttonClassName={iconButton}
            items={[
              {
                label: 'Import a file',
                Icon: FileUp,
                to: resultsPath('import'),
              },
              {
                label: 'Download as a table (CSV)',
                Icon: Download,
                onSelect: () =>
                  downloadTextFile(
                    `hooklab-results-${today}.csv`,
                    buildResultsCsv(videos),
                    'text/csv',
                  ),
              },
            ]}
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </Menu>
        </div>
      </div>
      <div className="mt-7">
        {view === 'review' ? (
          <WeekReview
            videos={videos}
            today={today}
            onAdd={(entry) => startNew(`entry:${entry.id}`)}
          />
        ) : view === 'insights' ? (
          <WhatWorks videos={videos} today={today} />
        ) : (
          <VideoList
            results={results}
            today={today}
            onChange={(video) => setEditing({ video, isNew: false })}
          />
        )}
      </div>
    </>
  );

  return (
    <div>
      {loading || videos.length === 0 ? null : <KeepInAccount />}
      {body}
      {editing ? (
        <VideoDialog
          key={editing.video.id}
          {...editing}
          videos={videos}
          today={today}
          onSave={async (video, change) => {
            if (!editing.isNew) {
              return results.applyWithUndo(
                { edit: [{ id: video.id, fields: change }] },
                'Changed.',
              );
            }
            const done = await results.applyWithUndo(
              { put: [video] },
              `"${video.title}" was added.`,
            );
            if (done) {
              countEvent('hook_posted');
              // Open, so its numbers can go in at once.
              void navigate(resultsPath('videos', { video: video.id }));
            }
            return done;
          }}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
