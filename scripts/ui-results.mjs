/**
 * From a platform's file to the next idea, in a real browser: npm run
 * test:ui:results
 *
 * The site answers its own requests with its real code; only the AI and the
 * database are stand-ins on this computer. The example files are made up.
 */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { startSite } from './site-with-accounts.mjs';
import {
  eventually,
  launchBrowser,
  makeOutput,
  openWindow,
  runJourneys,
} from './ui-tools.mjs';

const output = await makeOutput('results');
const site = await startSite({ sampleAi: true });
const { supabase, ai } = site;
const browser = await launchBrowser();
const example = (name) => `scripts/fixtures/results/example-${name}.csv`;
const home = '/app/library?tab=results';

/** Every window lives on the same day, so ages and weeks are known. */
const open = async (width) => {
  const visitor = await openWindow(browser, {
    baseURL: site.url,
    width,
    output,
  });
  const { page, button, box } = visitor;
  await page.clock.setFixedTime(new Date('2026-12-25T10:00:00'));
  const link = (name, scope = page) =>
    scope.getByRole('link', { name, exact: typeof name === 'string' });
  return {
    ...visitor,
    link,
    select: (name) => page.getByRole('combobox', { name, exact: true }),
    row: (name) => page.getByRole('button', { name }),
    choose: async (path) => {
      await page.getByLabel('File with your results').setInputFiles(path);
    },
    summary: (text) => page.getByRole('status').filter({ hasText: text }),
    fillNumbers: async (numbers) => {
      for (const [name, value] of Object.entries(numbers)) {
        await box(name).fill(value);
      }
      await button('Save numbers').click();
    },
  };
};

const rowsOf = async (table, email) =>
  (
    await supabase.db.query(
      `select t.* from public.${table} t
       join auth.users u on u.id = t.user_id where u.email = $1`,
      [email],
    )
  ).rows;

const profile = {
  type: 'travel',
  niche: 'Budget travel',
  platform: 'TikTok',
  language: 'English',
  goal: 'grow',
};

/** Ten made-up videos: question openings mostly did well, claims did not. */
const patternFile = [
  'Title,Platform,Posted on,Address,First line,Hook style,Purpose,Length in seconds,Numbers from,Views',
  ...[
    ['Night train', 'QUESTION HOOK', '2026-12-01', 9000],
    ['Step well', 'QUESTION HOOK', '2026-12-03', 8200],
    ['Real bill', 'QUESTION HOOK', '2026-12-05', 12_400],
    ['Wrong bus', 'QUESTION HOOK', '2026-12-08', 3900],
    ['Hostel rules', 'BOLD CLAIM', '2026-12-02', 4100],
    ['Packing', 'BOLD CLAIM', '2026-12-04', 3800],
    ['Street food', 'BOLD CLAIM', '2026-12-07', 4000],
    ['Bargaining', 'BOLD CLAIM', '2026-12-09', 1500],
    ['Sunrise', 'CURIOSITY GAP', '2026-12-10', 4200],
    ['Map trick', '', '2026-12-11', 4300],
  ].map(([title, style, day, views], index) => {
    const looked = new Date(`${day}T12:00:00Z`);
    looked.setUTCDate(looked.getUTCDate() + 7);
    return [
      title,
      'TikTok',
      day,
      `https://www.tiktok.com/@example/video/${7_400_000 + index}`,
      `${title}: what is it really like?`,
      style,
      index % 2 ? 'Reach new people' : '',
      20 + index * 3,
      looked.toISOString().slice(0, 10),
      views,
    ].join(',');
  }),
].join('\n');
const pattern = join(output, 'pattern.csv');
await writeFile(pattern, patternFile);

const importPattern = async ({ page, button, choose, summary }) => {
  await page.goto(`${home}&view=import`);
  await choose(pattern);
  await summary('10 new videos, 0 to update').waitFor();
  await button('Add 10 videos').click();
  await page.getByText('10 videos added, 0 updated.').waitFor();
};

