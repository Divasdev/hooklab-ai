import { Plus, Star, X } from 'lucide-react';

import { productionLimits, type Take } from '../../types/production';
import { field, plainIconButton, secondaryButton } from '../styles';

/** Every try at one scene, and which one to use when editing. */
export function TakeList({
  number,
  takes,
  isFull,
  onAdd,
  onChange,
  onRemove,
}: {
  number: number;
  takes: Take[];
  isFull: boolean;
  onAdd: () => void;
  onChange: (id: string, change: Partial<Pick<Take, 'good' | 'note'>>) => void;
  onRemove: (take: Take) => void;
}) {
  return (
    <div>
      {takes.length > 0 ? (
        <ol aria-label={`Takes of scene ${number}`} className="mb-3 space-y-2">
          {takes.map((take, index) => (
            <li key={take.id} className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={take.good}
                aria-label={`Use take ${index + 1}`}
                title="The one to use"
                onClick={() => onChange(take.id, { good: !take.good })}
                className={`${plainIconButton} aria-pressed:text-amber`}
              >
                <Star
                  size={18}
                  aria-hidden="true"
                  className={take.good ? 'fill-current' : ''}
                />
              </button>
              <span className="w-14 shrink-0 text-sm tabular-nums leading-5 text-primary">
                Take {index + 1}
                {take.seconds === null ? null : (
                  <span className="block text-xs text-secondary">
                    {Math.round(take.seconds)} s
                  </span>
                )}
              </span>
              <input
                type="text"
                aria-label={`Note on take ${index + 1}`}
                value={take.note}
                maxLength={productionLimits.takeNote}
                placeholder="Traffic noise, better ending…"
                onChange={(event) =>
                  onChange(take.id, { note: event.target.value })
                }
                className={field}
              />
              <button
                type="button"
                aria-label={`Remove take ${index + 1}`}
                onClick={() => onRemove(take)}
                className={plainIconButton}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      <button
        type="button"
        disabled={isFull}
        onClick={onAdd}
        className={secondaryButton}
      >
        <Plus size={16} aria-hidden="true" />
        Add take {takes.length + 1}
      </button>
      {takes.length > 0 && !takes.some(({ good }) => good) ? (
        <p className="mt-2 text-sm leading-6 text-secondary">
          Star the take you want to use, and the scene counts as filmed.
        </p>
      ) : null}
    </div>
  );
}
