import { ChevronDown } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { goalLabels } from '../../data/scripts';
import { useAccountId } from '../../hooks/useAccountData';
import { usePosts } from '../../hooks/usePosts';
import { useProjects } from '../../hooks/useProjects';
import { useScripts } from '../../hooks/useScripts';
import { hookFrameworks, platforms } from '../../types/hooks';
import type { PublishSet } from '../../types/publishing';
import {
  resultLimits,
  type PostedVideo,
  type VideoChange,
} from '../../types/results';
import { purposes } from '../../types/studio';
import {
  cleanUrl,
  indexVideos,
  platformOfUrl,
  readableStyle,
} from '../../utils/results';
import { readNumber } from '../../utils/resultsFile';
import { resultsPath } from '../../utils/resultsPath';
import { Reveal } from '../Reveal';
import {
  field,
  primaryButton,
  quietButton,
  textArea,
  textLink,
} from '../styles';
import { DayInput } from '../ui/DayInput';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';
import { useVideoSources, type VideoSource } from './useVideoSources';

interface VideoDialogProps {
  /** What the form starts with. Its id decides which video is saved. */
  video: PostedVideo;
  isNew: boolean;
  /** The work it was opened for, when it came from a link. */
  sourceId?: string;
  videos: readonly PostedVideo[];
  today: string;
  /** Called with the whole video, and only the fields that were changed. */
  onSave: (video: PostedVideo, change: VideoChange) => Promise<boolean>;
  onClose: () => void;
}

interface Form {
  title: string;
  platform: PostedVideo['platform'];
  day: string;
  url: string;
  hook: string;
  framework: string;
  purpose: NonNullable<PostedVideo['purpose']> | '';
  seconds: string;
  projectId: string;
  scriptId: string;
  entryId: string;
}

const formOf = (video: PostedVideo): Form => ({
  title: video.title,
  platform: video.platform,
  day: video.day,
  url: video.url,
  hook: video.hook,
  framework: video.framework,
  purpose: video.purpose ?? '',
  seconds: video.seconds?.toString() ?? '',
  projectId: video.projectId ?? '',
  scriptId: video.scriptId ?? '',
  entryId: video.entryId ?? '',
});

/** Only the fields that differ, so another device's change to the rest stays. */
const changeOf = (before: Form, form: Form): VideoChange => {
  const has = (name: keyof Form): boolean => before[name] !== form[name];
  return {
    ...(has('title') ? { title: form.title.trim() } : {}),
    ...(has('platform') ? { platform: form.platform } : {}),
    ...(has('day') ? { day: form.day } : {}),
    ...(has('url') ? { url: cleanUrl(form.url) } : {}),
    ...(has('hook') ? { hook: form.hook.trim() } : {}),
    ...(has('framework') ? { framework: form.framework } : {}),
    ...(has('purpose') ? { purpose: form.purpose || null } : {}),
    ...(has('seconds')
      ? { seconds: readNumber(form.seconds, 'seconds') ?? null }
      : {}),
    ...(has('projectId') ? { projectId: form.projectId || null } : {}),
    ...(has('scriptId') ? { scriptId: form.scriptId || null } : {}),
    ...(has('entryId') ? { entryId: form.entryId || null } : {}),
  };
};

/** What the work already says, over what the form had. */
const filledFrom = (form: Form, { fields }: VideoSource): Form => ({
  ...form,
  title: fields.title.slice(0, resultLimits.title),
  platform: fields.platform ?? form.platform,
  day: fields.day ?? form.day,
  hook: fields.hook ?? '',
  framework: fields.framework ?? '',
  purpose: fields.purpose ?? '',
  seconds: fields.seconds?.toString() ?? '',
  projectId: fields.projectId ?? '',
  scriptId: fields.scriptId ?? '',
  entryId: fields.entryId ?? '',
});

/**
 * The post the texts of a script tell about: the one on the app the form
 * names, or else the first that isn't among the results yet.
 */
