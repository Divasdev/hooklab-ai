import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import type { Results } from '../../hooks/useResults';
import { platforms, type Platform } from '../../types/hooks';
import type { PostedVideo } from '../../types/results';
import { clearlyAbove, compareViews } from '../../utils/insights';
import { missingAges } from '../../utils/weeklyReview';
import { field, secondaryButton } from '../styles';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';
import { VideoRow } from './VideoRow';

const pageSize = 30;

const filters = ['look', 'above', 'worked'] as const;
type Filter = (typeof filters)[number];
const filterLabels: Record<Filter, string> = {
  look: 'Waiting for numbers',
  above: 'Better than usual',
  worked: 'You said it worked',
};

interface VideoListProps {
  results: Results;
  today: string;
  onChange: (video: PostedVideo) => void;
}

/** Every posted video, the newest first. The open one is in the address. */
export function VideoList({ results, today, onChange }: VideoListProps) {
  const { videos } = results;
  const [params, setParams] = useSearchParams();
  const openId = params.get('video');
  /** Opened here by hand, so it is in view already. */
  const [touched, setTouched] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState<Platform | ''>('');
  const [filter, setFilter] = useState<Filter | ''>('');
  const [count, setCount] = useState(pageSize);

  const matching = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return videos.filter((video) => {
      const text = `${video.title} ${video.hook}`.toLowerCase();
      return (
        (!platform || video.platform === platform) &&
        words.every((word) => text.includes(word)) &&
        (filter === '' ||
          (filter === 'look' && missingAges(video, today).length > 0) ||
          (filter === 'above' &&
            (compareViews(video, videos)?.times ?? 0) >= clearlyAbove) ||
          (filter === 'worked' && video.verdict === 'worked'))
      );
    });
  }, [videos, search, platform, filter, today]);

  // A link to an old video, or one the filter hides, still has to open it.
  const linked = openId ? videos.find(({ id }) => id === openId) : undefined;
  const page = matching.slice(0, count);
  const visible =
    linked && !page.includes(linked) && touched !== linked.id
      ? [linked, ...page]
      : page;

  const toggle = (id: string): void => {
    const isOpen = openId === id;
    setTouched(id);
    setParams(
      (current) => {
        if (isOpen) current.delete('video');
        else current.set('video', id);
        return current;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  return (
    <div>
      {videos.length > 5 ? (
        <div className="mb-3 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <Field label="Search">
              {(control) => (
                <input
                  {...control}
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setCount(pageSize);
                  }}
                  className={field}
                />
              )}
            </Field>
          </div>
          <SelectField
            label="Platform"
            value={platform}
            options={platforms}
            emptyLabel="All"
            onChange={(value) => {
              setPlatform(value);
              setCount(pageSize);
            }}
          />
          <SelectField
            label="Show"
            value={filter}
            options={filters}
            formatValue={(value) => filterLabels[value]}
            emptyLabel="All videos"
            onChange={(value) => {
              setFilter(value);
              setCount(pageSize);
            }}
          />
        </div>
      ) : null}

      {openId && !linked && touched !== openId ? (
        <p role="status" className="mb-3 text-sm leading-6 text-amber">
          That video isn't in your results any more.
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p className="py-6 text-sm leading-6 text-secondary">
          No video fits that. Choose something else above.
        </p>
      ) : (
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {visible.map((video) => (
            <VideoRow
              key={video.id}
              video={video}
              results={results}
              today={today}
              isOpen={video.id === openId}
              isWanted={video.id === openId && touched !== video.id}
              onToggle={() => toggle(video.id)}
              onChange={() => onChange(video)}
            />
          ))}
        </ul>
      )}
      {matching.length > count ? (
        <button
          type="button"
          onClick={() => setCount((current) => current + pageSize)}
          className={`${secondaryButton} mt-4`}
        >
          Show {Math.min(pageSize, matching.length - count)} more of{' '}
          {matching.length}
        </button>
      ) : null}
    </div>
  );
}
