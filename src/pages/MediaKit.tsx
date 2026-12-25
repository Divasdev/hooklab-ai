import { ArrowLeft, Download, FileText, Plus, Printer, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { KitPrint, KitSheet } from '../components/deals/KitSheet';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import {
  field,
  plainIconButton,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textArea,
} from '../components/styles';
import { DayInput } from '../components/ui/DayInput';
import { Field } from '../components/ui/Field';
import { SkeletonRows } from '../components/ui/Skeleton';
import { TagInput } from '../components/ui/TagInput';
import { dealsPath } from '../config/routes';
import { useDna } from '../hooks/useAccountData';
import { useAuth } from '../hooks/useAuth';
import { useDealWorkspace } from '../hooks/useDealWorkspace';
import { useMediaKit, useMediaKitSession } from '../hooks/useDeals';
import { cloudMessage } from '../services/cloud';
import {
  kitLimits,
  type KitListName,
  type KitNumber,
  type KitPost,
  type KitTextName,
  type MediaKit,
} from '../types/mediaKit';
import type { Stored } from '../utils/documentSession';
import { downloadTextFile } from '../utils/export';
import { createId } from '../utils/localStore';
import {
  dropEmptyTicks,
  hasContent,
  isNumberReady,
  isPostReady,
  isWebLink,
  kitFromDna,
  kitHtml,
  kitPage,
  kitText,
} from '../utils/mediaKit';

/** The tick that lets one thing out. */
function Approve({
  label,
  checked,
  disabled = false,
  why,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  /** What is missing while it can't be ticked. */
  why?: string;
  onChange: (approved: boolean) => void;
}) {
  const shown = disabled && why ? why : 'Show this to brands';
  return (
    <label
      className={`flex min-h-11 items-center gap-3 text-sm leading-6 ${
        disabled ? 'text-secondary' : 'cursor-pointer text-primary'
      }`}
    >
      <input
        type="checkbox"
        aria-label={`${shown} (${label})`}
        checked={checked && !disabled}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 shrink-0 accent-amber"
      />
      {shown}
    </label>
  );
}

function KitEditor({
  stored,
  canEdit,
}: {
  stored: Stored<MediaKit>;
  canEdit: boolean;
}) {
  const { session, state } = useMediaKitSession(stored);
  const kit = state.content;
  const page = useMemo(() => kitPage(kit), [kit]);
  const [printing, setPrinting] = useState(false);
  const isReady = hasContent(kit);

  const change = (apply: (now: MediaKit) => MediaKit): void =>
    session.change((now) => dropEmptyTicks(apply(now)));
  const setText = (name: KitTextName, text: string): void =>
    change((now) => ({ ...now, [name]: { ...now[name], text } }));
  const approve = (name: KitTextName | KitListName, approved: boolean): void =>
    change((now) => ({ ...now, [name]: { ...now[name], approved } }));
  const setItems = (name: KitListName, items: string[]): void =>
    change((now) => ({ ...now, [name]: { ...now[name], items } }));
  const changeNumber = (id: string, fields: Partial<KitNumber>): void =>
    change((now) => ({
      ...now,
      numbers: now.numbers.map((item) =>
        item.id === id ? { ...item, ...fields } : item,
      ),
    }));
  const changePost = (id: string, fields: Partial<KitPost>): void =>
    change((now) => ({
      ...now,
      posts: now.posts.map((item) =>
        item.id === id ? { ...item, ...fields } : item,
      ),
    }));

  const text = (
    name: KitTextName,
    label: string,
    hint: string | undefined,
    rows: number,
  ): ReactNode => (
    <div>
      <Field
        label={label}
        hint={hint}
        count={{ length: kit[name].text.length, max: kitLimits[name] }}
      >
        {(control) =>
          rows > 1 ? (
            <textarea
              {...control}
              rows={rows}
              value={kit[name].text}
              maxLength={kitLimits[name]}
              onChange={(event) => setText(name, event.target.value)}
              className={textArea}
            />
          ) : (
            <input
              {...control}
              type="text"
              value={kit[name].text}
              maxLength={kitLimits[name]}
              onChange={(event) => setText(name, event.target.value)}
              className={field}
            />
          )
        }
      </Field>
      <Approve
        label={label}
        checked={kit[name].approved}
        disabled={!kit[name].text.trim()}
        why="Empty, so there is nothing to show."
        onChange={(approved) => approve(name, approved)}
      />
    </div>
  );
  const list = (
    name: KitListName,
    label: string,
    hint: string,
    placeholder: string,
  ): ReactNode => (
    <div>
      <TagInput
        label={label}
        hint={hint}
        placeholder={placeholder}
        values={kit[name].items}
        max={kitLimits.items}
        maxLength={kitLimits.item}
        onChange={(items) => setItems(name, items)}
      />
      <Approve
        label={label}
        checked={kit[name].approved}
        disabled={kit[name].items.length === 0}
        why="Empty, so there is nothing to show."
        onChange={(approved) => approve(name, approved)}
      />
    </div>
  );

  return (
    <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-2">
      {canEdit ? (
        <div className="min-w-0 space-y-7">
          {state.problem ? (
            <Notice
              action={
                <button
                  type="button"
                  onClick={() => void session.flush()}
                  className={quietButton}
                >
                  Try again
                </button>
              }
            >
              {state.problem}
              {state.atRisk
                ? ' Copy your text before you close this page.'
                : ' Your changes are kept in this browser meanwhile.'}
            </Notice>
          ) : null}
          {text('name', 'Name', undefined, 1)}
          {text('bio', 'About you', 'Two or three sentences.', 4)}
          {list(
            'topics',
            'Topics',
            'What your videos are about.',
            'Budget travel',
          )}
          {list(
            'platforms',
            'Platforms',
            'With your name there, so a brand finds you.',
            'Instagram @yourname',
          )}
          {text(
            'audience',
            'Audience',
            'Who watches you, in your own words.',
            3,
          )}
          {text(
            'contact',
            'Contact address',
            'An email address that brands may use.',
            1,
          )}

          <section aria-labelledby="kit-numbers">
            <h2 id="kit-numbers" className={sectionTitle}>
              Numbers
            </h2>
            <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
              Copy them from the app they come from. HookLab doesn't know or
              check your numbers, so each one carries the day it was true.
            </p>
            <ul className="divide-y divide-white/10">
              {kit.numbers.map((number, index) => (
                <li
                  key={number.id}
                  aria-label={`Number ${index + 1}`}
                  className="py-4"
                >
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
                    <Field label="What it counts">
                      {(control) => (
                        <input
                          {...control}
                          type="text"
                          value={number.label}
                          maxLength={kitLimits.numberLabel}
                          placeholder="Instagram followers"
                          onChange={(event) =>
                            changeNumber(number.id, {
                              label: event.target.value,
                            })
                          }
                          className={field}
                        />
                      )}
                    </Field>
                    <Field label="Number">
                      {(control) => (
                        <input
                          {...control}
                          type="text"
                          value={number.value}
                          maxLength={kitLimits.numberValue}
                          placeholder="12,400"
                          onChange={(event) =>
                            changeNumber(number.id, {
                              value: event.target.value,
                            })
                          }
                          className={`${field} tabular-nums`}
                        />
                      )}
                    </Field>
                  </div>
                  <div className="mt-4 flex flex-wrap items-end gap-x-4">
                    <div className="w-44">
                      <Field label="On which day">
                        {(control) => (
                          <DayInput
                            {...control}
                            value={number.day ?? ''}
                            onChange={(day) =>
                              changeNumber(number.id, { day: day || null })
                            }
                            className={field}
                          />
                        )}
                      </Field>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove number ${index + 1}`}
                      onClick={() =>
                        change((now) => ({
                          ...now,
                          numbers: now.numbers.filter(
                            ({ id }) => id !== number.id,
                          ),
                        }))
                      }
                      className={plainIconButton}
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  </div>
                  <Approve
                    label={`number ${index + 1}`}
                    checked={number.approved}
                    disabled={!isNumberReady(number)}
                    why="Fill in all three to show it."
                    onChange={(approved) =>
                      changeNumber(number.id, { approved })
                    }
                  />
                </li>
              ))}
            </ul>
            {kit.numbers.length < kitLimits.numbers ? (
              <button
                type="button"
                onClick={() =>
                  change((now) => ({
                    ...now,
                    numbers: [
                      ...now.numbers,
                      {
                        id: createId(),
                        label: '',
                        value: '',
                        day: null,
                        approved: false,
                      },
                    ],
                  }))
                }
                className={`${secondaryButton} mt-3`}
              >
                <Plus size={16} aria-hidden="true" />
                Add a number
              </button>
            ) : null}
          </section>

          <section aria-labelledby="kit-posts">
            <h2 id="kit-posts" className={sectionTitle}>
              Example posts
            </h2>
            <ul className="divide-y divide-white/10">
              {kit.posts.map((post, index) => (
                <li
                  key={post.id}
                  aria-label={`Post ${index + 1}`}
                  className="py-4"
                >
                  <Field label="Title">
                    {(control) => (
                      <input
                        {...control}
                        type="text"
                        value={post.title}
                        maxLength={kitLimits.postTitle}
                        onChange={(event) =>
                          changePost(post.id, { title: event.target.value })
                        }
                        className={field}
                      />
                    )}
                  </Field>
                  <div className="mt-4 flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <Field
                        label="Link"
                        error={
                          post.link.trim().length > 8 && !isWebLink(post.link)
                            ? 'A link starts with https://'
                            : ''
                        }
                      >
                        {(control) => (
                          <input
                            {...control}
                            type="url"
                            inputMode="url"
                            value={post.link}
                            maxLength={kitLimits.postLink}
                            placeholder="https://"
                            onChange={(event) =>
                              changePost(post.id, { link: event.target.value })
                            }
                            className={field}
                          />
                        )}
                      </Field>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove post ${index + 1}`}
                      onClick={() =>
                        change((now) => ({
                          ...now,
                          posts: now.posts.filter(({ id }) => id !== post.id),
                        }))
                      }
                      className={`${plainIconButton} mt-7`}
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  </div>
                  <Approve
                    label={`post ${index + 1}`}
                    checked={post.approved}
                    disabled={!isPostReady(post)}
                    why="Fill in the title and the link to show it."
                    onChange={(approved) => changePost(post.id, { approved })}
                  />
                </li>
              ))}
            </ul>
            {kit.posts.length < kitLimits.posts ? (
              <button
                type="button"
                onClick={() =>
                  change((now) => ({
                    ...now,
                    posts: [
                      ...now.posts,
                      { id: createId(), title: '', link: '', approved: false },
                    ],
                  }))
                }
                className={`${secondaryButton} mt-3`}
              >
                <Plus size={16} aria-hidden="true" />
                Add a post
              </button>
            ) : null}
          </section>
          <p role="status" className="min-h-5 text-xs text-secondary">
            {state.status === 'saving' || state.status === 'unsaved'
              ? 'Saving…'
              : state.status === 'saved' && stored.revision > 0
                ? 'Saved'
                : ''}
          </p>
        </div>
      ) : null}

      <section
        aria-labelledby="kit-preview"
        className="min-w-0 self-start lg:sticky lg:top-6"
      >
        <h2 id="kit-preview" className={sectionTitle}>
          What the brand gets
        </h2>
        {isReady ? (
          <>
            <p className="mb-4 mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
              Exactly this and nothing else. HookLab doesn't send it: you save
              it and share it yourself.
            </p>
            <KitSheet page={page} />
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setPrinting(true)}
                className={primaryButton}
              >
                <Printer size={16} aria-hidden="true" />
                Print or save as PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('media-kit.html', kitHtml(page), 'text/html')
                }
                className={secondaryButton}
              >
                <Download size={16} aria-hidden="true" />
                Web page
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('media-kit.txt', kitText(page), 'text/plain')
                }
                className={secondaryButton}
              >
                <FileText size={16} aria-hidden="true" />
                Text file
              </button>
            </div>
          </>
        ) : (
          <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
            {canEdit
              ? 'Nothing yet. Tick “Show this to brands” under each thing you want in your kit, and it appears here.'
              : 'Nothing yet. An editor of this team chooses what brands may see.'}
          </p>
        )}
      </section>
      {printing ? (
        <KitPrint page={page} onDone={() => setPrinting(false)} />
      ) : null}
    </div>
  );
}

