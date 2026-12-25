import { Link } from 'react-router-dom';

import { dealPath } from '../../config/routes';
import { useCalendarZone, useToday } from '../../hooks/useCalendar';
import { useDealRows, useDeliverables } from '../../hooks/useDeals';
import { isLateDeliverable } from '../../utils/deals';
import { textLink } from '../styles';
import { DueDay } from './DueDay';

/** On a project: the brand deal it is made for, if there is one. */
export function ProjectDeal({ projectId }: { projectId: string }) {
  const { items: deals } = useDealRows();
  const { items: deliverables } = useDeliverables();
  const today = useToday(useCalendarZone().zone);
  const own = deliverables.filter((item) => item.projectId === projectId);

  return own.map((deliverable) => {
    const deal = deals.find(({ id }) => id === deliverable.dealId);
    if (!deal) return null;
    const { id, title, dueDay, status } = deliverable;
    return (
      <p
        key={id}
        className="mt-1.5 flex flex-wrap gap-x-3 text-sm leading-6 text-secondary"
      >
        <span className="min-w-0 break-words">
          For the deal with{' '}
          <Link to={dealPath(deal.id)} className={textLink}>
            {deal.brand}
          </Link>
          : {title}
        </span>
        {dueDay && status !== 'delivered' ? (
          <DueDay
            day={dueDay}
            today={today}
            isLate={isLateDeliverable(deliverable, today)}
          />
        ) : null}
      </p>
    );
  });
}
