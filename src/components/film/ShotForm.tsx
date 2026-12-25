import { Check, ScrollText, WandSparkles } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router-dom';

import {
  cameraMoveLabels,
  shotAngleLabels,
  shotSizeLabels,
} from '../../data/production';
import {
  cameraMoves,
  productionLimits,
  shotAngles,
  shotSizes,
  type KitItem,
  type ListItem,
  type ProductionProgress,
  type Shot,
  type ShotIdea,
  type Take,
} from '../../types/production';
import type { Scene } from '../../types/scripts';
import { describeCamera, takesOf } from '../../utils/production';
import { partLabels, sceneSeconds } from '../../utils/scripts';
import { missingKit } from '../../utils/shotKit';
import {
  accentButton,
  field,
  quietButton,
  sectionTitle,
  textArea,
  textLink,
} from '../styles';
import { Field } from '../ui/Field';
import { GrowingText } from '../ui/GrowingText';
import { SelectField } from '../ui/SelectField';
import { ItemList } from './ItemList';
import { TakeList } from './TakeList';

export interface SceneChanges {
  shot: (change: Partial<Shot>) => void;
  addBroll: (text: string) => void;
  removeBroll: (item: ListItem) => void;
  toggle: (id: string, isDone: boolean) => void;
  addTake: () => void;
  changeTake: (
    id: string,
    change: Partial<Pick<Take, 'good' | 'note'>>,
  ) => void;
  removeTake: (take: Take) => void;
  useIdea: () => void;
  dropIdea: () => void;
}

/** Everything about filming one scene. */
export function ShotForm({
  scene,
  number,
  shot,
  progress,
  kit,
  places,
  idea,
  scriptPath,
  onRead,
  change,
}: {
  scene: Scene;
  number: number;
  shot: Shot;
  progress: ProductionProgress;
  kit: KitItem[];
  /** Places named for other scenes, so the same one is spelled the same. */
  places: string[];
  idea: ShotIdea | undefined;
  scriptPath: string;
  onRead: () => void;
  change: SceneChanges;
}) {
  const listId = useId();
  const hints = missingKit(shot, kit);

  return (
    <section
      aria-label={`Scene ${number}`}
      className="min-w-0 max-w-2xl space-y-7"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className={sectionTitle}>
            Scene {number}{' '}
            <span className="font-body text-sm font-normal text-secondary">
              {partLabels[scene.part]}, about {sceneSeconds(scene)} s
            </span>
          </h2>
          <button type="button" onClick={onRead} className={quietButton}>
            <ScrollText size={16} aria-hidden="true" />
            Read this scene
          </button>
        </div>
        <p className="mt-1 whitespace-pre-wrap break-words text-base leading-7 text-primary">
          {scene.spoken.trim() || 'Nothing is said in this scene.'}
        </p>
        <p className="mt-1.5 text-sm leading-6 text-secondary">
          {scene.visual.trim() ? `${scene.visual.trim()} ` : ''}
          <Link to={scriptPath} className={textLink}>
            Change the script
          </Link>
        </p>
      </div>

      {idea ? (
        <div className="rounded-lg border border-cyan/40 bg-cyan/5 p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-primary">
            <WandSparkles size={16} aria-hidden="true" className="text-cyan" />
            Suggested for this scene
          </h3>
          <dl className="mt-2 space-y-1 text-sm leading-6 text-secondary">
            <div>
              <dt className="inline font-medium text-primary">Camera: </dt>
              <dd className="inline">{describeCamera(idea)}</dd>
            </div>
            {idea.props ? (
              <div>
                <dt className="inline font-medium text-primary">Props: </dt>
                <dd className="inline">{idea.props}</dd>
              </div>
            ) : null}
            {idea.broll.length > 0 ? (
              <div>
                <dt className="font-medium text-primary">B-roll:</dt>
                {idea.broll.map((text) => (
                  <dd key={text}>{text}</dd>
                ))}
              </div>
            ) : null}
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={change.useIdea}
              className={accentButton}
            >
              <Check size={16} aria-hidden="true" />
              Add to this scene
            </button>
            <button
              type="button"
              onClick={change.dropIdea}
              className={quietButton}
            >
              No thanks
            </button>
          </div>
        </div>
      ) : null}

      <div>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Shot"
            value={shot.size}
            options={shotSizes}
            emptyLabel="Not decided"
            formatValue={(size) => shotSizeLabels[size]}
            onChange={(size) => change.shot({ size })}
          />
          <SelectField
            label="Camera height"
            value={shot.angle}
            options={shotAngles}
            emptyLabel="Not decided"
            formatValue={(angle) => shotAngleLabels[angle]}
            onChange={(angle) => change.shot({ angle })}
          />
          <SelectField
            label="Movement"
            value={shot.move}
            options={cameraMoves}
            emptyLabel="Not decided"
            formatValue={(move) => cameraMoveLabels[move]}
            onChange={(move) => change.shot({ move })}
          />
        </div>
        {hints.map((hint) => (
          <p key={hint} className="mt-2 text-sm leading-6 text-amber">
            {hint}
          </p>
        ))}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Place" hint="Scenes at one place are listed together.">
            {(control) => (
              <>
                <input
                  {...control}
                  type="text"
                  list={listId}
                  value={shot.place}
                  maxLength={productionLimits.place}
                  onChange={(event) =>
                    change.shot({ place: event.target.value })
                  }
                  className={field}
                />
                <datalist id={listId}>
                  {places.map((place) => (
                    <option key={place} value={place} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Props">
            {(control) => (
              <input
                {...control}
                type="text"
                value={shot.props}
                maxLength={productionLimits.props}
                onChange={(event) => change.shot({ props: event.target.value })}
                className={field}
              />
            )}
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Notes">
            {(control) => (
              <GrowingText
                {...control}
                value={shot.note}
                maxLength={productionLimits.note}
                placeholder="Where to stand, what to remember"
                onChange={(event) => change.shot({ note: event.target.value })}
                className={`${textArea} min-h-20`}
              />
            )}
          </Field>
        </div>
      </div>

      <div>
        <h3 className="mb-1 text-base font-semibold text-primary">B-roll</h3>
        <p className="mb-2 text-sm leading-6 text-secondary">
          Extra clips to cut in while you talk.
        </p>
        <ItemList
          label={`B-roll of scene ${number}`}
          addLabel="A clip to film"
          items={shot.broll}
          done={progress.done}
          max={productionLimits.broll}
          onAdd={change.addBroll}
          onToggle={change.toggle}
          onRemove={change.removeBroll}
        />
      </div>

      <div>
        <h3 className="mb-2 text-base font-semibold text-primary">Takes</h3>
        <TakeList
          number={number}
          takes={takesOf(progress, scene.id)}
          isFull={progress.takes.length >= productionLimits.takes}
          onAdd={change.addTake}
          onChange={change.changeTake}
          onRemove={change.removeTake}
        />
      </div>
    </section>
  );
}
