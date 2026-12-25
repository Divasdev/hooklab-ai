import { Check } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { ChoiceGroup } from '../components/ChoiceGroup';
import { TypePicker } from '../components/creator/TypePicker';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { AvatarField } from '../components/settings/AvatarField';
import {
  field,
  primaryButton,
  quietButton,
  sectionTitle,
  textArea,
} from '../components/styles';
import { Field } from '../components/ui/Field';
import { MultiChoice } from '../components/ui/MultiChoice';
import { SelectField } from '../components/ui/SelectField';
import { SkeletonRows } from '../components/ui/Skeleton';
import { TagInput } from '../components/ui/TagInput';
import { TeamCreators } from '../components/team/TeamCreators';
import { VoicePanel } from '../components/VoicePanel';
import {
  goalNames,
  levelNames,
  toneNames,
  traitNames,
  windowNames,
} from '../data/creatorDna';
import { contentTypeLabels } from '../data/projects';
import {
  useDna,
  useSaveDna,
  useTeamCreator,
  useTeamId,
} from '../hooks/useAccountData';
import { useCan } from '../hooks/useTeams';
import { cloudMessage } from '../services/cloud';
import { contentGoals, type CreatorDna } from '../types/account';
import { audienceLevels, personalityTraits } from '../types/creator';
import { hookWindows, languages, platforms, tones } from '../types/hooks';
import { contentTypes } from '../types/projects';
import { dnaCompletion, dnaSections } from '../utils/creatorDna';
import { checkDna, dnaMax } from '../utils/dnaForm';
import type { FormErrors } from '../utils/projectForm';
import { showToast } from '../utils/toast';

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-20 border-t border-white/10 pt-7 md:scroll-mt-6"
    >
      <h2 id={`${id}-title`} className={`${sectionTitle} mb-5`}>
        {title}
      </h2>
      <div className="max-w-2xl space-y-6">{children}</div>
    </section>
  );
}

