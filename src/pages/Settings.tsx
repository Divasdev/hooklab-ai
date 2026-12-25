import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { ChoiceGroup } from '../components/ChoiceGroup';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { PlanPanel } from '../components/PlanPanel';
import { AccountData } from '../components/settings/AccountData';
import { AvatarField } from '../components/settings/AvatarField';
import { PasswordForm } from '../components/settings/PasswordForm';
import { TeamSection } from '../components/settings/TeamSection';
import {
  field,
  quietButton,
  secondaryButton,
  sectionTitle,
  textLink,
} from '../components/styles';
import { Field } from '../components/ui/Field';
import { SelectField } from '../components/ui/SelectField';
import { SkeletonRows } from '../components/ui/Skeleton';
import { windowNames } from '../data/creatorDna';
import {
  useDna,
  usePreferences,
  useProfile,
  useSavePreferences,
  useSaveProfile,
} from '../hooks/useAccountData';
import { useAuth } from '../hooks/useAuth';
import { useLocalStore } from '../hooks/useLocalStore';
import { useTeams } from '../hooks/useTeams';
import { cloudMessage } from '../services/cloud';
import type { Preferences } from '../types/account';
import { hookWindows, languages, platforms } from '../types/hooks';
import { sidebarStore } from '../utils/sidebar';
import { getTheme, setTheme, type Theme } from '../utils/theme';
import { showToast } from '../utils/toast';

const sections = [
  ['account', 'Account'],
  ['appearance', 'Appearance'],
  ['content', 'Content preferences'],
  ['team', 'Team'],
  ['plan', 'Plan and usage'],
  ['data', 'Data and privacy'],
] as const;

function Section({
  id,
  children,
}: {
  id: (typeof sections)[number][0];
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-20 border-t border-white/10 pt-7 md:scroll-mt-6"
    >
      <h2 id={`${id}-title`} className={`${sectionTitle} mb-5`}>
        {sections.find(([name]) => name === id)?.[1]}
      </h2>
      {children}
    </section>
  );
}

const fail = (error: Error): void =>
  void showToast(cloudMessage(error), { tone: 'problem' });

function AccountSection() {
  const { user, signOut } = useAuth();
  const { data: profile, error, refetch } = useProfile();
  const saveProfile = useSaveProfile();
  const { data: teams } = useTeams();
  const [name, setName] = useState<string | null>(null);

  if (!profile) {
    return error ? (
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
    ) : (
      <SkeletonRows label="Loading your account" />
    );
  }
  const typed = name ?? profile.name;

  return (
    <div className="space-y-6">
      <AvatarField />
      <form
        className="max-w-md"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (!typed.trim()) return;
          saveProfile.mutate(
            { name: typed.trim() },
            {
              onError: fail,
              onSuccess: () => {
                setName(null);
                showToast('Name saved.');
              },
            },
          );
        }}
      >
        <Field
          label="Display name"
          hint={
            teams?.length
              ? 'You see this, and so do the people in your teams.'
              : 'Only you see this.'
          }
        >
          {(control) => (
            <div className="flex gap-2">
              <input
                {...control}
                type="text"
                autoComplete="name"
                value={typed}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
                className={field}
              />
              <button
                type="submit"
                disabled={
                  saveProfile.isPending ||
                  !typed.trim() ||
                  typed.trim() === profile.name
                }
                className={`${secondaryButton} shrink-0`}
              >
                Save
              </button>
            </div>
          )}
        </Field>
      </form>
      <dl className="text-sm">
        <dt className="font-medium text-secondary">Email</dt>
        <dd className="mt-1 break-words text-primary">{user?.email}</dd>
      </dl>
      <PasswordForm />
      <button
        type="button"
        onClick={() => void signOut()}
        className={secondaryButton}
      >
        Sign out
      </button>
    </div>
  );
}

