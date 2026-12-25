/**
 * One video the whole way, by someone who signs up for it: an idea, hooks, a
 * script, filming, the plan, post texts, results and what they say. Every step
 * is reached from the one before, by the button HookLab offers next. On a
 * computer and on a phone: npm run test:ui:journey
 *
 * The site answers its own requests with its real code; the AI and the database
 * are stand-ins on this computer.
 */
import assert from 'node:assert/strict';

import { startSite } from './site-with-accounts.mjs';
import {
  eventually,
  launchBrowser,
  makeOutput,
  openWindow,
  runJourneys,
} from './ui-tools.mjs';

const output = await makeOutput('journey');
const site = await startSite({ sampleAi: true });
const { supabase } = site;
const browser = await launchBrowser();

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format();
const daysAgo = (days) =>
  new Date(Date.parse(today()) - days * 86_400_000).toISOString().slice(0, 10);

/** Four videos from the weeks before, so there is something to compare with. */
const addEarlierVideos = async (user) => {
  await supabase.db.query(
    `update public.user_preferences set save_results = true where user_id = $1`,
    [user],
  );
  for (const [index, views] of [900, 1000, 1100, 1200].entries()) {
    const day = daysAgo(20 + index * 7);
    await supabase.db.query(
      `with video as (
         insert into public.posted_videos
           (user_id, client_id, title, hook, platform, posted_on)
         values ($1, $2, $3, 'An older first line', 'Instagram Reels', $4)
         returning client_id)
       insert into public.metric_snapshots (user_id, video_id, measured_on, views)
       select $1, client_id, $5, $6 from video`,
      [
        ...[user, `old-${index}`, `Older trip ${index + 1}`, day],
        ...[daysAgo(18 + index * 7), views],
      ],
    );
  }
};