const sameDna = (a: CreatorDna, b: CreatorDna): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** Everything HookLab knows about the creator, in their own words. */
export default function CreatorProfile({ active }: { active: boolean }) {
  const { data, error, isFetching, refetch } = useDna();
  const { mutate, isPending } = useSaveDna();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const teamId = useTeamId();
  const mayChange = useCan()('profile.manage');
  // A team can have several creators. What was typed for one stays with them.
  const creatorId = useTeamCreator()?.id ?? '';
  const [edits, setEdits] = useState<Record<string, CreatorDna | null>>({});
  /** What was changed here and not saved yet. Null follows the account. */
  const edited = edits[creatorId] ?? null;
  const setEdited = useCallback(
    (next: CreatorDna | null): void =>
      setEdits((current) => ({ ...current, [creatorId]: next })),
    [creatorId],
  );
  const [errors, setErrors] = useState<FormErrors<CreatorDna>>({});
  const [failure, setFailure] = useState('');
  const editedRef = useRef(edited);
  editedRef.current = edited;
  const [shownId, setShownId] = useState(creatorId);
  if (shownId !== creatorId) {
    setShownId(creatorId);
    setErrors({});
    setFailure('');
  }
  const isDirty = Boolean(edited && data && !sameDna(edited, data));

  const save = useCallback((): void => {
    const sent = editedRef.current;
    if (!sent) return;
    const checked = checkDna(sent);
    setFailure('');
    if (!checked.ok) {
      setErrors(checked.errors);
      setFailure(Object.values(checked.errors)[0]);
      return;
    }
    mutate(checked.dna, {
      onSuccess: () => {
        // Keep what was typed while this was being saved.
        if (editedRef.current === sent) setEdited(null);
        showToast('Creator DNA saved. New hooks and ideas use it.');
      },
      onError: (caught) => setFailure(cloudMessage(caught)),
    });
  }, [mutate, setEdited]);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  // The page stays open behind the others, so nothing typed is lost. Say that
  // it still has to be saved.
  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active && dirtyRef.current) {
      showToast("Your Creator DNA changes aren't saved yet.", {
        tone: 'problem',
        action: {
          label: 'Go back',
          run: () => void navigate('/creator-profile'),
        },
      });
    }
    wasActive.current = active;
  }, [active, navigate]);

  const loaded = Boolean(data);
  useEffect(() => {
    if (!active || !hash || !loaded) return;
    document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [active, hash, loaded]);

  const header = (
    <PageHeader title="Creator DNA">
      {teamId
        ? "Shared by the team: ideas, hooks and answers in this workspace use it. Your own Creator DNA doesn't change. Names and bios are never sent to the AI."
        : 'What you tell HookLab here shapes ideas, hooks and answers. Your name, picture and bio are never sent to the AI.'}
    </PageHeader>
  );

  if (!data) {
    return (
      <div>
        {header}
        <div className="mt-8">
          {error ? (
            <Notice
              action={
                <button
                  type="button"
                  disabled={isFetching}
                  onClick={() => void refetch()}
                  className={quietButton}
                >
                  {isFetching ? 'Trying…' : 'Try again'}
                </button>
              }
            >
              {cloudMessage(error)}
            </Notice>
          ) : (
            <SkeletonRows rows={5} label="Loading Creator DNA" />
          )}
        </div>
      </div>
    );
  }

  const dna = edited ?? data;
  const set = (change: Partial<CreatorDna>): void => {
    setEdited({ ...dna, ...change });
    setErrors({});
    setFailure('');
  };
  const { percent } = dnaCompletion(dna);
  const { hooks, scripts } = dna.example_content;

  const textField = (
    name: 'creator_name' | 'target_audience',
    label: string,
    hint?: string,
    placeholder?: string,
  ): ReactNode => (
    <Field
      label={label}
      hint={hint}
      error={errors[name]}
      count={{ length: dna[name].length, max: dnaMax[name] }}
    >
      {(control) => (
        <input
          {...control}
          type="text"
          value={dna[name]}
          maxLength={dnaMax[name]}
          placeholder={placeholder}
          onChange={(event) => set({ [name]: event.target.value })}
          className={field}
        />
      )}
    </Field>
  );
  const longField = (
    name: 'bio' | 'audience_problems' | 'writing_style',
    label: string,
    hint: string | undefined,
    placeholder: string,
  ): ReactNode => (
    <Field
      label={label}
      hint={hint}
      error={errors[name]}
      count={{ length: dna[name].length, max: dnaMax[name] }}
    >
      {(control) => (
        <textarea
          {...control}
          rows={3}
          value={dna[name]}
          maxLength={dnaMax[name]}
          placeholder={placeholder}
          onChange={(event) => set({ [name]: event.target.value })}
          className={textArea}
        />
      )}
    </Field>
  );
  const tagField = (
    name:
      | 'sub_niches'
      | 'audience_interests'
      | 'content_pillars'
      | 'common_phrases'
      | 'words_to_avoid',
    label: string,
    placeholder: string,
    hint?: string,
  ): ReactNode => (
    <TagInput
      label={label}
      hint={hint}
      placeholder={placeholder}
      error={errors[name]}
      values={dna[name]}
      max={dnaMax[name]}
      maxLength={name === 'words_to_avoid' ? dnaMax.avoid : dnaMax.word}
      onChange={(values) => set({ [name]: values })}
    />
  );

  return (
    <div>
      {header}
      {teamId ? <TeamCreators mayManage={mayChange} /> : null}
      <div className="mt-6 grid gap-x-12 gap-y-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <p className="text-sm tabular-nums text-primary">
            {percent}% filled in
          </p>
          <div
            role="progressbar"
            aria-label="Creator DNA filled in"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"
          >
            <div
              className="h-full origin-left rounded-full bg-amber transition-transform duration-300"
              style={{ transform: `scaleX(${percent / 100})` }}
            />
          </div>
          <nav
            aria-label="Parts of Creator DNA"
            className="mt-3 hidden lg:block"
          >
            <ul>
              {dnaSections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="flex min-h-9 items-center gap-2 rounded-md text-sm text-secondary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
                  >
                    <span
                      className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                        section.done(dna)
                          ? 'border-cyan text-cyan'
                          : 'border-white/25'
                      }`}
                    >
                      {section.done(dna) ? (
                        <Check size={10} strokeWidth={3} aria-label="Done" />
                      ) : null}
                    </span>
                    {section.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <form
          noValidate
          className="min-w-0"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <fieldset disabled={!mayChange} className="min-w-0 space-y-10">
            <Section id="identity" title="What you make">
              {textField(
                'creator_name',
                'Creator name',
                'How viewers know you.',
              )}
              {teamId ? null : <AvatarField />}
              <TypePicker
                type={dna.creator_type}
                niche={dna.niche}
                nicheError={errors.niche}
                onChange={set}
              />
              {tagField(
                'sub_niches',
                'Other topics you cover',
                'Street food',
                'Press Enter after each one.',
              )}
              {longField(
                'bio',
                'Short bio',
                teamId
                  ? 'Only for the team. It is not used for hooks.'
                  : 'Only for you. It is not used for hooks.',
                'Weekend traveller from Pune, always on a budget.',
              )}
            </Section>

            <Section id="audience" title="Who watches">
              {textField(
                'target_audience',
                'Who are your videos for?',
                undefined,
                'Students who want to travel cheaply',
              )}
              <ChoiceGroup
                label="How much do they already know?"
                values={audienceLevels}
                selectedValue={dna.audience_level ?? undefined}
                formatValue={(value) => levelNames[value]}
                onChange={(audience_level) => set({ audience_level })}
              />
              {tagField(
                'audience_interests',
                'What else are they into?',
                'Hostels, cafes, photography',
              )}
              {longField(
                'audience_problems',
                'What do they struggle with?',
                undefined,
                "They think a trip needs a lot of money, and don't know where to start.",
              )}
            </Section>

            <Section id="content" title="Where and how you post">
              <MultiChoice
                label="Platforms"
                hint="(the first one you pick is used by default)"
                values={platforms}
                selected={dna.preferred_platforms}
                onChange={(preferred_platforms) => set({ preferred_platforms })}
              />
              <MultiChoice
                label="Languages you speak in videos"
                hint="(the first one is used by default)"
                values={languages}
                selected={dna.preferred_languages}
                onChange={(preferred_languages) => set({ preferred_languages })}
              />
              <ChoiceGroup
                label="Usual hook length"
                values={hookWindows}
                selectedValue={dna.preferred_hook_duration ?? undefined}
                formatValue={(value) => windowNames[value]}
                onChange={(preferred_hook_duration) =>
                  set({ preferred_hook_duration })
                }
              />
              {tagField(
                'content_pillars',
                'Themes you come back to',
                'Budget breakdowns',
              )}
              <SelectField
                label="Kind of video you make most"
                value={dna.content_format ?? ''}
                options={contentTypes}
                emptyLabel="No preference"
                formatValue={(value) => contentTypeLabels[value]}
                onChange={(value) => set({ content_format: value || null })}
              />
            </Section>

            <Section id="voice" title="How you sound">
              <ChoiceGroup
                label="Usual tone"
                values={tones}
                selectedValue={dna.preferred_tone ?? undefined}
                formatValue={(value) => toneNames[value]}
                onChange={(preferred_tone) => set({ preferred_tone })}
              />
              <MultiChoice
                label="On camera you are"
                values={personalityTraits}
                selected={dna.personality}
                formatValue={(value) => traitNames[value]}
                onChange={(personality) => set({ personality })}
              />
              {longField(
                'writing_style',
                'Your style in your own words',
                undefined,
                'Short sentences. I talk like I would to a friend, and I admit mistakes.',
              )}
            </Section>

            <Section id="goals" title="What you want">
              <MultiChoice
                label="Goals"
                hint="(the first one counts most)"
                values={contentGoals}
                selected={dna.content_goals}
                formatValue={(value) => goalNames[value]}
                onChange={(content_goals) => set({ content_goals })}
              />
            </Section>

            <Section id="examples" title="Examples of your words">
              <Field
                label="Hooks you like"
                hint={`One per line, up to ${dnaMax.hooks}. The AI learns the style and never copies them.`}
                error={errors.example_content}
              >
                {(control) => (
                  <textarea
                    {...control}
                    rows={4}
                    value={hooks.join('\n')}
                    placeholder="I spent ₹900 on this whole trip."
                    onChange={(event) =>
                      set({
                        example_content: {
                          scripts,
                          hooks: event.target.value
                            .split('\n')
                            .slice(0, dnaMax.hooks)
                            .map((item) => item.slice(0, dnaMax.hook)),
                        },
                      })
                    }
                    className={textArea}
                  />
                )}
              </Field>
              {Array.from(
                { length: Math.min(dnaMax.scripts, scripts.length + 1) },
                (_, index) => (
                  <Field
                    key={index}
                    label={
                      index === 0 ? 'A script you wrote' : `Script ${index + 1}`
                    }
                    optional
                    hint={
                      index === 0
                        ? 'The first lines are used as an example of how you write.'
                        : undefined
                    }
                    count={{
                      length: scripts[index]?.length ?? 0,
                      max: dnaMax.script,
                    }}
                  >
                    {(control) => (
                      <textarea
                        {...control}
                        rows={index < scripts.length ? 5 : 2}
                        value={scripts[index] ?? ''}
                        maxLength={dnaMax.script}
                        onChange={(event) => {
                          const next = [...scripts];
                          next[index] = event.target.value;
                          set({
                            example_content: {
                              hooks,
                              // An emptied last one makes room again.
                              scripts:
                                next[next.length - 1] === ''
                                  ? next.slice(0, -1)
                                  : next,
                            },
                          });
                        }}
                        className={textArea}
                      />
                    )}
                  </Field>
                ),
              )}
              {tagField(
                'common_phrases',
                'Phrases you use a lot',
                'Sach batau toh',
              )}
              {tagField(
                'words_to_avoid',
                'Words you never want to see',
                'Hack, insane',
              )}
            </Section>

            {isDirty || isPending || failure ? (
              <div
                data-bottom-bar=""
                className="sticky bottom-3 z-20 rounded-lg border border-white/15 bg-surface-elevated px-4 py-3 shadow-panel"
              >
                {failure ? (
                  <p role="alert" className="mb-2 text-sm text-amber">
                    {failure}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <p role="status" className="mr-auto text-sm text-secondary">
                    {isPending ? 'Saving…' : 'You have unsaved changes.'}
                  </p>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      setEdited(null);
                      setErrors({});
                      setFailure('');
                    }}
                    className={quietButton}
                  >
                    Discard
                  </button>
                  <button
                    type="submit"
                    disabled={isPending || !isDirty}
                    className={primaryButton}
                  >
                    Save changes
                  </button>
                </div>
              </div>
            ) : null}
          </fieldset>
        </form>
      </div>

      {/* A voice is learned from one person's own scripts, so it isn't shared. */}
      {teamId ? null : (
        <section
          id="my-voice"
          aria-labelledby="my-voice-title"
          className="mt-12 scroll-mt-20 border-t border-white/10 pt-7 lg:ml-64"
        >
          <h2 id="my-voice-title" className={`${sectionTitle} mb-4`}>
            My Voice
          </h2>
          <VoicePanel />
        </section>
      )}
    </div>
  );
}