function ContentSection() {
  const { data: preferences } = usePreferences();
  const { data: dna } = useDna();
  const { mutate } = useSavePreferences();
  const set = (change: Partial<Omit<Preferences, 'touched'>>): void =>
    mutate(change, {
      onError: fail,
      onSuccess: () => showToast('Saved. New hooks start with this.'),
    });
  const follow = (value: string | undefined): string =>
    value ? `Same as Creator DNA (${value})` : 'Same as Creator DNA';

  if (!preferences) return <SkeletonRows label="Loading your preferences" />;
  return (
    <div className="max-w-3xl">
      <p className="mb-5 max-w-[65ch] text-sm leading-6 text-secondary">
        What Hook Studio starts with. A project, a link or an unfinished draft
        keeps its own settings. The rest of how hooks sound is in{' '}
        <Link to="/creator-profile" className={textLink}>
          Creator DNA
        </Link>
        .
      </p>
      <div className="grid gap-5 sm:grid-cols-3">
        <SelectField
          label="Platform"
          value={preferences.platform ?? ''}
          options={platforms}
          emptyLabel={follow(dna?.preferred_platforms[0])}
          onChange={(value) => set({ platform: value || null })}
        />
        <SelectField
          label="Language"
          value={preferences.language ?? ''}
          options={languages}
          emptyLabel={follow(dna?.preferred_languages[0])}
          onChange={(value) => set({ language: value || null })}
        />
        <SelectField
          label="Hook length"
          value={preferences.hookWindow ? `${preferences.hookWindow}` : ''}
          options={hookWindows.map((value) => `${value}` as const)}
          formatValue={(value) =>
            windowNames[Number(value) as keyof typeof windowNames]
          }
          emptyLabel={follow(
            dna?.preferred_hook_duration
              ? windowNames[dna.preferred_hook_duration]
              : undefined,
          )}
          onChange={(value) =>
            set({
              hookWindow:
                hookWindows.find((window) => `${window}` === value) ?? null,
            })
          }
        />
      </div>
    </div>
  );
}

function AppearanceSection() {
  const { mutate } = useSavePreferences();
  const [theme, chooseTheme] = useState<Theme>(getTheme);
  const sidebar = useLocalStore(sidebarStore) ?? 'auto';
  return (
    <div className="space-y-6">
      <ChoiceGroup<Theme>
        label="Theme"
        values={['default', 'night']}
        selectedValue={theme}
        formatValue={(value) => (value === 'night' ? 'Darker' : 'Dark')}
        onChange={(value) => {
          setTheme(value);
          chooseTheme(value);
          mutate({ theme: value }, { onError: fail });
        }}
      />
      {/* A phone has a drawer instead. */}
      <div className="hidden md:block">
        <ChoiceGroup
          label="Side menu on this computer"
          values={['auto', 'open', 'narrow'] as const}
          selectedValue={sidebar}
          formatValue={(value) =>
            ({
              auto: 'Fit the window',
              open: 'Always with names',
              narrow: 'Icons only',
            })[value]
          }
          onChange={(value) =>
            sidebarStore.set(value === 'auto' ? null : value)
          }
        />
      </div>
    </div>
  );
}

export default function Settings() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <div>
      <PageHeader title="Settings" />
      <nav
        aria-label="Parts of settings"
        className="no-scrollbar -mx-4 mb-8 mt-3 flex overflow-x-auto px-4 sm:mx-0 sm:px-0"
      >
        {sections.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className={`${quietButton} shrink-0 first:-ml-2`}
          >
            {label}
          </a>
        ))}
      </nav>
      <div className="space-y-12">
        <Section id="account">
          <AccountSection />
        </Section>
        <Section id="appearance">
          <AppearanceSection />
        </Section>
        <Section id="content">
          <ContentSection />
        </Section>
        <Section id="team">
          <TeamSection />
        </Section>
        <Section id="plan">
          <PlanPanel />
        </Section>
        <Section id="data">
          <AccountData />
        </Section>
      </div>
    </div>
  );
}