/** A guest: the old list, three platforms' files, corrections, a way back. */
const guest = async (width) => {
  const visitor = await open(width);
  const { page, button, box, link, select, row, choose, summary, fits } =
    visitor;
  await page.goto(home);
  await page.evaluate(() =>
    localStorage.setItem(
      'hooklab_results',
      JSON.stringify([
        {
          id: 'old',
          text: 'From before there were numbers',
          framework: 'BOLD CLAIM',
          platform: 'TikTok',
          day: '2026-12-02',
          views: 400,
        },
      ]),
    ),
  );
  await page.goto(`${home}&view=videos`);
  await row(/^From before there were numbers/).waitFor();
  await row(/^From before there were numbers/).click();
  await button('Delete').click();
  await visitor.toast('was deleted');
  await page.reload();
  await page.getByText('Add what you posted, and see what works').waitFor();
  await fits('empty');

  // YouTube Studio: everything guessed, and the total isn't a video.
  await link('Import a file').click();
  await page.waitForURL(/view=import/);
  await choose({
    name: 'results.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('PK\u0003\u0004'),
  });
  await page.getByRole('alert').first().waitFor();
  await choose(example('youtube-studio'));
  await page.getByText('This row is a total, not a video.').waitFor();
  assert.equal(await select('What "Views" is').inputValue(), 'views');
  assert.equal(await select('What "Impressions" is').inputValue(), '');
  await page.getByLabel('The numbers are from').fill('2026-12-15');
  await fits('import');
  const added = /^Add \d+ videos?$/;
  await button(added).click();
  await page.getByText(/videos? added, 0 updated/).waitFor();
  await fits('imported');

  // TikTok leaves the year out, and Instagram the order of day and month.
  await choose(example('tiktok'));
  await page
    .getByText(/has no year/)
    .first()
    .waitFor();
  await button(/^Nothing to save/).waitFor();
  await button('2026').click();
  await button(added).click();
  await page.getByText(/videos? added, 0 updated/).waitFor();
  await choose(example('instagram'));
  await page
    .getByText(/can be two different days/)
    .first()
    .waitFor();
  await fits('import-questions');
  await button('The month (12/31)').click();
  await button(added).click();
  await page.getByText(/videos? added, 0 updated/).waitFor();

  // The same file once more adds nothing; other numbers are a choice.
  await choose(example('youtube-studio'));
  await page.getByLabel('The numbers are from').fill('2026-12-15');
  await button('Nothing to save').waitFor();
  await page.getByLabel('The numbers are from').fill('2026-12-20');
  await button(/^Update \d+ videos$/).waitFor();
  await button('Leave them as they are').click();
  await button('Nothing to save').waitFor();

  // A video by hand. The same one again is noticed.
  await link('Back to results').click();
  await button('Add a video').click();
  const dialog = page.getByRole('dialog', { name: 'Add a posted video' });
  await button('Add it', dialog).click();
  await dialog.getByText(/^Give the video a name/).waitFor();
  await box('Title', dialog).fill('Typed in');
  await box('Its address (optional)', dialog).fill(
    'https://youtu.be/exAmple0001',
  );
  await button('Add it', dialog).click();
  await dialog.getByText(/which is here already/).waitFor();
  await box('Its address (optional)', dialog).fill('');
  await dialog.getByLabel('Day', { exact: true }).fill('2026-12-10');
  await fits('add');
  await button('Add it', dialog).click();
  await page.waitForURL(/view=videos&video=/);
  const address = page.url();

  // Numbers: a mistake, a correction, a day deleted and brought back.
  await button('Add numbers').click();
  await visitor.fillNumbers({ Views: 'many' });
  await page.getByText(/^Write it as a number/).waitFor();
  await visitor.fillNumbers({ Views: '1,250', 'Followers gained': '-3' });
  await row(/^Typed in.*1,250 views/).waitFor();
  await button(/^Correct the numbers of/).click();
  await visitor.fillNumbers({ Views: '12.5K' });
  await row(/^Typed in.*12,500 views/).waitFor();
  await button(/^Delete the numbers of/).click();
  await row(/^Typed in.*No numbers yet/).waitFor();
  await button('Undo').last().click();
  await row(/^Typed in.*12,500 views/).waitFor();
  await button('Average').click();
  await fits('video');
  await page.goto('/app/library?tab=hooks');
  await page.goto(address);
  await button('Correct the numbers of Fri, 25 Dec').waitFor();
  await link('Your week').click();
  await page.waitForURL(/view=review/);
  await page.goBack();
  await button('Correct the numbers of Fri, 25 Dec').waitFor();

  // The table out, and in again without a change.
  const file = await visitor.download(async () => {
    await button('More for results').click();
    await visitor.menuItem('Download as a table (CSV)').click();
  }, 'results.csv');
  assert.match(await readFile(file, 'utf8'), /Typed in.*12500/);
  await page.goto(`${home}&view=import`);
  await choose(file);
  await button('Nothing to save').waitFor();
  await summary(/0 new videos, 0 to update/).waitFor();

  // Nobody is asked about an account they don't have.
  assert.equal(await page.getByText('Keep your results in').count(), 0);
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** Consent, a broken connection, next steps, a second device, moving back. */
const account = async (width) => {
  const visitor = await open(width);
  const { page, button, link, row, choose, fits } = visitor;
  const email = `asha-${width}@example.com`;
  await supabase.addUser(email, 'password123', 'Asha');
  await visitor.signIn(email);
  await importPattern(visitor);
  await page.goto(home);
  await page.getByText('Keep your results in your account?').waitFor();
  assert.deepEqual(await rowsOf('posted_videos', email), [], 'Asked first');
  await fits('question');

  // It fails, nothing is lost, and the next press does it.
  supabase.failing.add('metric_snapshots');
  await button('Keep them in my account').click();
  await visitor.toast(/account/);
  await button('Keep them in my account').waitFor();
  supabase.failing.clear();
  await button('Keep them in my account').click();
  await visitor.toast('Your results are in your account now.');
  assert.equal((await rowsOf('posted_videos', email)).length, 10);
  assert.equal((await rowsOf('metric_snapshots', email)).length, 10);

  // Next steps name their records, and the invented figure never shows.
  await page.goto(`${home}&view=review&week=2026-12-18`);
  await page
    .getByText(/3 times your usual/)
    .first()
    .waitFor();
  await button('Suggest next steps').click();
  await page.getByText(/^Sample step: film another one/).waitFor();
  assert.equal(await page.getByText('987654').count(), 0);
  await fits('week');
  await page.reload();
  await page.getByText(/^Sample step: film another one/).waitFor();
  assert.ok(
    ai.requests.every(
      ({ system, user }) => !/@example\.com/.test(system + user),
    ),
    'No email address goes to the AI',
  );

  // What a file brings while the connection breaks is finished later.
  await page.goto(`${home}&view=import`);
  await choose(example('youtube-studio'));
  await button(/^Add \d/).waitFor();
  supabase.failing.add('metric_snapshots');
  await button(/^Add \d/).click();
  await page.getByText(/^Saving broke off/).waitFor();
  supabase.failing.clear();
  await button(/^(Add \d|Update \d)/).click();
  await page.getByText(/^3 videos added/).waitFor();
  const names = (await rowsOf('posted_videos', email)).map(
    ({ title }) => title,
  );
  assert.equal(names.length, 13);
  assert.equal(new Set(names).size, names.length, 'Nothing twice');

  // A posted video of the plan is one press away from its numbers.
  const { rows } = await supabase.db.query(
    `insert into public.calendar_entries (user_id, client_id, title, platform, status, post_day)
     select id, 'planned', 'Planned and posted', 'TikTok', 'posted', '2026-12-19'
     from auth.users where email = $1 returning id`,
    [email],
  );
  assert.equal(rows.length, 1);
  await page.goto(home);
  await button('Add it: Planned and posted').click();
  const dialog = page.getByRole('dialog', { name: 'Add a posted video' });
  await eventually(async () =>
    assert.equal(
      await dialog.getByRole('textbox', { name: 'Title' }).inputValue(),
      'Planned and posted',
    ),
  );
  await button('Add it', dialog).click();
  await link('In your plan').waitFor();
  await eventually(async () =>
    assert.ok(
      (await rowsOf('posted_videos', email)).some(
        (video) => video.calendar_entry_id === 'planned',
      ),
    ),
  );

  // Another device has it too, and back in the browser it is gone from there.
  const second = await open(1024);
  await supabase.db.query(
    `update public.creator_profiles set creator_type = 'travel',
       niche = 'budget trips', preferred_platforms = '{Instagram Reels}',
       preferred_languages = '{English}'
     where user_id = (select id from auth.users where email = $1)`,
    [email],
  );
  await second.signIn(email);
  // Also when it opens another page first: Pro is told what did well.
  await second.page.evaluate(
    (key) => localStorage.setItem('hooklab_license_key', key),
    await site.createProKey(),
  );
  const sent = second.page.waitForRequest(
    (request) =>
      request.url().endsWith('/api/studio') && request.method() === 'POST',
  );
  await second.page.goto('/app/ask', { waitUntil: 'networkidle' });
  await second.box('Your question').fill('What should I film next?');
  await second.button('Send').click();
  assert.equal(
    (await sent).postDataJSON().creator.reasons?.[0],
    '“Question hook” openings did well: 3 of 4',
  );
  await second.page.goto(`${home}&view=videos`);
  await second.row(/^Planned and posted/).waitFor();
  await second.fits('second-device');
  await second.context.close();
  await page.goto('/settings#data');
  await button('Move them back to this browser').click();
  await visitor.toast('Your results stay in this browser.');
  assert.deepEqual(await rowsOf('posted_videos', email), []);
  await page.goto(`${home}&view=videos`);
  await row(/^Planned and posted/).waitFor();

  // The next person on this computer sees none of it.
  await visitor.signOut();
  await page.goto(home);
  await page.getByText('Add what you posted, and see what works').waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** An imported result changes the next idea, and the idea says so. */
const nextIdea = async (width) => {
  const visitor = await open(width);
  const { page, button, select, link, fits } = visitor;
  await page.goto('/app');
  await page.evaluate(
    (value) =>
      localStorage.setItem('hooklab_creator_profile', JSON.stringify(value)),
    profile,
  );
  await importPattern(visitor);
  await link('See what works').click();
  await page.getByText('“Question hook” openings did well: 3 of 4.').waitFor();

  // The chart, its table, and what is left out with its count.
  await button(/^Question hook\s*4 videos\s*8,600/).click();
  await link('Night train').first().waitFor();
  await page
    .getByText(/^Too few to say, under 4 videos: Curiosity gap/)
    .waitFor();
  await page.getByText(/^Left out: 1 video whose hook style/).waitFor();
  await fits('insights');
  await button('Show as a table').click();
  await page.getByRole('cell', { name: 'Too few' }).waitFor();
  await fits('insights-table');
  await select('Number').selectOption('likes');
  await page.getByText('Too little to say. A group is shown from').waitFor();

  // Without Pro an idea is made without them; with Pro it names its reason.
  const because = page.getByText(
    'Because “Question hook” openings did well: 3 of 4.',
  );
  await page.goto('/app');
  await button('Get ideas').click();
  await page.getByRole('article').first().waitFor();
  assert.equal(await because.count(), 0);
  const key = await site.createProKey();
  await page.evaluate((value) => {
    localStorage.setItem('hooklab_license_key', value);
    // The sample AI has only one set of titles, and none may come twice.
    localStorage.removeItem('hooklab_ideas_today');
  }, key);
  await page.reload();
  await button('Get ideas').click();
  await because.waitFor();
  assert.ok(
    ai.requests.some(({ system }) =>
      system.includes('“Question hook” openings did well: 3 of 4'),
    ),
  );
  await fits('because');
  await button('Save idea').first().click();
  await page.goto('/app/library?tab=ideas');
  await because.waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const passed = await runJourneys(
  {
    'phone: guest': () => guest(375),
    'computer: guest': () => guest(1440),
    // One after the other: both make the database fail for a moment.
    'computer and phone: account': async () => {
      await account(1440);
      await account(375);
    },
    'phone: next idea': () => nextIdea(375),
    'tablet: next idea': () => nextIdea(768),
    'computer: next idea': () => nextIdea(1440),
  },
  { browser, output, only: process.argv[2] },
);
assert.deepEqual(ai.blocked, [], 'Nothing on the internet was asked');
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
