import { Check, Circle, CircleDashed, CircleDot } from 'lucide-react';

import { entryStatusLabels } from '../../data/studio';
import type { EntryStatus as Status } from '../../types/calendar';

const looks = {
  draft: { Icon: CircleDashed, tone: 'text-secondary' },
  todo: { Icon: Circle, tone: 'text-amber' },
  filmed: { Icon: CircleDot, tone: 'text-amber' },
  posted: { Icon: Check, tone: 'text-cyan' },
} as const;

/** How far a planned video is, as a sign and a word. */
export function EntryStatus({
  status,
  iconOnly = false,
}: {
  status: Status;
  /** Where there is no room, the word is only read out. */
  iconOnly?: boolean;
}) {
  const { Icon, tone } = looks[status];
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      <Icon size={14} aria-hidden="true" className={`shrink-0 ${tone}`} />
      <span className={iconOnly ? 'sr-only' : ''}>
        {entryStatusLabels[status]}
      </span>
    </span>
  );
}
