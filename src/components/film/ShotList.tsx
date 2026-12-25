import { ArrowRight } from 'lucide-react';

import { kitLabels } from '../../data/production';
import type { ProductionContent } from '../../types/production';
import type { Scene } from '../../types/scripts';
import {
  describeCamera,
  groupByPlace,
  isFilmed,
  takesOf,
} from '../../utils/production';
import { partLabels, sceneSeconds } from '../../utils/scripts';
import { missingKit } from '../../utils/shotKit';
import { plainIconButton } from '../styles';

/** What to film, in filming order: place by place, with a box to tick. */
export function ShotList({
  scenes,
  content,
  onFilmed,
  onToggle,
  onOpen,
}: {
  scenes: Scene[];
  content: ProductionContent;
  onFilmed: (sceneId: string, isDone: boolean) => void;
  onToggle: (id: string, isDone: boolean) => void;
  onOpen: (sceneId: string) => void;
}) {
  const { plan, progress } = content;
  const groups = groupByPlace(scenes, plan);
  const hasPlaces = groups.some(({ place }) => place);

  return (
    <div className="max-w-3xl">
      <p className="max-w-[65ch] text-sm leading-6 text-secondary">
        {hasPlaces
          ? 'Everything at one place comes together, so you set up once.'
          : 'Give scenes a place and they are listed together here, so you set up once.'}
        {plan.kit.length > 0
          ? ` You have: ${plan.kit.map((item) => kitLabels[item].toLocaleLowerCase()).join(', ')}.`
          : ''}
      </p>
      {groups.map(({ place, scenes: planned }) => (
        <section
          key={place}
          className="mt-7"
          aria-label={place || 'Without a place'}
        >
          {hasPlaces ? (
            <h2 className="font-display text-lg font-semibold text-primary">
              {place || 'No place yet'}
            </h2>
          ) : null}
          <ul className="mt-2 divide-y divide-white/10 border-y border-white/10">
            {planned.map(({ scene, number, shot }) => {
              const isDone = isFilmed(progress, scene.id);
              const takes = takesOf(progress, scene.id).length;
              return (
                <li key={scene.id} className="flex items-start gap-3 py-4">
                  <input
                    type="checkbox"
                    aria-label={`Scene ${number} is filmed`}
                    checked={isDone}
                    onChange={(event) =>
                      onFilmed(scene.id, event.target.checked)
                    }
                    className="my-0.5 h-6 w-6 shrink-0 accent-amber"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium leading-7 text-primary">
                      Scene {number}
                      <span className="ml-2 text-sm font-normal text-secondary">
                        {partLabels[scene.part]},{' '}
                        {Math.round(sceneSeconds(scene))} s
                        {takes > 0
                          ? `, ${takes} ${takes === 1 ? 'take' : 'takes'}`
                          : ''}
                      </span>
                    </p>
                    <p className="text-sm leading-6 text-primary">
                      {[describeCamera(shot), scene.visual.trim()]
                        .filter(Boolean)
                        .join('. ') || 'No shot decided yet'}
                    </p>
                    {scene.spoken.trim() ? (
                      <p className="mt-0.5 line-clamp-2 text-sm leading-6 text-secondary">
                        “{scene.spoken.trim()}”
                      </p>
                    ) : null}
                    {shot.props.trim() ? (
                      <p className="mt-0.5 text-sm leading-6 text-secondary">
                        Props: {shot.props}
                      </p>
                    ) : null}
                    {shot.note.trim() ? (
                      <p className="mt-0.5 whitespace-pre-wrap text-sm leading-6 text-secondary">
                        {shot.note}
                      </p>
                    ) : null}
                    {missingKit(shot, plan.kit).map((hint) => (
                      <p
                        key={hint}
                        className="mt-0.5 text-sm leading-6 text-amber"
                      >
                        {hint}
                      </p>
                    ))}
                    {shot.broll.length > 0 ? (
                      <ul aria-label={`B-roll of scene ${number}`}>
                        {shot.broll.map((item) => (
                          <li key={item.id}>
                            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-sm leading-6 text-secondary">
                              <input
                                type="checkbox"
                                checked={progress.done[item.id] === true}
                                onChange={(event) =>
                                  onToggle(item.id, event.target.checked)
                                }
                                className="mt-0.5 h-5 w-5 shrink-0 accent-amber"
                              />
                              <span
                                className={
                                  progress.done[item.id] ? 'line-through' : ''
                                }
                              >
                                B-roll: {item.text}
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    aria-label={`Open scene ${number}`}
                    onClick={() => onOpen(scene.id)}
                    className={`${plainIconButton} -my-1.5`}
                  >
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
