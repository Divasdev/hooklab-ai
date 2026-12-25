import { AlertCircle } from 'lucide-react';

import { describeDay, formatDay } from '../../utils/dates';

/** "Due Fri, 2 Jan, in 5 days". What is late says so in words as well. */
export function DueDay({
  day,
  today,
  isLate,
}: {
  day: string;
  today: string;
  isLate: boolean;
}) {
  const distance = describeDay(day, today);
  const date = formatDay(day);
  return (
    <span
      className={`inline-flex items-center gap-1.5 ${isLate ? 'font-medium text-amber' : ''}`}
    >
      {isLate ? <AlertCircle size={14} aria-hidden="true" /> : null}
      {isLate ? 'Late, was due' : 'Due'} {date}
      {/* Further away it is the same date once more. */}
      {/today|tomorrow|yesterday|days/.test(distance) ? ` (${distance})` : ''}
    </span>
  );
}
