import { kitLabels } from '../../data/production';
import {
  kitItems,
  productionLimits,
  type ListItem,
  type ProductionContent,
  type ProductionPlan,
} from '../../types/production';
import type { Scene } from '../../types/scripts';
import { planScenes } from '../../utils/production';
import { countOpen } from '../../utils/scripts';
import { sectionTitle, textArea, textLink } from '../styles';
import { Field } from '../ui/Field';
import { GrowingText } from '../ui/GrowingText';
import { MultiChoice } from '../ui/MultiChoice';
import { ItemList } from './ItemList';
import { Link } from 'react-router-dom';

/** What to have and to check before the camera runs. */
export function GetReady({
  scenes,
  content,
  scriptPath,
  onPlan,
  onAdd,
  onToggle,
  onRemove,
}: {
  scenes: Scene[];
  content: ProductionContent;
  scriptPath: string;
  onPlan: (change: Partial<ProductionPlan>) => void;
  onAdd: (text: string) => void;
  onToggle: (id: string, isDone: boolean) => void;
  onRemove: (item: ListItem) => void;
}) {
  const { plan, progress } = content;
  const open = countOpen(scenes);
  const props = planScenes(scenes, plan).filter(({ shot }) =>
    shot.props.trim(),
  );

  return (
    <div className="grid gap-x-12 gap-y-9 lg:grid-cols-2">
      <section>
        <h2 className={`${sectionTitle} mb-1`}>Before you film</h2>
        <ItemList
          label="Checklist"
          addLabel="Something to check"
          items={plan.checklist}
          done={progress.done}
          max={productionLimits.checklist}
          onAdd={onAdd}
          onToggle={onToggle}
          onRemove={onRemove}
        />
        {open > 0 ? (
          <p className="mt-4 text-sm leading-6 text-amber">
            {open === 1
              ? '1 scene still has a blank or a figure to check.'
              : `${open} scenes still have a blank or a figure to check.`}{' '}
            <Link to={scriptPath} className={textLink}>
              Open the script
            </Link>
          </p>
        ) : null}
      </section>
      <div className="space-y-9">
        <section>
          <h2 className={`${sectionTitle} mb-3`}>What you have</h2>
          <MultiChoice
            label="Besides your phone"
            values={kitItems}
            selected={plan.kit}
            formatValue={(item) => kitLabels[item]}
            onChange={(kit) => onPlan({ kit })}
          />
          <div className="mt-5">
            <Field
              label="Anything else to work around"
              hint="Used when you ask for shot ideas."
            >
              {(control) => (
                <GrowingText
                  {...control}
                  value={plan.limits}
                  maxLength={productionLimits.limits}
                  placeholder="Small room, noisy after six"
                  onChange={(event) => onPlan({ limits: event.target.value })}
                  className={textArea}
                />
              )}
            </Field>
          </div>
        </section>
        <section>
          <h2 className={`${sectionTitle} mb-1`}>Props to bring</h2>
          {props.length > 0 ? (
            <ul className="divide-y divide-white/10">
              {props.map(({ scene, number, shot }) => (
                <li
                  key={scene.id}
                  className="flex gap-4 py-2.5 text-sm leading-6"
                >
                  <span className="w-16 shrink-0 text-secondary">
                    Scene {number}
                  </span>
                  <span className="min-w-0 break-words text-primary">
                    {shot.props}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-6 text-secondary">
              Props you add to a scene are collected here.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
