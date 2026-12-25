/**
 * The calendar outside its own page: the start page, today, projects, ideas,
 * and a guest's plan that comes along to an account, in a real browser at four
 * widths: npm run test:ui:planned
 *
 * The site answers its own requests with its real code; only the AI and the
 * database are stand-ins on this computer.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { startSite } from './site-with-accounts.mjs';
import {
  eventually,
  launchBrowser,
  makeOutput,
  openWindow,
  runJourneys,
} from './ui-tools.mjs';

const output = await makeOutput('planned');
const site = await startSite({ sampleAi: true });
const { supabase, ai } = site;
const browser = await launchBrowser();
const open = (width) =>
  openWindow(browser, { baseURL: site.url, width, output });

const entriesOf = async (email) =>
  (
    await supabase.db.query(
      `select e.* from public.calendar_entries e
       join auth.users u on u.id = e.user_id where u.email = $1
       order by e.title`,
      [email],
    )
  ).rows;

/** The day on this computer, which is also the browser's. */
const today = new Date().toLocaleDateString('en-CA');
const idea = (title) => ({
  title,
  angle: 'The real bill',
  hook: 'Ye bus mat lena.',
  format: 'Walk and talk',
  shots: ['Ticket'],
  effort: 'quick',
});
const profile = {
  type: 'travel',
  niche: 'Budget trips',
  platform: 'TikTok',
  language: 'Hinglish',
  goal: 'grow',
};

