import type { ReviewedText } from '../../types/teams';
import { partLabels } from '../../utils/scripts';

/** The words of a script to read, not to edit. */
export function SceneTexts({ scenes }: Pick<ReviewedText, 'scenes'>) {
  if (
    scenes.every(
      ({ spoken, onScreen, visual }) => !spoken && !onScreen && !visual,
    )
  ) {
    return (
      <p className="text-sm leading-6 text-secondary">
        Nothing is written here yet.
      </p>
    );
  }
  return (
    <ol className="max-w-[68ch] space-y-6">
      {scenes.map((scene, index) => (
        <li key={scene.id}>
          <p className="text-sm font-medium text-secondary">
            {index + 1}. {partLabels[scene.part]}
          </p>
          {scene.spoken ? (
            <p className="mt-1 whitespace-pre-wrap break-words text-base leading-7 text-primary">
              {scene.spoken}
            </p>
          ) : null}
          {scene.onScreen ? (
            <p className="mt-1 break-words text-sm leading-6 text-secondary">
              On screen: <span className="text-primary">{scene.onScreen}</span>
            </p>
          ) : null}
          {scene.visual ? (
            <p className="mt-1 break-words text-sm leading-6 text-secondary">
              Shot: <span className="text-primary">{scene.visual}</span>
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
