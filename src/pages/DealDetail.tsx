import { ArrowLeft, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { ContactBox } from '../components/deals/ContactBox';
import { DealDialog } from '../components/deals/DealDialog';
import { DealElsewhere } from '../components/deals/DealElsewhere';
import { DeliverablesSection } from '../components/deals/DeliverablesSection';
import { MoneySection } from '../components/deals/MoneySection';
import { NextStep } from '../components/deals/NextStep';
import { ReadText } from '../components/deals/ReadText';
import { Notice } from '../components/Notice';
import { AutosaveField } from '../components/projects/AutosaveField';
import {
  plainIconButton,
  quietButton,
  secondaryButton,
} from '../components/styles';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Menu } from '../components/ui/Menu';
import { SelectField } from '../components/ui/SelectField';
import { Skeleton } from '../components/ui/Skeleton';
import { dealsPath } from '../config/routes';
import { stageHints, stageLabels } from '../data/deals';
import { useCalendarZone, useToday } from '../hooks/useCalendar';
import { useDeals, type Deals } from '../hooks/useDeals';
import { usePageMeta } from '../hooks/usePageMeta';
import {
  dealLimits,
  dealStages,
  type Deal,
  type DealStage,
} from '../types/deals';
import { formatDay } from '../utils/dates';

const backLink = (
  <Link to={dealsPath} className={`${quietButton} -mx-2 -mt-2 mb-1`}>
    <ArrowLeft size={16} aria-hidden="true" />
    Brand deals
  </Link>
);

const campaign = ({ startDay, endDay }: Deal): string =>
  startDay && endDay
    ? `Campaign from ${formatDay(startDay)} to ${formatDay(endDay)}`
    : startDay
      ? `Campaign from ${formatDay(startDay)}`
      : endDay
        ? `Campaign until ${formatDay(endDay)}`
        : '';

function DealView({ deal, data }: { deal: Deal; data: Deals }) {
  const navigate = useNavigate();
  const today = useToday(useCalendarZone().zone);
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const { deals, refreshAll } = data;
  const { team, canEdit, canDelete } = data.workspace;
  usePageMeta(`${deal.brand} – HookLab.AI`, '/app');
  const save = (change: Partial<Deal>): Promise<void> =>
    deals.save(deal.id, change);

  return (
    <div>
      {backLink}
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-primary">
            {deal.brand}
          </h1>
          {deal.title ? (
            <p className="mt-1.5 max-w-[65ch] break-words text-sm leading-6 text-secondary">
              {deal.title}
            </p>
          ) : null}
          {campaign(deal) ? (
            <p className="text-sm leading-6 text-secondary">{campaign(deal)}</p>
          ) : null}
        </div>
        {canEdit ? (
          <Menu
            label="More actions"
            buttonClassName={plainIconButton}
            items={[
              {
                label: 'Edit the deal',
                Icon: Pencil,
                onSelect: () => setOpen('edit'),
              },
              canDelete && {
                label: 'Delete the deal',
                Icon: Trash2,
                tone: 'danger',
                onSelect: () => setOpen('delete'),
              },
            ]}
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </Menu>
        ) : null}
      </header>

      <div className="mt-7 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section
          aria-label="Stage, next step and contact"
          className="min-w-0 space-y-6 lg:row-start-1 lg:[grid-column:2]"
        >
          {canEdit ? (
            <>
              <SelectField<DealStage>
                label="Stage"
                hint={stageHints[deal.stage]}
                value={deal.stage}
                options={dealStages}
                formatValue={(stage) => stageLabels[stage]}
                onChange={(stage) => {
                  if (stage) void deals.change(deal.id, { stage });
                }}
              />
              <NextStep deal={deal} onSave={save} />
            </>
          ) : (
            <>
              <ReadText label="Stage" text={stageLabels[deal.stage]} />
              <ReadText
                label="Next step"
                text={[
                  deal.nextStep,
                  deal.nextDay ? `By ${formatDay(deal.nextDay)}` : '',
                ]
                  .filter(Boolean)
                  .join('\n')}
              />
            </>
          )}
          <ContactBox deal={deal} data={data} />
        </section>

        <div className="min-w-0 space-y-10">
          {canEdit ? (
            <AutosaveField
              label="Brief"
              placeholder="Paste what the brand wrote: the product, the message, what you may and may not say"
              hint={`${team ? 'Everyone in the team sees this.' : 'Only you see this.'} HookLab doesn't check contracts and gives no legal advice; ask someone who does before you sign.`}
              initial={deal.brief}
              rows={8}
              max={dealLimits.brief}
              onSave={async (brief, seen) =>
                (await deals.write(deal.id, { brief }, { brief: seen })).brief
              }
            />
          ) : (
            <ReadText label="Brief" text={deal.brief} />
          )}
          <DeliverablesSection deal={deal} data={data} today={today} />
          <MoneySection deal={deal} data={data} today={today} />
          {canEdit ? (
            <AutosaveField
              label="Notes"
              placeholder="What was said, usage rights, how long you can't work with others"
              hint={
                team
                  ? 'Everyone in the team sees this too, so leave amounts out.'
                  : undefined
              }
              initial={deal.notes}
              rows={5}
              max={dealLimits.notes}
              onSave={async (notes, seen) =>
                (await deals.write(deal.id, { notes }, { notes: seen })).notes
              }
            />
          ) : (
            <ReadText label="Notes" text={deal.notes} />
          )}
        </div>
      </div>

      {open === 'edit' ? (
        <DealDialog
          deal={deal}
          onClose={close}
          onSave={async ({ brand, title, stage, startDay, endDay }) => {
            const done = await deals.change(deal.id, {
              ...{ brand, title, stage, startDay, endDay },
            });
            if (done) close();
            return done;
          }}
        />
      ) : null}
      {open === 'delete' ? (
        <ConfirmDialog
          title={`Delete the deal with ${deal.brand}?`}
          confirmLabel="Delete deal"
          onClose={close}
          onConfirm={() => {
            close();
            void navigate(dealsPath, { replace: true });
            void deals.remove(deal).then((done) => {
              if (done) refreshAll();
            });
          }}
        >
          Its brief, notes, deliverables, fee and payments are deleted with it.
          Projects, scripts, calendar entries and the contact stay.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

/** One brand deal: contact, brief, deliverables, days, payments and notes. */
export default function DealDetail({ dealId }: { dealId: string }) {
  const data = useDeals();
  const deal = data.deals.items.find(({ id }) => id === dealId);

  if (data.loading) {
    return (
      <div role="status">
        <span className="sr-only">Loading the deal</span>
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="mt-3 h-4 w-52" />
        <Skeleton className="mt-10 h-24 w-full max-w-2xl" />
      </div>
    );
  }
  if (deal && !data.error) return <DealView deal={deal} data={data} />;
  const problem = (
    <div>
      {backLink}
      <h1 className="mb-4 font-display text-[1.75rem] font-semibold leading-tight text-primary">
        {data.error ? 'Brand deal' : 'Deal not found'}
      </h1>
      {data.error ? (
        <Notice
          action={
            <button type="button" onClick={data.retry} className={quietButton}>
              Try again
            </button>
          }
        >
          {data.error}
        </Notice>
      ) : (
        <>
          <p className="max-w-[60ch] text-sm leading-6 text-secondary">
            It may have been deleted, or it belongs to another account or team.
          </p>
          <Link to={dealsPath} className={`${secondaryButton} mt-4`}>
            See your deals
          </Link>
        </>
      )}
    </div>
  );
  return data.error ? (
    problem
  ) : (
    <DealElsewhere dealId={dealId}>{problem}</DealElsewhere>
  );
}
