import { Camera } from 'lucide-react';

import { formatDay } from '../../utils/dates';
import type { PlacedEntry } from '../../utils/planEntries';
import { formatTime } from '../../utils/timeZone';
import { EntryStatus } from './EntryStatus';

/** What a mouse carries from one day to another. */
export interface Dragged {
  id: string;
  what: 'post' | 'film';
}

interface EntryChipProps {
  entry: PlacedEntry;
  what: Dragged['what'];
  /** One line in a month, more in a week. */
  isShort?: boolean;
  onOpen: () => void;
  onDrag: (dragged: Dragged | null) => void;
}

/** A planned video in a grid of days. It opens; with a mouse it also moves. */
export function EntryChip({
  entry,
  what,
  isShort = false,
  onOpen,
  onDrag,
}: EntryChipProps) {
  const { shown, status, title } = entry;
  const day = what === 'film' ? entry.filmDay : shown.day;
  return (
    <button
      type="button"
      data-entry={entry.id}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        // Firefox only starts a drag that carries something.
        event.dataTransfer.setData('text/plain', title);
        onDrag({ id: entry.id, what });
      }}
      onDragEnd={() => onDrag(null)}
      onClick={onOpen}
      title={day ? `${title}, ${formatDay(day)}` : title}
      className={`block w-full rounded-md bg-surface-elevated px-2 text-left text-[0.8125rem] leading-5 text-primary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
        isShort ? 'py-1' : 'py-2'
      }`}
    >
      <span className={isShort ? 'flex items-center gap-1.5' : 'block'}>
        <span
          className={`flex items-center gap-1.5 text-xs text-secondary ${isShort ? 'shrink-0' : 'mb-1'}`}
        >
          {what === 'film' ? (
            <>
              <Camera size={14} aria-hidden="true" />
              <span className={isShort ? 'sr-only' : ''}>Film</span>
            </>
          ) : (
            <>
              <EntryStatus status={status} iconOnly={isShort} />
              {shown.time && !isShort ? (
                <span className="ml-auto">{formatTime(shown.time)}</span>
              ) : null}
            </>
          )}
        </span>
        <span
          className={`${isShort ? 'truncate' : 'line-clamp-4 break-words'} ${
            status === 'posted' ? 'text-secondary' : ''
          }`}
        >
          {title}
        </span>
      </span>
    </button>
  );
}
