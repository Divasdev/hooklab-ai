import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { kitLabels } from '../../data/production';
import type { ProductionContent } from '../../types/production';
import type { ScriptContent } from '../../types/scripts';
import {
  countFilmed,
  describeCamera,
  groupByPlace,
  isFilmed,
} from '../../utils/production';
import { partLabels, sceneSeconds, scriptTiming } from '../../utils/scripts';

/** The shooting notes on paper. On screen only while the browser prints. */
export function ShootingSheet({
  script,
  content,
  onDone,
}: {
  script: ScriptContent;
  content: ProductionContent;
  onDone: () => void;
}) {
  const { plan, progress } = content;
  const { seconds } = scriptTiming(script.scenes, script.seconds);
  const groups = groupByPlace(script.scenes, plan);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const finish = (): void => done.current();
    window.addEventListener('afterprint', finish);
    const timer = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
    };
  }, []);

  const box = (isTicked: boolean) => (
    <span className="print-box">{isTicked ? '✓' : ''}</span>
  );

  return createPortal(
    <article className="print-sheet">
      <h1>{script.title}</h1>
      <p>
        {script.platform}, about {Math.round(seconds)} s, {script.scenes.length}{' '}
        scenes, {countFilmed(progress, script.scenes)} filmed.
        {plan.kit.length > 0
          ? ` Kit: ${plan.kit.map((item) => kitLabels[item].toLocaleLowerCase()).join(', ')}.`
          : ''}
        {plan.limits.trim() ? ` ${plan.limits.trim()}` : ''}
      </p>
      {plan.checklist.length > 0 ? (
        <section>
          <h2>Before you film</h2>
          <ul>
            {plan.checklist.map(({ id, text }) => (
              <li key={id}>
                {box(progress.done[id] === true)} {text}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {groups.map(({ place, scenes }) => (
        <section key={place}>
          {groups.length > 1 || place ? (
            <h2>{place || 'No place yet'}</h2>
          ) : null}
          {scenes.map(({ scene, number, shot }) => (
            <div key={scene.id} className="print-scene">
              <h3>
                {box(isFilmed(progress, scene.id))} Scene {number},{' '}
                {partLabels[scene.part]} ({sceneSeconds(scene)} s)
              </h3>
              {scene.spoken.trim() ? <p>“{scene.spoken.trim()}”</p> : null}
              {(
                [
                  ['On screen', scene.onScreen],
                  ['Shot', scene.visual],
                  ['Camera', describeCamera(shot)],
                  ['Props', shot.props],
                  ['Note', shot.note],
                ] as const
              ).map(([label, text]) =>
                text.trim() ? (
                  <p key={label}>
                    <b>{label}:</b> {text}
                  </p>
                ) : null,
              )}
              {shot.broll.length > 0 ? (
                <ul>
                  {shot.broll.map(({ id, text }) => (
                    <li key={id}>
                      {box(progress.done[id] === true)} B-roll: {text}
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="print-takes">Takes:</p>
            </div>
          ))}
        </section>
      ))}
    </article>,
    document.body,
  );
}
