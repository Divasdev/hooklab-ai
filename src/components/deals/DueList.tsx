import { Banknote, CalendarClock, Clapperboard } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { dealPath } from '../../config/routes';
import type { DueItem } from '../../utils/deals';
import { formatMoney } from '../../utils/money';
import { quietButton } from '../styles';
import { DueDay } from './DueDay';

const kinds = {
  deliverable: { Icon: Clapperboard, label: 'To deliver' },
  payment: { Icon: Banknote, label: 'Payment' },
  step: { Icon: CalendarClock, label: 'Next step' },
} as const;

const shownFirst = 7;

/** What has a day soon, across all deals. */
export function DueList({
  items,
  today,
}: {
  items: readonly DueItem[];
  today: string;
}) {
  const [showAll, setShowAll] = useState(false);
  // One more line than fits is no reason to hide it.
  const isCut = !showAll && items.length > shownFirst + 1;
  return (
    <>
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {(isCut ? items.slice(0, shownFirst) : items).map(
          ({ key, kind, dealId, brand, day, isLate, text, money }) => {
            const { Icon, label } = kinds[kind];
            return (
              <li key={key} className="group relative flex gap-3 py-3">
                <Icon
                  size={18}
                  role="img"
                  aria-label={label}
                  className="mt-0.5 shrink-0 text-secondary"
                />
                <div className="min-w-0 text-sm leading-6">
                  <Link
                    to={dealPath(dealId)}
                    className="break-words font-medium text-primary outline-none transition-colors after:absolute after:inset-0 after:rounded-md group-hover:text-cyan focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-amber"
                  >
                    {brand}: {text}
                    {money ? `, ${formatMoney(money)}` : ''}
                  </Link>
                  <p className="text-xs leading-5 text-secondary">
                    <DueDay day={day} today={today} isLate={isLate} />
                  </p>
                </div>
              </li>
            );
          },
        )}
      </ul>
      {isCut ? (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className={`${quietButton} -ml-2`}
        >
          Show all {items.length}
        </button>
      ) : null}
    </>
  );
}