const postedIn = (
  { versions }: PublishSet,
  { platform, scriptId }: Form,
  videos: readonly PostedVideo[],
): Pick<Form, 'platform' | 'day' | 'url'> | undefined => {
  const posts = versions.flatMap(({ id, posted }) =>
    posted &&
    !videos.some(
      (video) => video.scriptId === scriptId && video.platform === id,
    )
      ? [{ platform: id, ...posted }]
      : [],
  );
  return posts.find((post) => post.platform === platform) ?? posts[0];
};

type Problems = Partial<
  Record<'title' | 'day' | 'url' | 'seconds' | 'known', string>
>;

/** Add a video that was posted, or correct one. */
export function VideoDialog({
  video,
  isNew,
  sourceId = '',
  videos,
  today,
  onSave,
  onClose,
}: VideoDialogProps) {
  const hasAccount = useAccountId() !== '';
  const { data: projects } = useProjects();
  const { data: scripts } = useScripts();
  const sources = useVideoSources(videos, today);
  const [before] = useState(() => formOf(video));
  const [form, setForm] = useState(before);
  const [source, setSource] = useState('');
  const [awaited, setAwaited] = useState(sourceId);
  /** The script whose post texts may say when and where it was posted. */
  const [asked, setAsked] = useState('');
  const { data: texts } = usePosts({ kind: 'script', id: asked }, asked !== '');
  const [problems, setProblems] = useState<Problems>({});
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(!isNew);
  const moreId = useId();
  const set = (change: Partial<Form>): void => {
    setForm((current) => ({ ...current, ...change }));
    // What is typed meanwhile counts more than what is still on its way.
    setAsked('');
    setProblems({});
  };
  const takeFrom = (id: string): void => {
    const found = sources.find(id);
    setSource(id);
    if (!found) return;
    set(filledFrom(form, found));
    setAsked(found.fields.scriptId ?? '');
  };
  // Opened by a link: the work it names may arrive a moment later.
  if (awaited && sources.find(awaited)) {
    setAwaited('');
    takeFrom(awaited);
  }
  if (asked && texts !== undefined) {
    setAsked('');
    const post = texts && postedIn(texts, form, videos);
    if (post) set(post);
  }

  const known = indexVideos(videos.filter(({ id }) => id !== video.id)).find({
    ...form,
    url: cleanUrl(form.url),
  });

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const seconds = readNumber(form.seconds, 'seconds');
    const found: Problems = {
      ...(form.title.trim()
        ? {}
        : { title: 'Give the video a name, so you can find it again.' }),
      ...(!form.day
        ? { day: 'When did it go online?' }
        : form.day > today
          ? { day: 'That day is still to come.' }
          : video.numbers.some(({ day }) => day < form.day)
            ? { day: 'It has numbers from before that day.' }
            : {}),
      ...(form.url.trim() && !cleanUrl(form.url)
        ? { url: "That isn't a web address." }
        : {}),
      ...(seconds === undefined ||
      (seconds !== null && (seconds < 1 || seconds > resultLimits.seconds))
        ? { seconds: 'Write it as seconds, or as 0:45.' }
        : {}),
      ...(known ? { known: known.id } : {}),
    };
    setProblems(found);
    if (Object.keys(found).length > 0) {
      if (found.seconds) setOpen(true);
      return;
    }
    const change = changeOf(before, form);
    setSaving(true);
    const done =
      (!isNew && Object.keys(change).length === 0) ||
      (await onSave({ ...video, ...change }, change));
    setSaving(false);
    if (done) onClose();
  };

  // A style the app doesn't know, from a file, stays a choice.
  const styles = [
    ...new Set([
      ...hookFrameworks,
      ...(form.framework ? [form.framework] : []),
    ]),
  ];

  return (
    <Dialog
      title={isNew ? 'Add a posted video' : 'Change this video'}
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={(event) => void save(event)}
        className="space-y-5 pt-1"
      >
        {isNew && sources.groups.length > 0 ? (
          <Field
            label="Take it from your work"
            optional
            hint="Fills in what HookLab already knows, and links the two."
          >
            {(control) => (
              <select
                {...control}
                value={source}
                onChange={({ target: { value } }) => {
                  if (value) takeFrom(value);
                  else setSource('');
                }}
                className={field}
              >
                <option value="">Type it in yourself</option>
                {sources.groups.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.sources.map(({ id, label }) => (
                      <option key={id} value={id}>
                        {label.length > 70 ? `${label.slice(0, 69)}…` : label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
          </Field>
        ) : null}

        <Field label="Title" error={problems.title}>
          {(control) => (
            <input
              {...control}
              type="text"
              value={form.title}
              maxLength={resultLimits.title}
              onChange={(event) => set({ title: event.target.value })}
              className={field}
            />
          )}
        </Field>
        <Field label="Its address" optional error={problems.url}>
          {(control) => (
            <input
              {...control}
              type="url"
              inputMode="url"
              value={form.url}
              maxLength={resultLimits.url}
              onChange={({ target: { value } }) => {
                const platform = platformOfUrl(value);
                set({ url: value, ...(platform ? { platform } : {}) });
              }}
              className={field}
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <SelectField
            label="Posted on"
            value={form.platform}
            options={platforms}
            onChange={(platform) => platform && set({ platform })}
          />
          <Field label="Day" error={problems.day}>
            {(control) => (
              <DayInput
                {...control}
                value={form.day}
                max={today}
                onChange={(day) => set({ day })}
                className={field}
              />
            )}
          </Field>
        </div>
        <Field
          label="The first line, as you said it"
          optional
          count={{ length: form.hook.length, max: resultLimits.hook }}
        >
          {(control) => (
            <textarea
              {...control}
              rows={2}
              value={form.hook}
              maxLength={resultLimits.hook}
              onChange={(event) => set({ hook: event.target.value })}
              className={textArea}
            />
          )}
        </Field>

        <div>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={moreId}
            onClick={() => setOpen((value) => !value)}
            className={`${quietButton} -mx-2`}
          >
            Hook style, purpose, length and links
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </button>
          <Reveal open={open} id={moreId}>
            <div className="grid gap-x-4 gap-y-5 px-0.5 pb-1 pt-3 sm:grid-cols-2">
              <SelectField
                label="Hook style"
                value={form.framework}
                options={styles}
                formatValue={readableStyle}
                emptyLabel="Not sure"
                onChange={(framework) => set({ framework })}
              />
              <SelectField
                label="What it was for"
                value={form.purpose}
                options={purposes}
                formatValue={(purpose) => goalLabels[purpose]}
                emptyLabel="Not sure"
                onChange={(purpose) => set({ purpose })}
              />
              <Field
                label="Length"
                optional
                hint="In seconds, or as 0:45"
                error={problems.seconds}
              >
                {(control) => (
                  <input
                    {...control}
                    type="text"
                    maxLength={12}
                    value={form.seconds}
                    onChange={(event) => set({ seconds: event.target.value })}
                    className={field}
                  />
                )}
              </Field>
              {scripts && scripts.length > 0 ? (
                <SelectField
                  label="Script"
                  value={form.scriptId}
                  options={scripts.map(({ id }) => id)}
                  formatValue={(id) =>
                    scripts.find((script) => script.id === id)?.title ?? ''
                  }
                  emptyLabel="None"
                  onChange={(scriptId) => set({ scriptId })}
                />
              ) : null}
              {hasAccount && projects && projects.length > 0 ? (
                <SelectField
                  label="Project"
                  value={form.projectId}
                  options={projects.map(({ id }) => id)}
                  formatValue={(id) =>
                    projects.find((project) => project.id === id)?.title ?? ''
                  }
                  emptyLabel="None"
                  onChange={(projectId) => set({ projectId })}
                />
              ) : null}
            </div>
          </Reveal>
        </div>

        {problems.known && known ? (
          <p role="alert" className="text-sm leading-6 text-amber">
            This looks like “{known.title}”, which is here already.{' '}
            <Link
              to={resultsPath('videos', { video: known.id })}
              onClick={onClose}
              className={textLink}
            >
              Open that one
            </Link>{' '}
            to add numbers, or change the title or address here.
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={primaryButton}>
            {isNew ? 'Add it' : 'Save'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
