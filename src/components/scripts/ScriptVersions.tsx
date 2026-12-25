import { useState } from 'react';

import { versionLabels } from '../../data/scripts';
import { useScriptVersions } from '../../hooks/useScripts';
import { cloudMessage } from '../../services/cloud';
import type { ScriptVersion } from '../../types/scripts';
import { describeTime } from '../../utils/projects';
import { scriptTiming, toPlainText } from '../../utils/scripts';
import { Notice } from '../Notice';
import { quietButton, secondaryButton } from '../styles';
import { SkeletonRows } from '../ui/Skeleton';

interface ScriptVersionsProps {
  scriptId: string;
  onKeep: () => Promise<boolean>;
  onRestore: (version: ScriptVersion) => Promise<boolean>;
}

/** Texts the script had before, each of which can be brought back. */
export function ScriptVersions({
  scriptId,
  onKeep,
  onRestore,
}: ScriptVersionsProps) {
  const { data, error, isPending, refetch } = useScriptVersions(scriptId, true);
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<boolean>): Promise<void> => {
    if (busy) return;
    setBusy(true);
    if (await work()) setShown(null);
    setBusy(false);
  };

  return (
    <div>
      {isPending ? (
        <SkeletonRows label="Loading earlier versions" rows={2} />
      ) : !data ? (
        <Notice
          action={
            <button
              type="button"
              onClick={() => void refetch()}
              className={quietButton}
            >
              Try again
            </button>
          }
        >
          {cloudMessage(error)}
        </Notice>
      ) : data.length === 0 ? (
        <p className="text-sm leading-6 text-secondary">
          Before the AI replaces anything, your text is kept here.
        </p>
      ) : (
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {data.map((version) => {
            const { content } = version;
            const isShown = shown === version.id;
            const { seconds } = scriptTiming(content.scenes, content.seconds);
            return (
              <li key={version.id} className="py-1.5">
                <button
                  type="button"
                  aria-expanded={isShown}
                  onClick={() => setShown(isShown ? null : version.id)}
                  className="min-h-11 w-full rounded-sm py-1 text-left text-sm leading-5 transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  <span className="block text-primary">
                    {versionLabels[version.reason]}
                  </span>
                  <span className="block text-xs text-secondary">
                    {describeTime(version.createdAt)}, {content.scenes.length}{' '}
                    {content.scenes.length === 1 ? 'scene' : 'scenes'}, about{' '}
                    {Math.round(seconds)} s
                  </span>
                </button>
                {isShown ? (
                  <div className="pb-3 pt-1">
                    <pre
                      tabIndex={0}
                      aria-label="Text of this version"
                      className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-bg/60 p-3 font-body text-sm leading-6 text-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
                    >
                      {toPlainText(content)}
                    </pre>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void run(() => onRestore(version))}
                      className={`${secondaryButton} mt-3`}
                    >
                      Restore this version
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void run(onKeep)}
        className={`${quietButton} -mx-2 mt-1`}
      >
        Keep a copy of the text as it is now
      </button>
    </div>
  );
}
