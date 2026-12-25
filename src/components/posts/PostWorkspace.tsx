import { Check } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';

import { scriptsPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import { usePageMeta } from '../../hooks/usePageMeta';
import { usePostSession } from '../../hooks/usePosts';
import { toStoredPosts } from '../../services/postService';
import type { PostMaterial } from '../../services/postApi';
import type { PostSource, PublishSet } from '../../types/publishing';
import type { Script } from '../../types/scripts';
import { publishContentOf, wordsOf } from '../../utils/publishing';
import { countOpen } from '../../utils/scripts';
import type { ScriptSession, SessionState } from '../../utils/scriptSession';
import { SaveProblem } from '../scripts/SaveProblem';
import { ScriptSteps } from '../scripts/ScriptSteps';
import { primaryButton, secondaryButton } from '../styles';
import { LoadPosts } from './LoadPosts';
import { PostDesk } from './PostDesk';

function ScriptPosts({
  script,
  source,
  set,
  active,
}: {
  script: Script;
  source: PostSource;
  set: PublishSet | null;
  active: boolean;
}) {
  const { title, language, scenes, brief } = script;
  const stored = useMemo(
    () =>
      set
        ? toStoredPosts(set)
        : {
            revision: 0,
            content: publishContentOf({
              title,
              language,
              transcript: '',
              versions: [],
            }),
          },
    [set, title, language],
  );
  const { session, state } = usePostSession(source, stored);
  const words = useMemo(() => wordsOf({ scenes }), [scenes]);
  const material: PostMaterial = {
    from: 'script',
    language,
    words,
    facts: brief.facts,
    cta: brief.cta,
  };
  return (
    <PostDesk
      source={source}
      name={title}
      material={material}
      canAsk={words.length > 0}
      session={session}
      state={state}
      active={active}
      mainPlatform={script.platform}
      script={script}
    />
  );
}

/** The post texts of one script. Its words are changed in the editor. */
export default function PostWorkspace({
  session,
  state,
  active,
  onKeepAsNew,
}: {
  session: ScriptSession;
  state: SessionState;
  active: boolean;
  onKeepAsNew: () => void;
}) {
  const { script } = state;
  const hasAccount = useAccountId() !== '';
  usePageMeta(active ? `Posting ${script.title} – HookLab.AI` : null, '/app');
  const scriptPath = scriptsPath(hasAccount, script.id);
  const open = countOpen(script.scenes);
  const source = useMemo<PostSource>(
    () => ({ kind: 'script', id: script.id }),
    [script.id],
  );

  return (
    <div>
      <ScriptSteps scriptId={script.id} step="post" />
      <h1 className="break-words font-display text-2xl font-semibold leading-tight tracking-[-0.01em] text-primary sm:text-[1.75rem]">
        {script.title}
      </h1>
      <SaveProblem
        state={state}
        onRetry={() => void session.flush()}
        onResolve={(keep) => void session.resolve(keep)}
        onKeepAsNew={onKeepAsNew}
      />
      <LoadPosts source={source}>
        {(set) =>
          !wordsOf(script) && !set ? (
            <div className="mt-4">
              <p className="max-w-[60ch] text-base leading-7 text-secondary">
                This script has no words yet, so there is nothing to write a
                post from.
              </p>
              <Link to={scriptPath} className={`${secondaryButton} mt-4`}>
                Write the script
              </Link>
            </div>
          ) : script.status === 'draft' && !set ? (
            <div className="mt-4 max-w-[60ch]">
              <p className="text-base leading-7 text-secondary">
                This script is still a draft. Once the words are settled, get
                titles, captions, short versions and slides from them here.
              </p>
              {open > 0 ? (
                <p className="mt-3 text-sm leading-6 text-amber">
                  {open === 1
                    ? '1 scene still needs a detail from you.'
                    : `${open} scenes still need a detail from you.`}
                </p>
              ) : null}
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    session.change((current) => ({
                      ...current,
                      status: 'approved',
                    }))
                  }
                  className={primaryButton}
                >
                  <Check size={16} aria-hidden="true" />
                  The words are final
                </button>
                <Link to={scriptPath} className={secondaryButton}>
                  Keep writing
                </Link>
              </div>
            </div>
          ) : (
            <ScriptPosts
              script={script}
              source={source}
              set={set}
              active={active}
            />
          )
        }
      </LoadPosts>
    </div>
  );
}