/** A project and a saved idea get a day, and show up where work starts. */
const planFromWork = async (width) => {
  const visitor = await open(width);
  const { page, button, box, fits, heading, menuItem, toast } = visitor;
  const email = `asha-${width}@example.com`;
  const user = await supabase.addUser(email, 'password123', 'Asha');
  await visitor.signIn(email);
  await heading('Continue working').waitFor();
  assert.equal(await heading('This week').count(), 0, 'Nothing is planned');

  const { rows } = await supabase.db.query(
    `insert into public.projects (user_id, title, platform)
     values ($1, 'Night bus to Jaipur', 'TikTok') returning id`,
    [user],
  );
  await page.goto(`/projects/${rows[0].id}`);
  await button('Plan a day').click();
  const dialog = page.getByRole('dialog', { name: 'Plan a video' });
  assert.equal(await box('Video', dialog).inputValue(), 'Night bus to Jaipur');
  await button('Today', dialog).click();
  await dialog.locator('button[type=submit]').click();
  await toast('It is in your plan.');
  const planned = page.getByRole('link', { name: /^Planned for / });
  await planned.waitFor();
  await fits('project');
  await planned.click();
  await page.waitForURL(/\/app\/plan\?entry=/);
  await page.getByRole('dialog', { name: 'Planned video' }).waitFor();

  // An idea of one's own, planned from its card. A second time isn't offered.
  await page.goto('/app/library?tab=ideas');
  await supabase.db.query(
    `insert into public.saved_ideas (user_id, client_id, title, effort)
     values ($1, 'idea-1', 'What the bill really was', 'quick')`,
    [user],
  );
  await page.reload();
  const more = page.getByRole('button', { name: /^More/ }).last();
  await more.click();
  await menuItem('Plan a day').click();
  await dialog.getByLabel('Film it on').fill(today);
  // The connection drops: it says so, and trying again stores it once.
  const calendar = '**/rest/v1/calendar_entries*';
  await page.route(calendar, (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  );
  await dialog.locator('button[type=submit]').click();
  await page.getByText(/^Couldn't reach your account/).waitFor();
  assert.equal((await entriesOf(email)).length, 1);
  await page.unroute(calendar);
  await button('Try again').click();
  await eventually(async () =>
    assert.equal((await entriesOf(email)).length, 2),
  );
  await eventually(async () => {
    await page.keyboard.press('Escape');
    await more.click();
    await menuItem('See it in your plan').waitFor({ timeout: 500 });
  });
  await page.keyboard.press('Escape');

  // The start page: what is left to do, with a way to each.
  await page.goto('/dashboard');
  const week = page.getByRole('region', { name: 'This week' });
  await week.getByText('Film today').waitFor();
  await week.getByText('Post today').waitFor();
  assert.equal(await week.getByRole('listitem').count(), 2);
  await fits('dashboard');
  await week.getByRole('link', { name: 'What the bill really was' }).click();
  await page.waitForURL(/entry=idea%3Aidea-1/);

  // The project goes; its video stays planned, as the question says.
  await page.goto(`/projects/${rows[0].id}`);
  await button('More actions').click();
  await menuItem('Delete…').click();
  await page.getByText(/its planned videos and the hooks/).waitFor();
  await button('Delete project').click();
  await page.waitForURL(/\/projects$/);
  const left = await entriesOf(email);
  assert.deepEqual(
    left.map(({ title, project_id: project }) => [title, project]),
    [
      ['Night bus to Jaipur', null],
      ['What the bill really was', null],
    ],
  );

  assert.deepEqual(visitor.errors, []);
};

/** A guest's plan from before the calendar: seen, used, and taken along. */
const guestPlan = async (width) => {
  const visitor = await open(width);
  const { page, button, fits, heading, menuItem } = visitor;
  await page.goto('/app');
  await page.evaluate(
    ([guest, week]) => {
      localStorage.setItem('hooklab_creator_profile', JSON.stringify(guest));
      localStorage.setItem('hooklab_week_plan', JSON.stringify(week));
    },
    [
      profile,
      {
        theme: 'One trip',
        startDay: today,
        videos: [
          {
            ...idea('The wrong bus'),
            id: 'v1',
            purpose: 'reach',
            day: today,
            status: 'todo',
          },
        ],
      },
    ],
  );
  await page.reload();
  const part = page.getByRole('region', { name: 'In your plan for today' });
  await button(/^Mark filmed/, part).click();
  await button(/^Mark posted/, part).waitFor();
  await fits('today');
  await button('More for The wrong bus', part).click();
  await menuItem('Write hooks').click();
  await page.waitForURL(/\/app\/create/);
  await page.goBack();
  await part.waitFor();

  // Storage full: the change is refused and the plan stays as it was.
  await page.evaluate(() => {
    Storage.prototype.realSet = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('QuotaExceededError');
    };
  });
  await button(/^Mark posted/, part).click();
  await page.getByText(/storage is full/).waitFor();
  await button(/^Mark posted/, part).waitFor();
  await page.evaluate(() => {
    Storage.prototype.setItem = Storage.prototype.realSet;
  });

  // The backup holds it, and an account can take it over once.
  await page.goto('/app/you');
  const file = await visitor.download(
    () => button('Save a backup').click(),
    'backup.json',
  );
  assert.match(await readFile(file, 'utf8'), /"hooklab_calendar"/);
  const email = `ravi-${width}@example.com`;
  await supabase.addUser(email, 'password123', 'Ravi');
  await visitor.signIn(email);
  await page
    .getByText(/This browser has 1 planned video from before/)
    .waitFor();
  await fits('import');
  await button('Import existing data').click();
  await page.getByText(/Copied 1 item into your account/).waitFor();
  await heading('This week').waitFor();
  const [entry] = await entriesOf(email);
  assert.deepEqual(
    [entry.client_id, entry.status, entry.post_day],
    ['week:v1', 'filmed', today],
  );
  await page.goto('/settings');
  await page.getByText(/^One file with your profile/).waitFor();
  await fits('settings');

  // Posted videos leave the list; signing out shows the guest's own plan.
  await page.goto('/dashboard');
  await supabase.db.query(
    `update public.calendar_entries set status = 'posted' where id = $1`,
    [entry.id],
  );
  await page.reload();
  await heading('Continue working').waitFor();
  assert.equal(await heading('This week').count(), 0);
  await visitor.signOut();
  await page.goto('/app');
  await button(/^Mark posted/, part).waitFor();
  assert.deepEqual(visitor.errors, []);
};

const passed = await runJourneys(
  {
    'work on a computer': () => planFromWork(1440),
    'work on a phone': () => planFromWork(375),
    'guest on a tablet': () => guestPlan(768),
    'guest on a laptop': () => guestPlan(1024),
  },
  { browser, output, only: process.argv[2] },
);
assert.deepEqual(ai.blocked, [], 'Nothing on the internet was asked');
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