/** What a creator shows brands. Every part is approved on its own. */
export default function MediaKitPage() {
  const { user } = useAuth();
  const { id, team, creatorId, canEdit } = useDealWorkspace();
  const { data, error, isPending, refetch } = useMediaKit();
  const { data: dna, error: dnaError, refetch: refetchDna } = useDna();
  const first = useMemo<Stored<MediaKit> | null>(
    () =>
      data ??
      (data === null && dna
        ? {
            revision: 0,
            content: kitFromDna(dna, team ? '' : (user?.email ?? '')),
          }
        : null),
    [data, dna, team, user?.email],
  );
  const problem = data === undefined ? error : data === null ? dnaError : null;

  return (
    <div>
      <Link to={dealsPath} className={`${quietButton} -mx-2 -mt-2 mb-1`}>
        <ArrowLeft size={16} aria-hidden="true" />
        Brand deals
      </Link>
      <PageHeader title="Media kit">
        {team
          ? `A page about ${dna?.creator_name || 'the creator you work for'} for brands.`
          : 'A page about you for brands.'}{' '}
        It starts with what Creator DNA knows, and nothing is shown until{' '}
        {canEdit ? 'you tick it' : 'an editor ticks it'}. Deals and amounts are
        never part of it.
      </PageHeader>
      {first ? (
        <KitEditor
          key={`${id} ${creatorId}`}
          stored={first}
          canEdit={canEdit}
        />
      ) : problem && !isPending ? (
        <div className="mt-6">
          <Notice
            action={
              <button
                type="button"
                onClick={() => {
                  void refetch();
                  void refetchDna();
                }}
                className={quietButton}
              >
                Try again
              </button>
            }
          >
            {cloudMessage(problem)}
          </Notice>
        </div>
      ) : (
        <div className="mt-8">
          <SkeletonRows label="Loading your media kit" />
        </div>
      )}
    </div>
  );
}
