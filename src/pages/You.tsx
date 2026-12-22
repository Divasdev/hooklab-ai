import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { ChoiceGroup } from '../components/ChoiceGroup';
import { DataPanel } from '../components/DataPanel';
import { PageHeader } from '../components/PageHeader';
import { PlanPanel } from '../components/PlanPanel';
import { secondaryButton, sectionTitle, textLink } from '../components/styles';
import { VoicePanel } from '../components/VoicePanel';
import { creatorLabels, goalLabels } from '../data/creators';
import { useLocalStore } from '../hooks/useLocalStore';
import { getTheme, setTheme, type Theme } from '../utils/theme';
import { profileStore } from '../utils/workspace';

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
      className="scroll-mt-4 border-t border-white/10 pt-7"
    >
      <h2 id={`${id}-title`} className={`${sectionTitle} mb-4`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function You() {
  const profile = useLocalStore(profileStore);
  const { hash } = useLocation();
  const [theme, chooseTheme] = useState<Theme>(getTheme);

  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <div>
      <PageHeader title="You" />
      <div className="mt-6 space-y-10">
        <Section id="profile" title="What you make">
          {profile ? (
            <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
              <dl className="grid gap-x-10 gap-y-3 text-sm sm:grid-cols-[repeat(4,auto)]">
                {[
                  [
                    'Videos',
                    [creatorLabels[profile.type], profile.niche]
                      .filter(Boolean)
                      .join(': '),
                  ],
                  ['Platform', profile.platform],
                  ['Language', profile.language],
                  ['Goal', goalLabels[profile.goal].name],
                ].map(([name, value]) => (
                  <div key={name}>
                    <dt className="text-secondary">{name}</dt>
                    <dd className="mt-0.5 font-medium text-primary">{value}</dd>
                  </div>
                ))}
              </dl>
              <Link
                to="/app/setup"
                state={{ from: '/app/you' }}
                className={secondaryButton}
              >
                Change
              </Link>
            </div>
          ) : (
            <p className="text-sm leading-6 text-secondary">
              HookLab doesn't know what you make yet.{' '}
              <Link to="/app/setup" className={textLink}>
                Answer 3 questions
              </Link>{' '}
              and ideas, hooks and answers will fit you.
            </p>
          )}
        </Section>
        <Section id="voice" title="My Voice">
          <VoicePanel />
        </Section>
        <Section id="plan" title="Plan and usage">
          <PlanPanel />
        </Section>
        <Section id="look" title="Look">
          <ChoiceGroup<Theme>
            label="Theme"
            labelHidden
            values={['default', 'night']}
            selectedValue={theme}
            formatValue={(value) => (value === 'night' ? 'Darker' : 'Dark')}
            onChange={(value) => {
              setTheme(value);
              chooseTheme(value);
            }}
          />
        </Section>
        <Section id="data" title="Your data">
          <DataPanel />
        </Section>
        <p className="flex flex-wrap gap-x-5 border-t border-white/10 pt-4 text-sm text-secondary">
          <Link to="/privacy" className={`${textLink} py-3`}>
            Privacy
          </Link>
          <Link to="/terms" className={`${textLink} py-3`}>
            Terms
          </Link>
        </p>
      </div>
    </div>
  );
}
