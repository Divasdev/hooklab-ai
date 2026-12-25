import { Check } from 'lucide-react';
import { useEffect, useRef } from 'react';

import type { ProductionContent } from '../../types/production';
import type { Scene } from '../../types/scripts';
import { describeCamera, isFilmed, shotOf } from '../../utils/production';
import { partLabels, sceneSeconds } from '../../utils/scripts';
import { textClass, textStyle } from './frameText';
import { SceneFrame, type LocalMedia } from './SceneFrame';

/** The whole video as small pictures, in the order of the script. */
export function Storyboard({
  scenes,
  content,
  media,
  selected,
  onSelect,
}: {
  scenes: Scene[];
  content: ProductionContent;
  media: Record<string, LocalMedia>;
  selected: string;
  onSelect: (sceneId: string) => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  // Only sideways: the page itself must not jump while a preview plays.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !item) return;
    const left = item.offsetLeft - list.offsetLeft;
    if (
      left < list.scrollLeft ||
      left + item.offsetWidth > list.scrollLeft + list.clientWidth
    ) {
      list.scrollTo({ left: left - 24 });
    }
  }, [selected]);

  return (
    <ol
      ref={listRef}
      aria-label="Storyboard"
      className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3 pt-1"
    >
      {scenes.map((scene, index) => {
        const shot = shotOf(content.plan, scene.id);
        const isDone = isFilmed(content.progress, scene.id);
        const isSelected = scene.id === selected;
        const camera = describeCamera(shot);
        return (
          <li key={scene.id} className="w-[5.5rem] shrink-0">
            <button
              type="button"
              aria-current={isSelected}
              onClick={() => onSelect(scene.id)}
              className="group block w-full rounded-md text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              <SceneFrame
                size={shot.size}
                media={media[scene.id]}
                className={`rounded-md border transition-colors ${
                  isSelected
                    ? 'border-amber'
                    : 'border-white/15 group-hover:border-cyan/60'
                }`}
              >
                {scene.onScreen.trim() ? (
                  <span
                    aria-hidden="true"
                    className={textClass(shot.text.box)}
                    style={textStyle(shot.text)}
                  >
                    {scene.onScreen}
                  </span>
                ) : null}
                {isDone ? (
                  <span className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-cyan text-bg">
                    <Check size={13} strokeWidth={3} aria-hidden="true" />
                  </span>
                ) : null}
              </SceneFrame>
              <span
                className={`mt-1.5 flex justify-between text-xs tabular-nums leading-5 ${isSelected ? 'font-semibold text-amber' : 'text-secondary'}`}
              >
                <span className="sr-only">
                  {`Scene ${index + 1}, ${partLabels[scene.part]}${isDone ? ', filmed' : ''},`}
                </span>
                <span aria-hidden="true">{index + 1}</span>
                <span>{Math.round(sceneSeconds(scene))} s</span>
              </span>
              <span className="line-clamp-2 block text-xs leading-4 text-secondary">
                {camera || 'No shot yet'}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
