import {
  Check,
  Copy,
  Download,
  FileText,
  LoaderCircle,
  MoreHorizontal,
  WandSparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';

import { postPath, scriptsPath, transcriptPath } from '../../config/routes';
import { pieceNames, suggestedTags } from '../../data/publishing';
import { useAccount } from '../../hooks/useAccount';
import { useAccountId } from '../../hooks/useAccountData';
import { useLocalStore } from '../../hooks/useLocalStore';
import { useScriptActions } from '../../hooks/useScripts';
import { cloudMessage } from '../../services/cloud';
import {
  writePiece,
  writePosts,
  type PostMaterial,
} from '../../services/postApi';
import type { PlanEntry } from '../../types/calendar';
import { platforms, type Platform } from '../../types/hooks';
import {
  postLimits,
  postPieces,
  type PostPiece,
  type PostSource,
  type PostVersion,
  type PublishContent,
} from '../../types/publishing';
import type { Script } from '../../types/scripts';
import { remaining } from '../../utils/account';
import { copyToClipboard } from '../../utils/clipboard';
import type {
  DocumentSession,
  DocumentState,
} from '../../utils/documentSession';
import { downloadTextFile } from '../../utils/export';
import { createId } from '../../utils/localStore';
import {
  dropDrafts,
  isWelcome,
  postDraftsStore,
  postJobs,
  runPostJob,
} from '../../utils/postDrafts';
import {
  captionToPaste,
  changeVersion,
  hasPiece,
  hasText,
  keepPieces,
  lengthFor,
  markOf,
  newPostVersion,
  openPostNumbers,
  outdatedPieces,
  piecesOf,
  pieceText,
  placeDraft,
  postsToMarkdown,
  readTags,
  restorePiece,
  scriptFromPost,
  sourceKey,
  versionOf,
  type WaitingDraft,
} from '../../utils/publishing';
import { fileNameFor, wordCount } from '../../utils/scripts';
import { estimateSpeakSeconds } from '../../utils/speakTime';
import { showToast } from '../../utils/toast';
import { ItemList } from '../film/ItemList';
import { Notice } from '../Notice';
import {
  iconButton,
  plainIconButton,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textArea,
} from '../styles';
import { GrowingText } from '../ui/GrowingText';
import { Menu } from '../ui/Menu';
import { TagInput } from '../ui/TagInput';
import { PieceSection } from './PieceSection';
import { PostedPanel } from './PostedPanel';
import { SlideList } from './SlideList';

const useJobs = () => useSyncExternalStore(postJobs.subscribe, postJobs.get);

/** How much of what the app allows is used, and by how much it is too much. */
function Length({
  platform,
  what,
  text,
}: {
  platform: Platform;
  what: 'title' | 'caption';
  text: string;
}) {
  const used = lengthFor(platform, what, text);
  if (!used || used.length === 0) return null;
  const over = used.length - used.max;
  return (
    <p
      className={`mt-1.5 text-xs leading-5 tabular-nums ${over > 0 ? 'text-amber' : 'text-secondary'}`}
    >
      {over > 0
        ? `${over} more than ${platform} takes (${used.max}).`
        : `${used.length} of ${used.max} characters`}
      {used.inBytes && used.length > text.length
        ? ' YouTube counts some letters more than once.'
        : ''}
    </p>
  );
}

interface PostDeskProps {
  source: PostSource;
  /** What it is called in files and messages. */
  name: string;
  material: PostMaterial;
  /** The words are ready to write from. */
  canAsk: boolean;
  session: DocumentSession<PublishContent>;
  state: DocumentState<PublishContent>;
  /** False while another page is showing. */
  active: boolean;
  /** What the video was made for, shown first. */
  mainPlatform?: Platform;
  script?: Script;
  onGone?: () => void;
}

/** The texts for each platform, a checklist, and whether it is online. */
export function PostDesk({
  source,
  name,
  material,
  canAsk,
  session,
  state,
  active,
  mainPlatform = platforms[0],
  script,
  onGone,
}: PostDeskProps) {
  const navigate = useNavigate();
  const hasAccount = useAccountId() !== '';
  const { status: account } = useAccount();
  const { create } = useScriptActions();
  const jobs = useJobs();
  const drafts = useLocalStore(postDraftsStore);
  const { content, status } = state;
  const key = sourceKey(source);
  // Where something waits for an answer, then where there is something to read.
  const [platform, setPlatform] = useState<Platform>(
    () =>
      drafts.find((draft) => draft.source === key)?.platform ??
      [mainPlatform, ...platforms].find((id) =>
        hasText(versionOf(content, id)),
      ) ??
      mainPlatform,
  );
  const { words } = material;
  const own = versionOf(content, platform);
  const version = own ?? newPostVersion(platform);

  const showing = useRef(active);
  showing.current = active;
  useEffect(
    () => () => {
      showing.current = false;
    },
    [],
  );

  const change = (apply: (version: PostVersion) => PostVersion): void =>
    session.change((now) => changeVersion(now, platform, apply));
  const edit = (fields: Partial<PostVersion>): void =>
    change((now) => ({ ...now, ...fields }));

  // A reply fills what is empty by itself. Next to the creator's own text it
  // waits, whatever was typed while it was being written.
  useEffect(() => {
    const welcome = drafts.filter(
      (draft) =>
        draft.source === key && isWelcome(session.getState().content, draft),
    );
    if (welcome.length === 0) return;
    session.change((now) =>
      welcome.reduce(
        (result, draft) =>
          changeVersion(result, draft.platform, (item) =>
            placeDraft(item, draft),
          ),
        now,
      ),
    );
    dropDrafts(welcome.map(({ id }) => id));
  }, [drafts, key, session]);

  const waiting = drafts.filter(
    (draft) => draft.source === key && draft.platform === platform,
  );
  const accept = (chosen: WaitingDraft[]): void => {
    const before = version;
    change((now) => chosen.reduce(placeDraft, now));
    dropDrafts(chosen.map(({ id }) => id));
    showToast(chosen.length === 1 ? 'Replaced.' : 'All replaced.', {
      action: {
        label: 'Undo',
        run: () =>
          change((now) =>
            chosen.reduce(
              (result, { piece }) => restorePiece(result, before, piece),
              now,
            ),
          ),
      },
    });
  };

  const tell = (outcome: Awaited<ReturnType<typeof runPostJob>>): void => {
    if (showing.current || outcome === 'dropped') return;
    showToast(
      outcome === 'written'
        ? `The post texts for “${name}” are written.`
        : "The post texts couldn't be written.",
      {
        ...(outcome === 'written' ? {} : { tone: 'problem' }),
        action: {
          label: 'Open',
          run: () =>
            void navigate(
              source.kind === 'script'
                ? postPath(hasAccount, source.id)
                : transcriptPath(hasAccount, source.id),
            ),
        },
      },
    );
  };
  const askAll = (wanted: Platform[]): void =>
    void runPostJob(key, async () => {
      const madeFrom = markOf(words);
      const posts = await writePosts(material, wanted);
      return posts.flatMap((post) =>
        piecesOf(post).map((part) => ({
          source: key,
          platform: post.platform,
          madeFrom,
          ...part,
        })),
      );
    }).then(tell);
  const pieceKey = (piece: PostPiece): string => `${key}|${platform}|${piece}`;
  const askPiece = (piece: PostPiece, instruction: string): void =>
    void runPostJob(pieceKey(piece), async () => {
      const draft = await writePiece(material, platform, piece, {
        now: pieceText(version, piece),
        instruction,
      });
      return [{ source: key, platform, piece, madeFrom: markOf(words), draft }];
    }).then(tell);

  const all = jobs.get(key);
  const isWriting = all?.state === 'asking';
  const setsLeft = remaining(account, 'expand');
  const rewritesLeft = remaining(account, 'rewrite');
  const outdated = outdatedPieces(version, words);
  const isBlankSlate = !hasText(own) && waiting.length === 0;
  const missing = platforms.filter((id) => !hasText(versionOf(content, id)));

  // The notice above says it when it goes for everything.
  const isMixed =
    outdated.length <
    postPieces.filter((piece) => hasPiece(version, piece)).length;
  const section = (piece: PostPiece) => ({
    ...pieceNames(platform, piece),
    copyText: pieceText(version, piece),
    isEmpty: !hasPiece(version, piece),
    numbers: openPostNumbers(version, piece),
    hasBlank: /_{2,}/.test(pieceText(version, piece)),
    isOutdated: isMixed && waiting.length === 0 && outdated.includes(piece),
    waiting: waiting.find((draft) => draft.piece === piece),
    isOneOfMany: waiting.length > 1,
    job: jobs.get(pieceKey(piece)),
    canAsk: canAsk && !isWriting,
    left: rewritesLeft,
    onAsk: (instruction: string) => askPiece(piece, instruction),
    onDismiss: () => postJobs.dismiss(pieceKey(piece)),
    onAccept: () => accept(waiting.filter((draft) => draft.piece === piece)),
    onDiscard: () =>
      dropDrafts(
        waiting.filter((draft) => draft.piece === piece).map(({ id }) => id),
      ),
    onNumbersRight: () =>
      change((now) => {
        const right = openPostNumbers(now, piece);
        return {
          ...now,
          checkNumbers: now.checkNumbers.filter(
            (number) => !right.includes(number),
          ),
        };
      }),
  });

  const download = (versions: PostVersion[]): void =>
    downloadTextFile(
      fileNameFor(
        versions.length === 1 ? `${name} ${versions[0].id}` : `${name} posts`,
        'md',
      ),
      postsToMarkdown(name, versions),
      'text/markdown;charset=utf-8',
    );
  const written = content.versions.filter(hasText);

  const makeScript = (): void =>
    create.mutate(scriptFromPost(source, content, version, script), {
      onSuccess: ({ id }) => {
        if (!showing.current) return;
        void navigate(scriptsPath(hasAccount, id));
      },
      onError: (error) => showToast(cloudMessage(error), { tone: 'problem' }),
    });

  const saveLabel =
    status === 'saved'
      ? hasAccount
        ? 'Saved'
        : 'Saved in this browser'
      : status === 'failed'
        ? 'Not saved'
        : 'Saving…';
  const setsNote =
    setsLeft === 0
      ? "You've used today's scripts and outlines. You can still write everything below yourself."
      : `This counts as one script${setsLeft === null ? '' : `, ${setsLeft} left today`}.`;

  return (
    <div className="mt-1">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="flex flex-wrap gap-x-3 text-sm leading-6 text-secondary">
          <span className="tabular-nums">
            From {wordCount(words)} words, in {material.language}
          </span>
          <span
            role="status"
            className={status === 'failed' ? 'text-amber' : ''}
          >
            {saveLabel}
          </span>
        </p>
        {written.length > 0 ? (
          <Menu
            label="Export and more"
            buttonClassName={iconButton}
            items={[
              hasText(own) && {
                label: `Copy all for ${platform}`,
                Icon: Copy,
                onSelect: () =>
                  void copyToClipboard(postsToMarkdown(name, [version])).then(
                    (done) =>
                      showToast(
                        done ? 'Copied.' : "Copying didn't work here.",
                        done ? undefined : { tone: 'problem' },
                      ),
                  ),
              },
              hasText(own) && {
                label: `Download ${platform}`,
                Icon: Download,
                onSelect: () => download([version]),
              },
              written.length > 1 && {
                label: 'Download all platforms',
                Icon: Download,
                onSelect: () => download(written),
              },
              hasText(own) &&
                canAsk &&
                !isWriting &&
                setsLeft !== 0 && {
                  label: `Write all of ${platform} again`,
                  Icon: WandSparkles,
                  onSelect: () => askAll([platform]),
                },
            ]}
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </Menu>
        ) : null}
      </div>

      {state.problem ? (
        <div className="mt-4">
          <Notice
            action={
              state.gone ? (
                onGone ? (
                  <button
                    type="button"
                    onClick={onGone}
                    className={secondaryButton}
                  >
                    Keep it as a new one
                  </button>
                ) : null
              ) : (
                <button
                  type="button"
                  onClick={() => void session.flush()}
                  className={secondaryButton}
                >
                  Try again
                </button>
              )
            }
          >
            {state.gone
              ? 'This was deleted somewhere else. Your texts are still here.'
              : state.problem}
            {!state.gone && !state.atRisk
              ? ' Your changes are kept in this browser meanwhile.'
              : ''}
            {state.atRisk ? ' Copy them before you close this page.' : ''}
          </Notice>
        </div>
      ) : null}

      <div
        role="group"
        aria-label="Platform"
        className="mt-4 flex gap-1 overflow-x-auto border-b border-white/10"
      >
        {platforms.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === platform}
            onClick={() => setPlatform(id)}
            className="-mb-px inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-medium text-secondary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber aria-pressed:border-amber aria-pressed:text-primary"
          >
            {id}
            {versionOf(content, id)?.posted ? (
              <>
                <Check size={14} aria-hidden="true" className="text-cyan" />
                <span className="sr-only">, posted</span>
              </>
            ) : null}
            {id !== platform &&
            drafts.some(
              (draft) => draft.source === key && draft.platform === id,
            ) ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-amber"
                />
                <span className="sr-only">, new text waits</span>
              </>
            ) : null}
          </button>
        ))}
      </div>

      <div aria-live="polite">
        {isWriting ? (
          <p className="mt-5 flex items-center gap-2 text-sm leading-6 text-secondary">
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="animate-spin"
            />
            Writing the post texts. You can go on working meanwhile.
          </p>
        ) : null}
      </div>
      {all?.state === 'failed' ? (
        <div className="mt-5">
          <Notice
            action={
              <button
                type="button"
                onClick={() => postJobs.dismiss(key)}
                className={quietButton}
              >
                Dismiss
              </button>
            }
          >
            {all.message}
          </Notice>
        </div>
      ) : null}
      {isBlankSlate && !isWriting ? (
        <div className="mt-5">
          <p className="max-w-[65ch] text-base leading-7 text-secondary">
            Get a title, a caption, a short version and slides that fit each
            platform, written from your words. Or fill them in yourself below.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {missing.length > 1 ? (
              <button
                type="button"
                disabled={!canAsk || setsLeft === 0}
                onClick={() => askAll(missing)}
                className={primaryButton}
              >
                <WandSparkles size={16} aria-hidden="true" />
                {missing.length === platforms.length
                  ? 'Write for all platforms'
                  : `Write for ${missing.join(' and ')}`}
              </button>
            ) : null}
            <button
              type="button"
              disabled={!canAsk || setsLeft === 0}
              onClick={() => askAll([platform])}
              className={missing.length > 1 ? secondaryButton : primaryButton}
            >
              {missing.length > 1 ? null : (
                <WandSparkles size={16} aria-hidden="true" />
              )}
              Only {platform}
            </button>
          </div>
          <p className="mt-2 text-xs leading-5 text-secondary">{setsNote}</p>
        </div>
      ) : null}
      {waiting.length > 1 ? (
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p role="status" className="text-sm leading-6 text-primary">
            New texts are ready, each one under yours.
          </p>
          <button
            type="button"
            onClick={() => accept(waiting)}
            className={primaryButton}
          >
            Use all of them
          </button>
          <button
            type="button"
            onClick={() => dropDrafts(waiting.map(({ id }) => id))}
            className={quietButton}
          >
            Keep all of mine
          </button>
        </div>
      ) : null}
      {outdated.length > 0 && waiting.length === 0 && !isWriting ? (
        <div className="mt-5">
          <Notice
            action={
              <span className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!canAsk || setsLeft === 0}
                  onClick={() => askAll([platform])}
                  className={secondaryButton}
                >
                  Write new ones
                </button>
                <button
                  type="button"
                  onClick={() =>
                    change((now) => keepPieces(now, outdated, words))
                  }
                  className={quietButton}
                >
                  They still fit
                </button>
              </span>
            }
          >
            The {source.kind} changed since these texts were written.
          </Notice>
        </div>
      ) : null}

      <div className="mt-7 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 max-w-3xl space-y-10">
          <PieceSection key={`${platform}-titles`} {...section('titles')}>
            <GrowingText
              aria-label={pieceNames(platform, 'titles').label}
              value={version.title}
              maxLength={postLimits.postTitle}
              onChange={(event) =>
                edit({ title: event.target.value.replace(/\s*\n\s*/g, ' ') })
              }
              className={`${textArea} !text-base`}
            />
            <Length platform={platform} what="title" text={version.title} />
            {version.titles.length > 0 ? (
              <ul aria-label="Other titles" className="mt-2">
                {version.titles.map((title, index) => (
                  <li
                    key={`${index} ${title}`}
                    className="flex items-start gap-1"
                  >
                    <span className="min-w-0 flex-1 break-words py-2.5 text-sm leading-6 text-secondary">
                      {title}
                    </span>
                    <button
                      type="button"
                      aria-label={`Use “${title}”`}
                      onClick={() =>
                        // They change places, so nothing is lost.
                        edit({
                          title,
                          titles: version.titles.flatMap((item, at) =>
                            at !== index
                              ? item
                              : version.title.trim()
                                ? version.title
                                : [],
                          ),
                        })
                      }
                      className={quietButton}
                    >
                      Use
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove “${title}”`}
                      onClick={() =>
                        edit({
                          titles: version.titles.filter(
                            (_, at) => at !== index,
                          ),
                        })
                      }
                      className={plainIconButton}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </PieceSection>

          <PieceSection key={`${platform}-caption`} {...section('caption')}>
            <GrowingText
              aria-label={pieceNames(platform, 'caption').label}
              value={version.caption}
              maxLength={postLimits.caption}
              onChange={(event) => edit({ caption: event.target.value })}
              className={`${textArea} min-h-28 !text-base`}
            />
            <Length
              platform={platform}
              what="caption"
              text={captionToPaste(version)}
            />
            <div className="mt-4">
              <TagInput
                label="Hashtags"
                hint={
                  version.tags.length > suggestedTags
                    ? 'A few that name the subject are enough. Some apps refuse a long list.'
                    : 'They are copied together with the text.'
                }
                values={version.tags.map((tag) => `#${tag}`)}
                max={postLimits.tags}
                maxLength={postLimits.tag}
                onChange={(tags) =>
                  edit({ tags: readTags(tags).slice(0, postLimits.tags) })
                }
              />
            </div>
          </PieceSection>

          <PieceSection key={`${platform}-script`} {...section('script')}>
            <GrowingText
              aria-label={`Short script for ${platform}`}
              placeholder="Only the words you say. An empty line starts a new scene."
              value={version.script}
              maxLength={postLimits.script}
              onChange={(event) => edit({ script: event.target.value })}
              className={`${textArea} min-h-28 !text-base !leading-7`}
            />
            {version.script.trim() ? (
              <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
                <p className="text-xs leading-5 text-secondary">
                  About {Math.round(estimateSpeakSeconds(version.script))} s
                  when read out loud
                </p>
                <button
                  type="button"
                  disabled={create.isPending}
                  onClick={makeScript}
                  className={`${quietButton} -mx-2`}
                >
                  <FileText size={16} aria-hidden="true" />
                  Make it a script to film
                </button>
              </div>
            ) : null}
          </PieceSection>

          <PieceSection key={`${platform}-slides`} {...section('slides')}>
            <SlideList
              slides={version.slides}
              onChange={(apply) =>
                change((now) => ({ ...now, slides: apply(now.slides) }))
              }
            />
          </PieceSection>
        </div>

        <aside
          aria-label={`Posting on ${platform}`}
          className="min-w-0 space-y-9"
        >
          <section>
            <h2 className={`${sectionTitle} mb-1`}>Before you post</h2>
            <ItemList
              label="Checklist"
              addLabel="Something to check"
              items={version.checklist}
              done={Object.fromEntries(
                version.checklist.flatMap(({ id, done }) =>
                  done ? [[id, true as const]] : [],
                ),
              )}
              max={postLimits.checklist}
              onAdd={(text) =>
                change((now) => ({
                  ...now,
                  checklist: [
                    ...now.checklist,
                    {
                      id: createId(),
                      text: text.trim().slice(0, postLimits.checkText),
                      done: false,
                    },
                  ],
                }))
              }
              onToggle={(id, done) =>
                change((now) => ({
                  ...now,
                  checklist: now.checklist.map((item) =>
                    item.id === id ? { ...item, done } : item,
                  ),
                }))
              }
              onRemove={({ id }) =>
                change((now) => ({
                  ...now,
                  checklist: now.checklist.filter((item) => item.id !== id),
                }))
              }
            />
          </section>
          <section>
            <h2 className={`${sectionTitle} mb-2`}>Posted</h2>
            <PostedPanel
              key={platform}
              version={version}
              source={source}
              planFields={planFieldsOf(name, platform, script)}
              onChange={(posted) => edit({ posted })}
            />
          </section>
        </aside>
      </div>
    </div>
  );
}

const planFieldsOf = (
  title: string,
  platform: Platform,
  script: Script | undefined,
): Partial<PlanEntry> & { title: string } => ({
  title,
  platform,
  ...(script
    ? {
        scriptId: script.id,
        projectId: script.projectId,
        purpose: script.brief.goal,
      }
    : {}),
});
