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

const lastUpdated = '25 December 2026';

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
        DNA, projects with their notes and hooks, the ideas you save, the
        scripts you write with up to 50 earlier versions of each, how you plan
        to film them and your notes on takes, the videos in your plan with their
        days and notes, titles, captions and slides for your posts with any
        transcript you paste for them, your research notes with links and texts
        from sources, saved hooks, settings (with a time zone if you choose
        one), the description of how you talk from My Voice if you switch that
        on (never the scripts you pasted for it), the videos you posted with
        their numbers if you choose to keep those in your account, and your
        history: what you ran and the hooks you got, up to the newest 500 runs.
        If you use Brand deals, also the deals you note with their briefs,
        contacts, amounts and payment dates, and your media kit. A password is
        kept only in scrambled (hashed) form, and if you sign in with Google we
        receive your name, email address and picture link from Google. All of
        this is held for us by Supabase, which runs our database and sign-in.
        Each account can only read its own records, and those of a team it has
        joined.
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
        are never sent. Neither are your brand deals: only what you put into a
        project yourself, such as part of a brief, is read by the AI there.
      </>
    ),
  },
  {
    heading: 'With an account: what you control',
    body: (
      <>
        In Settings you can stop saving history, clear it, and download
        everything in one file. You can delete projects, scripts, ideas and
        saved hooks at any time, and take videos out of your plan. Deleting a
        project keeps its scripts and planned videos until you delete those too.
        Filming notes and post texts go together with their script, and research
        notes with the project or script they belong to. You can delete brand
        deals with everything in them. A media kit leaves HookLab only as a file
        you save or print. To have the whole account removed, contact us. Work
        you did before signing in is copied to your account only if you choose
        to import it. Suggestions you haven't saved, a week you haven't added to
        your plan, chats in Ask, unfinished drafts and your Pro key are not in
        your account; they stay in the browser where you made them. So does My
        Voice, unless you choose to keep it in your account; switching that off
        deletes the copy. The results of your posted videos stay in the browser
        too, until you say they may be kept in your account. You can move them
        back in Settings, which deletes them from our database. The browser also
        keeps your sign-in until you sign out.
      </>
    ),
  },
  {
    heading: 'With a team: who sees what',
    body: (
      <>
        Joining a team shares nothing by itself. What you make while the team's
        workspace is open, and a project you copy or move there, belongs to the
        team, and everyone in it can read it. It stays when you leave. The team
        also sees your display name and what you did there, and its admins see
        your email address. Brand deals of a team are seen by everyone in it,
        their fees and payments only by its admins and owner. My Voice, results,
        history and your subscription are never shared. When you invite someone,
        we store their email address with the invitation, and if this site sends
        email, Resend delivers it for us. A client link lets anyone who has it
        read what it was made for, until it runs out or someone turns it off.
        The name, comments and answers a client leaves there are stored for the
        team. If you delete your account, what you made in a team stays there
        without your name.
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
          ? 'If you create an account, your projects, scripts, saved ideas and hooks, history and Creator DNA are stored in our database so you can open them on any device. '
          : ''}
        We do not sell data about you.
      </>
    ),
  },
  {
    heading: 'What you type',
    body: (
      <>
        When you ask for ideas, hooks, a script, shots, post texts, an answer,
        new videos for your week or a rewrite, your text is sent to our server
        and passed to an AI provider to produce the result. At the moment that
        is Google, with its Gemini model. Your answers to the setup questions
        (what you make, where you post, your language and goal) are sent along,
        so the result fits you. For new videos in your week, that includes your
        goals, your filming time and the titles you have planned. In Ask you can
        pick one project, script or topic to talk about. Then its texts, notes
        and sources and the days in your plan are sent with your question, and
        the page lists them before you ask. Check facts sends the script with
        its details, notes and sources. This step does not save your text or
        write it to logs. The provider processes it under its own terms. Don't
        paste anything confidential.
      </>
    ),
  },
  {
    heading: 'Web pages you name',
    body: (
      <>
        A link in your research notes is only opened if this site offers to read
        pages and you ask for it. Then our server opens that one address, once.
        The other site sees our server and not you, and the text goes to your
        notes without being kept on our server.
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
        hooks that worked and a few short lines about why, such as "question
        openings did well: 3 of 4", are sent with your requests. On the free
        plan these are not sent. If you ask for next steps for your week, on
        either plan, the lines of that review and what is known about the videos
        in them (title, first line, platform, day, length and numbers) are sent
        for that one answer. A results file you import is read in your browser
        and is not uploaded.
      </>
    ),
  },
  {
    heading: accountsAvailable
      ? 'Without an account: what stays on your device'
      : 'What stays on your device',
    body: (
      <>
        Your profile, ideas, scripts with their earlier versions and filming
        notes, plan, post texts, research notes, chat, posted videos with their
        numbers, saved hooks, history, unfinished draft, voice, theme choice and
        Pro key are kept in your browser's local storage. Clearing your browser
        data removes them. On the You page you can save them to a file or delete
        them all. The backup file does not contain your Pro key. A photo or
        video you try behind the on-screen text is only shown in that tab. It is
        never uploaded or saved.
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
        plan for everyone. When you are signed in, a scrambled version of your
        account number is counted too, so your allowance is the same on all your
        devices. These counts expire within two days.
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
        only to tell you when Pro is available. If you subscribe to Pro, you pay
        on a page of Razorpay, which handles the payment and has its own privacy
        policy. We never see or store your card or UPI details. We keep which
        plan you have, the amount, date and number of each payment, and
        Razorpay's number for you, so your account gets what you paid for.
        Razorpay emails you about payments. If your account is deleted, the
        payment records stay without your name, because the law can require us
        to keep them.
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
              it stays yours. What you make in a team's workspace is for the
              team to use, and its owner decides about it; agree among
              yourselves who holds the rights. We may close accounts that are
              used to break these terms or to harm the service.
            </>
          ),
        },
      ]
    : []),
  ...(accountsAvailable
    ? [
        {
          heading: 'Brand deals',
          body: (
            <>
              Brand deals are your own notes. We are not part of any deal: we
              don't contact brands, send invoices, collect or pay out money, or
              check contracts, and the amounts and totals shown are only what
              you typed. Note only the details of contacts you may keep.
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
        {planLimits.free.rewrite} rewrites and {planLimits.free.expand} scripts
        or outlines per visitor per day. Changing one scene or replacing one
        idea counts as a rewrite. These limits may change. Automated or bulk
        use, or attempts to get around the limits, are not allowed.
      </>
    ),
  },
  {
    heading: 'Pro',
    body: (
      <>
        Pro raises the daily limits and adds My Voice and new ideas for the free
        places in your week, for the period you paid for. It comes with a
        subscription or with a Pro key. A subscription belongs to your account
        and renews by itself, at the price shown when you started it, until you
        cancel it under Settings. After you cancel, no more payments are taken
        and Pro stays on until the end of the period you paid for. When a
        renewal fails, Pro may stay on for a few days while the payment is tried
        again. A key is for one person. Keys that are shared publicly or abused
        may be cancelled. If Pro does not work for you and we cannot fix it,
        contact us about a refund.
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
