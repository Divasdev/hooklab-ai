import { useState } from 'react';
import { Link } from 'react-router-dom';

import { dealPath } from '../../config/routes';
import { stageLabels } from '../../data/deals';
import {
  dealStages,
  type Deal,
  type DealFee,
  type DealStage,
} from '../../types/deals';
import { isOver, type DueItem } from '../../utils/deals';
import { formatMoney } from '../../utils/money';
import { DueDay } from './DueDay';
import { StageSelect } from './StageSelect';

export interface PipelineProps {
  deals: readonly Deal[];
  fees: readonly DealFee[];
  /** The first thing due per deal. */
  nextDue: ReadonlyMap<string, DueItem>;
  today: string;
  /** Left out for someone who only reads. */
  onMove?: (deal: Deal, stage: DealStage) => void;
}

const nameLink =
  'break-words font-semibold text-primary underline-offset-4 transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';

function Details({
  deal,
  fee,
  due,
  today,
}: {
  deal: Deal;
  fee?: DealFee;
  due?: DueItem;
  today: string;
}) {
  return (
    <>
      {deal.title ? (
        <p className="break-words text-sm leading-6 text-secondary">
          {deal.title}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-x-4 text-xs leading-5 text-secondary">
        {fee ? <span className="tabular-nums">{formatMoney(fee)}</span> : null}
        {due ? (
          <DueDay day={due.day} today={today} isLate={due.isLate} />
        ) : null}
      </p>
    </>
  );
}

/** Deals below each other, by stage. Stages without a deal are left out. */
export function PipelineList({
  deals,
  fees,
  nextDue,
  today,
  onMove,
}: PipelineProps) {
  return (
    <div className="space-y-7">
      {dealStages.map((stage) => {
        const inStage = deals.filter((deal) => deal.stage === stage);
        if (inStage.length === 0) return null;
        return (
          <section key={stage} aria-labelledby={`stage-${stage}`}>
            <h3
              id={`stage-${stage}`}
              className="mb-1.5 text-sm font-semibold text-primary"
            >
              {stageLabels[stage]}{' '}
              <span className="font-normal text-secondary">
                ({inStage.length})
              </span>
            </h3>
            <ul className="divide-y divide-white/10 border-y border-white/10">
              {inStage.map((deal) => (
                <li
                  key={deal.id}
                  className="grid gap-x-6 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-center"
                >
                  <div className="min-w-0">
                    <Link to={dealPath(deal.id)} className={nameLink}>
                      {deal.brand}
                    </Link>
                    <Details
                      deal={deal}
                      fee={fees.find(({ id }) => id === deal.id)}
                      due={nextDue.get(deal.id)}
                      today={today}
                    />
                  </div>
                  {onMove ? (
                    <StageSelect
                      deal={deal}
                      onChange={(next) => onMove(deal, next)}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/**
 * The same deals in columns. A mouse can drag them; the stage list on every
 * card does the same for a keyboard, a finger or a screen reader.
 */
export function PipelineBoard({
  deals,
  fees,
  nextDue,
  today,
  onMove,
}: PipelineProps) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<DealStage | null>(null);
  const finished = deals.filter(({ stage }) => isOver(stage));

  return (
    <>
      <ol className="grid grid-cols-5 border-y border-white/10">
        {dealStages
          .filter((stage) => !isOver(stage))
          .map((stage) => {
            const inStage = deals.filter((deal) => deal.stage === stage);
            return (
              <li
                key={stage}
                aria-label={`${stageLabels[stage]}, ${inStage.length}`}
                onDragOver={(event) => {
                  if (!dragged) return;
                  event.preventDefault();
                  setOver(stage);
                }}
                onDragLeave={() => setOver((at) => (at === stage ? null : at))}
                onDrop={(event) => {
                  event.preventDefault();
                  setOver(null);
                  const deal = deals.find(({ id }) => id === dragged);
                  if (deal && deal.stage !== stage) onMove?.(deal, stage);
                  setDragged(null);
                }}
                className={`flex min-h-64 min-w-0 flex-col gap-2 border-l border-white/10 px-2 py-3 transition-colors first:border-l-0 ${
                  over === stage ? 'bg-white/5' : ''
                }`}
              >
                <h3 className="px-1 text-sm font-semibold text-primary">
                  {stageLabels[stage]}{' '}
                  <span className="font-normal text-secondary">
                    ({inStage.length})
                  </span>
                </h3>
                {inStage.map((deal) => (
                  <div
                    key={deal.id}
                    draggable={Boolean(onMove)}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move';
                      // Firefox only starts a drag that carries something.
                      event.dataTransfer.setData('text/plain', deal.brand);
                      setDragged(deal.id);
                    }}
                    onDragEnd={() => setDragged(null)}
                    className="space-y-1.5 rounded-md bg-surface-elevated p-3"
                  >
                    <Link
                      to={dealPath(deal.id)}
                      draggable={false}
                      className={nameLink}
                    >
                      {deal.brand}
                    </Link>
                    <Details
                      deal={deal}
                      fee={fees.find(({ id }) => id === deal.id)}
                      due={nextDue.get(deal.id)}
                      today={today}
                    />
                    {onMove ? (
                      <StageSelect
                        deal={deal}
                        onChange={(next) => onMove(deal, next)}
                      />
                    ) : null}
                  </div>
                ))}
              </li>
            );
          })}
      </ol>
      {finished.length > 0 ? (
        <div className="mt-8">
          <PipelineList
            deals={finished}
            fees={fees}
            nextDue={nextDue}
            today={today}
            onMove={onMove}
          />
        </div>
      ) : null}
    </>
  );
}