const wholeWay = async (width) => {
  const visitor = await openWindow(browser, {
    ...{ baseURL: site.url, width, output },
  });
  const { page, button, box, heading, fits, toast, go } = visitor;
  const email = `nila-${width}@example.com`;
  const rows = async (table) =>
    (
      await supabase.db.query(
        `select t.* from public.${table} t join auth.users u on u.id = t.user_id
         where u.email = $1`,
        [email],
      )
    ).rows;
  /** The one amber button at the top of the project. */
  const next = (name) =>
    page
      .getByRole('main')
      .getByRole(
        /^(Film|Write post|Continue|Add)/.test(name) ? 'link' : 'button',
        {
          name,
          exact: true,
        },
      );

  // --- A new account, and the questions it starts with ---
  await page.goto('/signup');
  await box('Your name').fill('Nila');
  await box('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('password123');
  await button('Create account').click();
  await page.waitForURL(/\/onboarding/);
  await button('Travel').click();
  await button('Continue').click();
  await button('Skip for now').click();
  await heading(/^Good .*, Nila$/).waitFor();
  await page.getByText(/^Nothing in progress yet\./).waitFor();
  await fits('home-empty');

  // --- An idea becomes a project ---
  await box('What are you creating today?').fill(
    'A night bus to Jaipur, with what it really cost',
  );
  await button('Create a project').click();
  const dialog = page.getByRole('dialog');
  await box(/^(Title|Name)/, dialog).fill('Night bus to Jaipur');
  await button(/^Create/, dialog).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}/);
  const project = new URL(page.url()).pathname;
  await heading('Night bus to Jaipur').waitFor();

  // --- Hooks: nothing is there yet, so that is what comes first ---
  await next('Generate hooks').click();
  await page.getByText('Writing for').waitFor();
  await button('Cut 10 hooks').click();
  const card = page
    .locator('article:visible')
    .filter({ has: page.getByRole('button', { name: 'Use as final hook' }) })
    .first();
  await button('Use as final hook', card).click();
  await page
    .getByRole('button', { name: 'Final hook', exact: true })
    .first()
    .waitFor();
  const [{ hook_text: line }] = await rows('project_hooks');

  // --- A script that opens with it ---
  await page.goto(project);
  await page.getByText(line).first().waitFor();
  await next('Write script').waitFor();
  assert.equal(await button('Write script').count(), 1, 'Offered once');
  await fits('project-with-hook');
  await next('Write script').click();
  await page.waitForURL(/\/studio\/scripts\?new=1/);
  assert.equal(await box(/^Opening line/).inputValue(), line);
  await button('Write the script').click();
  await page.waitForURL(/\?script=/);
  await box('Say').first().waitFor();

  // A day for it, from the project this time.
  await page.goto(project);
  await next('Continue script').waitFor();
  await button('Plan a day').click();
  await page
    .getByRole('dialog')
    .getByLabel(/^Goes online/)
    .first()
    .fill(today());
  await button(/^(Add|Save|Put)/, page.getByRole('dialog')).click();
  await toast('It is in your plan.');
  await next('Continue script').click();

  // --- Filming ---
  // The script leads there too, and asks first whether the words are final.
  await page.getByRole('link', { name: 'Film it', exact: true }).click();
  await button("It's ready to film").click();
  await eventually(async () =>
    assert.equal((await rows('scripts'))[0].status, 'approved'),
  );
  await page.goto(project);
  await next('Film it').click();
  await page.waitForURL(/view=film/);
  await page
    .getByRole('link', { name: 'Shot list' })
    .or(button('Shot list'))
    .first()
    .click();
  const scenes = page.getByRole('checkbox', { name: /^Scene \d+ is filmed$/ });
  await scenes.first().waitFor();
  for (const scene of await scenes.all()) await scene.check();
  await button('Mark the project as recorded').click();
  await toast(/marked as recorded/);
  await fits('filmed');

  // --- Post texts, and posted ---
  await page.goto(project);
  await next('Write post texts').click();
  await page.waitForURL(/view=post/);
  await button('Write for all platforms').click();
  await box(/^(Caption|Description)$/).waitFor();
  await button('Mark as posted').click();
  await page.getByLabel('Posted on').fill(daysAgo(2));
  await page
    .getByLabel('Link to the post')
    .fill('https://www.instagram.com/reel/C9hTq2x/');
  await button('Save').click();
  await page
    .getByText(/is still open in your plan, and so is its project\./)
    .waitFor();
  await fits('posted');
  await button('Mark both as posted').click();
  await toast('“Night bus to Jaipur” is marked as published.');
  assert.equal((await rows('projects'))[0].status, 'published');
  assert.equal((await rows('calendar_entries'))[0].status, 'posted');

  // --- Results: what is known is filled in ---
  await addEarlierVideos((await rows('projects'))[0].user_id);
  await page.reload();
  await page.getByRole('link', { name: 'add its numbers' }).click();
  await page.waitForURL(/tab=results/);
  const form = page.getByRole('dialog', { name: 'Add a posted video' });
  assert.equal(
    await box('Title', form).inputValue(),
    (await rows('scripts'))[0].title,
  );
  assert.equal(
    await form.getByLabel('Day', { exact: true }).inputValue(),
    daysAgo(2),
    'The day it was posted',
  );
  assert.match(
    await form.getByLabel(/^Its address/).inputValue(),
    /reel\/C9hTq2x/,
  );
  await button('Add it', form).click();
  await button('Add numbers').click();
  await box('Views').fill('9000');
  await button('Save numbers').click();
  await eventually(async () => {
    const video = (await rows('posted_videos')).find(
      ({ script_id }) => script_id,
    );
    assert.equal(video.hook, line, 'The exact first line');
    assert.equal(video.project_id, (await rows('projects'))[0].id);
  });
  await fits('results');

  // --- What it says, and Home knows it is done ---
  await page.getByRole('link', { name: 'Your week' }).click();
  await page
    .getByText(/had 9,000 views 2 days after posting, 8\.6 times your usual/)
    .waitFor();
  await fits('week');
  await go('Home');
  await page.getByText(/^Nothing in progress yet\./).waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const passed = await runJourneys(
  {
    'computer: one video, the whole way': () => wholeWay(1440),
    'phone: one video, the whole way': () => wholeWay(375),
  },
  { browser, output, only: process.argv[2] },
);
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
