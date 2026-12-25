import { stageLabels } from '../../data/deals';
import { dealStages, type Deal, type DealStage } from '../../types/deals';
import { field } from '../styles';

/** Moves a deal to another stage. Works the same in a list and on the board. */
export function StageSelect({
  deal,
  onChange,
}: {
  deal: Deal;
  onChange: (stage: DealStage) => void;
}) {
  return (
    <select
      aria-label={`Stage of ${deal.brand}`}
      value={deal.stage}
      onChange={(event) => onChange(event.target.value as DealStage)}
      className={field}
    >
      {dealStages.map((stage) => (
        <option key={stage} value={stage}>
          {stageLabels[stage]}
        </option>
      ))}
    </select>
  );
}
