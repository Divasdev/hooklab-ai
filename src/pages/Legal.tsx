import type { ReactNode } from 'react';

import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { privacyMeta, termsMeta } from '../config/pages';
import { site } from '../config/site';
import { accountsAvailable } from '../config/supabase';
import { usePageMeta } from '../hooks/usePageMeta';
import { planLimits } from '../types/plans';

interface LegalProps {
  kind: 'privacy' | 'terms';
}

interface Section {
  heading: string;
  body: ReactNode;
}

const lastUpdated = '22 December 2026';

const contact: ReactNode = site.contactEmail ? (
  <>
    Email{' '}
    <a
      href={`mailto:${site.contactEmail}`}
      className="text-amber underline underline-offset-4"
    >
      {site.contactEmail}
    </a>
    .
  </>
) : (
  <>Reach out through the channel where you found HookLab.AI.</>
);

const accountSections: Section[] = [
  {
    heading: 'With an account: what we store',
    body: (
      <>
        Your email address and name, your picture if you add one, your Creator
        DNA, projects with their notes and hooks, saved hooks, settings, and
        your history: the scripts you ran and the hooks you got, up to the
        newest 500 runs. A password is kept only in scrambled (hashed) form, and
        if you sign in with Google we receive your name, email address and
        picture link from Google. All of this is held for us by Supabase, which
        runs our database and sign-in. Each account can only read its own
        records.
      </>
    ),
  },
  {
    heading: 'With an account: what the AI sees',
    body: (
      <>
        Your answers in Creator DNA about your topics, viewers and way of
        talking, with up to five example lines, are sent with your requests so
        the result sounds like you. Your name, email address, bio and picture
        are never sent.
      </>
    ),
  },
  {
    heading: 'With an account: what you control',
    body: (
      <>
        In Settings you can stop saving history, clear it, and download
        everything in one file. You can delete projects and saved hooks at any
        time. To have the whole account removed, contact us. Work you did before
        signing in is copied to your account only if you choose to import it.
        Ideas, chats in Ask, the weekly plan, results, My Voice, unfinished
        drafts and your Pro key are not in your account; they stay in the
        browser where you made them. The browser also keeps your sign-in until
        you sign out.
      </>
    ),
  },
];

const privacy: Section[] = [
  {
    heading: 'The short version',
    body: (
      <>
        HookLab.AI works without an account, and then we do not store the
        scripts, ideas, questions or hooks you type or get.{' '}
        {accountsAvailable
          ? 'If you create an account, your projects, saved hooks, history and Creator DNA are stored in our database so you can open them on any device. '
          : ''}
        We do not sell data about you.
      </>
    ),
  },
  {
    heading: 'What you type',
    body: (
      <>
        When you ask for ideas, hooks, an answer, a weekly plan or a rewrite,
        your text is sent to our server and passed to an AI provider to produce
        the result. At the moment that is Google, with its Gemini model. Your
        answers to the setup questions (what you make, where you post, your
        language and goal) are sent along, so the result fits you. This step
        does not save your text or write it to logs. The provider processes it
        under its own terms. Don't paste anything confidential.
      </>
    ),
  },
  ...(accountsAvailable ? accountSections : []),
  {
    heading: 'My Voice and results',
    body: (
      <>
        With Pro, the scripts you paste for My Voice are sent once, to learn
        from. After that a short description of how you write, and up to five
        hooks you marked as working, are sent with your requests. On the free
        plan neither leaves your browser.
      </>
    ),
  },
  {
    heading: accountsAvailable
      ? 'Without an account: what stays on your device'
      : 'What stays on your device',
    body: (
      <>
        Your profile, ideas, chat, weekly plan, results, saved hooks, history,
        unfinished draft, voice, theme choice and Pro key are kept in your
        browser's local storage. Clearing your browser data removes them. On the
        You page you can save them to a file or delete them all. The backup file
        does not contain your Pro key.
      </>
    ),
  },
  {
    heading: 'Daily limits and one cookie',
    body: (
      <>
        To count your daily allowance, we set one cookie with a random number in
        it. It lasts a year, is not used for advertising, and says nothing about
        who you are. The server keeps the count against a scrambled (hashed)
        version of that number, and a second count against a scrambled version
        of your internet address, so that one connection cannot use up the free
        plan for everyone. These counts expire within two days.
      </>
    ),
  },
  {
    heading: 'What we count',
    body: (
      <>
        We count how often things happen, such as "ideas made" or "hook copied",
        and the kind of creator chosen at setup. We also keep a list of the
        scrambled cookie numbers seen each day, for 40 days, to learn how many
        people come back. None of it contains your text. If your browser sends a
        Do Not Track or Global Privacy Control signal, these are not sent. We
        also use Vercel Analytics, which uses no cookies, for page views and
        similar events.
      </>
    ),
  },
  {
    heading: 'Email and payments',
    body: (
      <>
        If you join the Pro waitlist we store the email address you give us,
        only to tell you when Pro is available. If you buy Pro, the payment is
        handled by the payment provider shown at checkout; we do not see or
        store your card details.
      </>
    ),
  },
  {
    heading: 'Fonts and hosting',
    body: (
      <>
        The site is hosted by Vercel and its fonts load from Google Fonts. Like
        any website, both receive your internet address when a page loads.
      </>
    ),
  },
  {
    heading: 'Shared links',
    body: (
      <>
        A share link carries the hook text inside the link itself. Anyone with
        the link can read that hook. We do not keep a copy.
      </>
    ),
  },
  {
    heading: 'Questions or removal requests',
    body: contact,
  },
];

