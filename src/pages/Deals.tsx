import { IdCard, LayoutGrid, List, Plus } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { DealDialog } from '../components/deals/DealDialog';
import { DueList } from '../components/deals/DueList';
import {
  PipelineBoard,
  PipelineList,
  type PipelineProps,
} from '../components/deals/Pipeline';
import { TotalsView } from '../components/deals/TotalsView';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import {
  field,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
} from '../components/styles';
import { SkeletonRows } from '../components/ui/Skeleton';
import { dealPath, mediaKitPath } from '../config/routes';
import { moneyIsKept } from '../data/deals';
import { useCalendarZone, useToday } from '../hooks/useCalendar';
import { useDeals } from '../hooks/useDeals';
import { useLocalStore } from '../hooks/useLocalStore';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { dueItems, dueWithin, totalsOf, type DueItem } from '../utils/deals';
import { createLocalStore } from '../utils/localStore';

const viewStore = createLocalStore(
  'hooklab_deals_view',
  (value): 'list' | 'board' => (value === 'board' ? 'board' : 'list'),
);

/** All brand deals: what is due, what is paid, and how far each one is. */
export default function Deals() {
  const navigate = useNavigate();
  const data = useDeals();
  const { deals, contacts, deliverables, fees, payments, workspace } = data;
  const today = useToday(useCalendarZone().zone);
  const view = useLocalStore(viewStore);
  // Five narrower columns than this break names in the middle.
  const hasRoom = useMediaQuery('(min-width: 1180px)');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const close = useCallback(() => setAdding(false), []);

  const everything = useMemo(
    () => ({
      deals: deals.items,
      deliverables: deliverables.items,
      payments: payments.items,
    }),
    [deals.items, deliverables.items, payments.items],
  );
  const due = useMemo(() => dueItems(everything, today), [everything, today]);
  const nextDue = useMemo(() => {
    const first = new Map<string, DueItem>();
    // Without an end: a card also shows what is due in two months.
    for (const item of dueItems(everything, today, 3650)) {
      if (!first.has(item.dealId)) first.set(item.dealId, item);
    }
    return first;
  }, [everything, today]);
  const totals = useMemo(
    () => totalsOf(payments.items, today),
    [payments.items, today],
  );

  const words = query.trim().toLocaleLowerCase();
  const visible = deals.items.filter((deal) =>
    [
      deal.brand,
      deal.title,
      contacts.items.find(({ id }) => id === deal.contactId)?.name ?? '',
    ].some((text) => text.toLocaleLowerCase().includes(words)),
  );

  const newButton = workspace.canEdit ? (
    <button
      type="button"
      onClick={() => setAdding(true)}
      className={primaryButton}
    >
      <Plus size={17} aria-hidden="true" />
      New deal
    </button>
  ) : null;
  const kitLink = (
    <Link to={mediaKitPath} className={secondaryButton}>
      <IdCard size={17} aria-hidden="true" />
      Media kit
    </Link>
  );
  const pipeline: PipelineProps = {
    deals: visible,
    fees: fees.items,
    nextDue,
    today,
    onMove: workspace.canEdit
      ? (deal, stage) => void deals.change(deal.id, { stage })
      : undefined,
  };

  return (
    <div>
      <PageHeader
        title="Brand deals"
        action={
          deals.items.length > 0 ? (
            <div className="flex flex-wrap gap-3">
              {newButton}
              {kitLink}
            </div>
          ) : null
        }
      >
        From the first message to the last payment. These are{' '}
        {workspace.team ? "your team's" : 'your own'} notes: HookLab never
        writes to a brand and never moves money.
      </PageHeader>

      {data.error ? (
        <div className="mt-6">
          <Notice
            action={
              <button
                type="button"
                onClick={data.retry}
                className={quietButton}
              >
                Try again
              </button>
            }
          >
            {data.error}
          </Notice>
        </div>
      ) : data.loading ? (
        <div className="mt-8">
          <SkeletonRows rows={5} label="Loading your deals" />
        </div>
      ) : deals.items.length === 0 ? (
        <div className="max-w-md py-8">
          <h2 className="font-display text-lg font-semibold text-primary">
            {workspace.canEdit ? 'Note your first deal' : 'No deals yet'}
          </h2>
          <p className="mb-4 mt-1.5 text-sm leading-6 text-secondary">
            {workspace.canEdit
              ? 'Keep the brief, what you have to deliver and what you are paid in one place. No deal yet? A media kit shows brands who you are.'
              : 'When an editor of this team notes a brand deal, you can read it here.'}
          </p>
          <div className="flex flex-wrap gap-3">
            {newButton}
            {kitLink}
          </div>
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-x-12 gap-y-9 lg:grid-cols-2">
            <section aria-labelledby="deals-due" className="min-w-0">
              <h2 id="deals-due" className={`${sectionTitle} mb-2`}>
                Due soon
              </h2>
              {due.length > 0 ? (
                <DueList items={due} today={today} />
              ) : (
                <p className="text-sm leading-6 text-secondary">
                  Nothing is due in the next {dueWithin} days.
                </p>
              )}
            </section>
            <section aria-labelledby="deals-money" className="min-w-0">
              <h2 id="deals-money" className={`${sectionTitle} mb-2`}>
                Money
              </h2>
              {!workspace.canSeeMoney ? (
                <p className="text-sm leading-6 text-secondary">
                  {moneyIsKept}
                </p>
              ) : totals.length > 0 ? (
                <TotalsView totals={totals} />
              ) : (
                <p className="text-sm leading-6 text-secondary">
                  No payments noted yet. Add them on the page of a deal and the
                  totals show here, one line per currency.
                </p>
              )}
            </section>
          </div>

          <section aria-labelledby="deals-all" className="mt-10">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="deals-all" className={sectionTitle}>
                All deals
              </h2>
              <div className="flex w-full gap-2 sm:w-auto">
                <input
                  type="search"
                  aria-label="Search deals"
                  placeholder="Search deals"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className={`${field} sm:w-64`}
                />
                {hasRoom ? (
                  <div
                    role="group"
                    aria-label="View"
                    className="flex rounded-md border border-white/15"
                  >
                    {(
                      [
                        ['list', 'List', List],
                        ['board', 'Board', LayoutGrid],
                      ] as const
                    ).map(([value, label, Icon]) => (
                      <button
                        key={value}
                        type="button"
                        aria-label={label}
                        title={label}
                        aria-pressed={view === value}
                        onClick={() => viewStore.set(value)}
                        className={`grid h-[42px] w-11 place-items-center rounded-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber ${
                          view === value
                            ? 'bg-white/10 text-primary'
                            : 'text-secondary hover:text-cyan'
                        }`}
                      >
                        <Icon size={17} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
            {visible.length === 0 ? (
              <p className="py-6 text-sm text-secondary">
                No deal has those words.
              </p>
            ) : hasRoom && view === 'board' ? (
              <PipelineBoard {...pipeline} />
            ) : (
              <PipelineList {...pipeline} />
            )}
          </section>
        </>
      )}

      {adding ? (
        <DealDialog
          onClose={close}
          onSave={async (deal) => {
            const done = await deals.add(deal);
            if (done) void navigate(dealPath(deal.id));
            return done;
          }}
        />
      ) : null}
    </div>
  );
}
