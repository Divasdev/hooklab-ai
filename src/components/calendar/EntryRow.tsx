import { Camera, CheckCheck, MoreHorizontal, PencilLine } from 'lucide-react';

import { purposeLabels } from '../../data/studio';
import type { PlacedEntry } from '../../utils/planEntries';
import { formatDay } from '../../utils/dates';
import { missingDetail } from '../../utils/ideas';
import { formatTime } from '../../utils/timeZone';
import { plainIconButton, secondaryButton } from '../styles';
import { Menu } from '../ui/Menu';
import { EntryStatus } from './EntryStatus';
import type { EntryActions } from './useEntryActions';

interface EntryRowProps {
  entry: PlacedEntry;
  /** It is here because it is filmed that day, not posted. */
  isFilming?: boolean;
  /** Says the day, for lists that mix several. */
  showDay?: boolean;
  actions: EntryActions;
  onEdit: () => void;
}

const nextStep = {
  draft: null,
  todo: { status: 'filmed', label: 'Mark filmed' },
  filmed: { status: 'posted', label: 'Mark posted' },
  posted: null,
} as const;

/** One planned video in a list, with its next step and everything else. */
export function EntryRow({
  entry,
  isFilming = false,
  showDay = false,
  actions,
  onEdit,
}: EntryRowProps) {
  const { shown, status, idea } = entry;
  const next = nextStep[status];
  const project = actions.projectOf(entry);
  const missing = idea && status !== 'posted' ? missingDetail(idea) : '';
  const when = [
    showDay && shown.day ? formatDay(shown.day) : '',
    shown.time ? formatTime(shown.time) : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <li
      data-entry={entry.id}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5"
    >
      <div className="min-w-0 flex-1 basis-64">
        <button
          type="button"
          onClick={onEdit}
          className={`max-w-full break-words rounded-sm text-left font-display text-base font-semibold leading-snug transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
            status === 'posted' ? 'text-secondary' : 'text-primary'
          }`}
        >
          {isFilming ? (
            <>
              <Camera
                size={16}
                aria-hidden="true"
                className="-mt-0.5 mr-1.5 inline text-secondary"
              />
              Film:{' '}
            </>
          ) : null}
          {entry.title}
        </button>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm leading-6 text-secondary">
          {isFilming ? (
            shown.day ? (
              <span>Goes online {formatDay(shown.day)}</span>
            ) : null
          ) : (
            <>
              {when ? <span className="text-primary">{when}</span> : null}
              <EntryStatus status={status} />
            </>
          )}
          {entry.platform ? <span>{entry.platform}</span> : null}
          {entry.purpose ? <span>{purposeLabels[entry.purpose]}</span> : null}
          {project && project.title !== entry.title ? (
            <span className="max-w-full truncate">{project.title}</span>
          ) : null}
        </p>
        {missing ? (
          <p className="mt-1 flex gap-2 text-sm leading-6 text-amber">
            <PencilLine
              size={15}
              aria-hidden="true"
              className="mt-1 shrink-0"
            />
            <span>
              <span className="font-semibold">You add:</span> {missing}
            </span>
          </p>
        ) : null}
      </div>
      <div
        // On a phone the two are at both ends, so the list has room to open.
        className={`flex items-center gap-1 ${next ? 'max-sm:w-full max-sm:justify-between' : ''}`}
      >
        {next ? (
          <button
            type="button"
            aria-label={`${next.label}: ${entry.title}`}
            onClick={() => actions.setStatus(entry, next.status)}
            className={secondaryButton}
          >
            <CheckCheck size={16} aria-hidden="true" />
            {next.label}
          </button>
        ) : null}
        <Menu
          label={`More for ${entry.title}`}
          buttonClassName={plainIconButton}
          items={actions.menu(entry, onEdit)}
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </Menu>
      </div>
    </li>
  );
}