const terms: Section[] = [
  {
    heading: 'Using HookLab.AI',
    body: (
      <>
        HookLab.AI suggests video ideas, opening lines, scripts and plans for
        short videos from what you tell it. You can use what it writes in your
        own content, including commercially.
      </>
    ),
  },
  {
    heading: 'Your content',
    body: (
      <>
        You keep the rights to what you type. You are responsible for it, and
        for checking that what you publish is accurate and follows the rules of
        the platform you post on. Don't submit content that is unlawful or that
        you do not have the right to use.
      </>
    ),
  },
  ...(accountsAvailable
    ? [
        {
          heading: 'Your account',
          body: (
            <>
              An account is free and for one person. Keep your password to
              yourself, and tell us if someone else gets in. What you store in
              it stays yours. We may close accounts that are used to break these
              terms or to harm the service.
            </>
          ),
        },
      ]
    : []),
  {
    heading: 'AI output',
    body: (
      <>
        Results are generated by an AI model and can be wrong, repetitive or
        unsuitable, and it does not know today's news, prices or trends. Check
        facts and numbers before you say them, and don't rely on it for medical,
        legal or financial advice. Scores are estimates of how an opening reads;
        they are not predictions of views, retention or revenue. Nothing here is
        a guarantee of results.
      </>
    ),
  },
  {
    heading: 'Fair use',
    body: (
      <>
        The free plan allows {planLimits.free.ideas} idea sets,{' '}
        {planLimits.free.generate} cuts, {planLimits.free.ask} questions,{' '}
        {planLimits.free.rewrite} rewrites and {planLimits.free.expand} script
        outlines per visitor per day. These limits may change. Automated or bulk
        use, or attempts to get around the limits, are not allowed.
      </>
    ),
  },
  {
    heading: 'Pro',
    body: (
      <>
        Pro raises the daily limits and adds My Voice and the weekly plan for
        the period you paid for. It is unlocked with a key. A key is for one
        person. Keys that are shared publicly or abused may be cancelled. If Pro
        does not work for you and we cannot fix it, contact us about a refund.
      </>
    ),
  },
  {
    heading: 'Availability',
    body: (
      <>
        The service is provided as it is. It depends on third-party AI providers
        and may be slow, limited or unavailable at times. To the extent the law
        allows, HookLab.AI is not liable for losses that come from using it.
      </>
    ),
  },
  {
    heading: 'Changes and contact',
    body: (
      <>
        These terms may be updated; the date above shows the latest version.{' '}
        {contact}
      </>
    ),
  },
];

export default function Legal({ kind }: LegalProps) {
  const isPrivacy = kind === 'privacy';
  const title = isPrivacy ? 'Privacy' : 'Terms of use';
  const meta = isPrivacy ? privacyMeta : termsMeta;

  usePageMeta(meta.title, meta.path, meta.description);

  return (
    <div className="min-h-screen bg-bg text-primary">
      <SiteHeader />

      <main
        id="main"
        className="mx-auto w-full max-w-[44rem] px-5 py-12 sm:px-8 sm:py-16"
      >
        <h1 className="font-display text-4xl font-semibold tracking-[-0.02em] sm:text-5xl">
          {title}
        </h1>
        <p className="mt-3 text-sm text-secondary">
          Last updated {lastUpdated}
        </p>

        <div className="mt-10 space-y-9">
          {(isPrivacy ? privacy : terms).map((section) => (
            <section key={section.heading}>
              <h2 className="font-display text-xl font-semibold text-primary">
                {section.heading}
              </h2>
              <p className="text-pretty mt-2 text-base leading-7 text-secondary">
                {section.body}
              </p>
            </section>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
