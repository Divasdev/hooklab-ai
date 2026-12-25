/**
 * From a planned video or a transcript to a published post, in a real browser on
 * a computer and a phone at the same time: npm run test:ui:posts
 *
 * The site answers its own requests with its real code; only the AI and the
 * database are stand-ins on this computer. No real project or quota is touched.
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

const output = await makeOutput('posts');
const site = await startSite({ sampleAi: true });
const { supabase, ai } = site;
const browser = await launchBrowser();
// More is written in here than the free plan allows in one day.
const proKey = await site.createProKey();
const reels = 'Instagram Reels';

const rowsOf = async (table, email) =>
  (
    await supabase.db.query(
      `select t.* from public.${table} t join auth.users u on u.id = t.user_id
       where u.email = $1 order by t.created_at`,
      [email],
    )
  ).rows;
const postsOf = async (email) => (await rowsOf('publish_sets', email))[0];
const versionIn = (row, platform) =>
  row?.versions.find(({ id }) => id === platform);

/** Shortcuts for the posting screens. */
const open = async (width) => {
  const visitor = await openWindow(browser, {
    baseURL: site.url,
    width,
    output,
  });
  const { page, button, box } = visitor;
  await page.addInitScript(
    (key) => localStorage.setItem('hooklab_license_key', key),
    proKey,
  );
  return {
    ...visitor,
    step: (name) =>
      page
        .getByRole('navigation', { name: 'Steps of this script' })
        .getByRole('link', { name })
        .click(),
    on: (platform) =>
      page
        .getByRole('group', { name: 'Platform' })
        .getByRole('button', { name: platform })
        .click(),
    title: page.getByRole('textbox', {
      name: /^(Title|Text on the cover)$/,
    }),
    caption: page.getByRole('textbox', { name: /^(Caption|Description)$/ }),
    script: page.getByRole('textbox', { name: /^Short script for / }),
    offer: (name) => page.getByRole('group', { name: `New ${name}` }),
    saved: (text = 'Saved') => page.getByText(text, { exact: true }).waitFor(),
    copied: () => page.evaluate(() => window.copied),
    /** Asks for one piece again. */
    askFor: async (name, wish = '') => {
      await button(new RegExp(`^(New|Write the) ${name}$`)).click();
      if (wish) await box(/^What should/).fill(wish);
      await button('Write it').click();
    },
    /** Clipboard access differs between browsers, so the page keeps the text. */
    watchCopies: () =>
      page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: async (text) => {
              window.copied = text;
            },
          },
        });
      }),
    writeScript: async (base, topic) => {
      await page.goto(`${base}?new=1`);
      await box(/^What is the video about/).fill(topic);
      await button('Write the script').click();
      await page.waitForURL(/\?script=/);
      return new URL(page.url());
    },
  };
};

const newcomer = async (visitor, email) => {
  const id = await supabase.addUser(email, 'password123', 'Asha');
  await visitor.signIn(email);
  return id;
};

/** Plan, script, posts, own edits, a changed script, files, published. */
const planToPublished = async (width) => {
  const visitor = await open(width);
  const { page, button, box, fits, menuItem, toast, step, on } = visitor;
  const { title, caption, script, offer, saved, askFor } = visitor;
  await visitor.watchCopies();
  const email = `asha-${width}@example.com`;
  const id = await newcomer(visitor, email);
  await supabase.db.query(
    `insert into public.calendar_entries (user_id, title, platform)
     values ($1, 'Jaipur by bus', 'Instagram Reels')`,
    [id],
  );

  // A script written from the plan is the script of that planned video.
  await page.goto('/app/plan');
  await page.getByText('Show them').click();
  await button('More for Jaipur by bus').click();
  await menuItem('Write script').click();
  await box(/^What is the video about/).fill(
    'A weekend in Jaipur by bus, with the real bill',
  );
  await button('Write the script').click();
  await page.waitForURL(/\?script=/);
  await eventually(async () => {
    const [entry] = await rowsOf('calendar_entries', email);
    const [made] = await rowsOf('scripts', email);
    assert.equal(entry.script_id, made.id);
  });
  await page.getByRole('link', { name: 'In your plan, no day yet' }).waitFor();
  await fits('script-steps');

  // A draft asks first. Looking saves nothing.
  await step('Post');
  await button('The words are final').waitFor();
  await fits('post-gate');
  await button('The words are final').click();
  await button('Write for all platforms').waitFor();
  await fits('post-start');
  assert.equal(await postsOf(email), undefined);

  // One request, and each platform gets its own words.
  const asked = ai.requests.length;
  await button('Write for all platforms').click();
  await on('YouTube Shorts');
  await eventually(async () =>
    assert.match(await caption.inputValue(), /YouTube Shorts/),
  );
  await on('TikTok');
  assert.match(await caption.inputValue(), /TikTok/);
  await on(reels);
  assert.match(await caption.inputValue(), /Instagram Reels/);
  assert.equal(await page.getByLabel(/^Heading of slide/).count(), 5);
  assert.ok(ai.requests.length > asked);
  await saved();
  assert.equal((await postsOf(email)).versions.length, 3);
  await fits('post-texts');

  // Another title changes places with the first, so none is lost.
  const first = await title.inputValue();
  await button(/^Use “Sample title 2/).click();
  assert.match(await title.inputValue(), /^Sample title 2/);
  await button(`Use “${first}”`).waitFor();
  await button('Copy cover text').click();
  assert.match(await visitor.copied(), /^Sample title 2/);

  // The creator's own caption stays until they say otherwise.
  await caption.fill('My own words about the bus.');
  await page.getByRole('textbox', { name: 'Hashtags' }).fill('#bus #rtc,');
  await button('Copy caption').click();
  assert.match(
    await visitor.copied(),
    /^My own words about the bus\.\n\n#SampleTag .*#bus #rtc$/,
  );
  await askFor('caption', 'mention the driver');
  await offer('caption')
    .getByText(/mention the driver/)
    .waitFor();
  assert.equal(await caption.inputValue(), 'My own words about the bus.');
  await fits('post-offer');
  await button('Keep mine').click();
  await offer('caption').waitFor({ state: 'hidden' });
  await askFor('caption');
  await button('Use this caption').click();
  assert.match(await caption.inputValue(), /^Sample rewrite/);
  await button('Undo').last().click();
  assert.equal(await caption.inputValue(), 'My own words about the bus.');

  // Too long for the app: it says so and cuts nothing.
  await caption.fill('x'.repeat(2300));
  await page.getByText(/more than Instagram Reels takes \(2200\)/).waitFor();
  await caption.fill('My own words about the bus.');

  // Slides move, go and come back.
  const heading = (number) =>
    page.getByLabel(`Heading of slide ${number}`, { exact: true });
  await heading(1).fill('The bill');
  await button('Move slide 1 down').click();
  assert.equal(await heading(2).inputValue(), 'The bill');
  await button('Delete slide 2').click();
  assert.equal(await page.getByLabel(/^Heading of slide/).count(), 4);
  await button('Undo').last().click();
  assert.equal(await heading(2).inputValue(), 'The bill');
  await saved();

  // The script changes: it says so, and nothing is rewritten by itself.
  await step('Write');
  await box('Say').nth(1).fill('First, look at the bill. I paid 940 rupees.');
  await step('Post');
  await page.getByText(/^The script changed since/).waitFor();
  await fits('post-outdated');
  assert.equal(await caption.inputValue(), 'My own words about the bus.');
  await button('Write new ones').click();
  await button('Use all of them').waitFor();
  assert.equal(await caption.inputValue(), 'My own words about the bus.');
  await fits('post-offers');
  await button('Keep all of mine').click();
  await button('They still fit').click();
  await page
    .getByText(/^The script changed since/)
    .waitFor({ state: 'hidden' });

  // Everything as a file.
  await button('Export and more').click();
  const file = await readFile(
    await visitor.download(
      () => menuItem('Download all platforms').click(),
      'posts.md',
    ),
    'utf8',
  );
  for (const text of ['## TikTok', '## YouTube Shorts', 'My own words']) {
    assert.ok(file.includes(text), `The file has ${text}`);
  }

  // Checked, posted by hand, and the plan is told on request.
  await page.getByRole('checkbox', { name: /^Cover chosen/ }).check();
  await page.getByLabel('Something to check').fill('Ask the driver first');
  await button('Add to Checklist').click();
  await page.getByRole('checkbox', { name: 'Ask the driver first' }).check();
  await button('Mark as posted').click();
  await box(/^Link to the post/).fill('not a link');
  await button('Save').click();
  await page.getByText(/^That is not a web address/).waitFor();
  await box(/^Link to the post/).fill('instagram.com/reel/abc');
  await button('Save').click();
  const link = page.getByRole('link', { name: 'Open the post' });
  assert.equal(
    await link.getAttribute('href'),
    'https://instagram.com/reel/abc',
  );
  await button('Mark it posted in the plan').click();
  await toast('Marked as posted in your plan.');
  await fits('post-posted');
  await saved();
  await eventually(async () => {
    const [entry] = await rowsOf('calendar_entries', email);
    assert.equal(entry.status, 'posted');
    const version = versionIn(await postsOf(email), reels);
    assert.equal(version.posted.url, 'https://instagram.com/reel/abc');
    assert.equal(version.checklist.filter(({ done }) => done).length, 2);
  });

  // The short version becomes a script of its own, and only one.
  const postUrl = page.url();
  const short = await script.inputValue();
  for (let time = 0; time < 2; time += 1) {
    await button('Make it a script to film').click();
    await page.waitForURL((url) => !url.search.includes('view=post'));
    assert.equal(await box('Say').first().inputValue(), short.split('\n\n')[0]);
    await page.goBack();
    await button('Make it a script to film').waitFor();
  }
  assert.equal((await rowsOf('scripts', email)).length, 2);

  // Still there tomorrow, and nobody else can see it.
  await page.reload();
  await on(reels);
  await eventually(async () =>
    assert.equal(await caption.inputValue(), 'My own words about the bus.'),
  );
  await visitor.signOut();
  const other = `ravi-${width}@example.com`;
  await newcomer(visitor, other);
  await page.goto(postUrl);
  await visitor.heading('Script not found').waitFor();
  assert.equal(await page.getByText('My own words').count(), 0);

  // Deleting says what goes along.
  await visitor.signOut();
  await visitor.signIn(email);
  await page.goto(postUrl.replace('&view=post', ''));
  await button('Export and more').click();
  await menuItem('Delete script').click();
  await page.getByText(/its filming notes and its post texts/).waitFor();
  await button('Delete script').click();
  await page.waitForURL((url) => !url.search);
  assert.equal(await postsOf(email), undefined);
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** Late replies, two tabs, and a connection that comes and goes. */
const lateAndTwice = async () => {
  const visitor = await open(1024);
  const { page, button, step, on, caption, saved, toast, fits } = visitor;
  const email = 'late@example.com';
  await newcomer(visitor, email);
  const second = await visitor.writeScript('/studio/scripts', 'The slow train');
  const first = await visitor.writeScript('/studio/scripts', 'The night bus');
  const toPosts = async () => {
    await step('Post');
    await button('The words are final').click();
    await button('Write for all platforms').waitFor();
  };
  await toPosts();

  let letGo;
  await page.route('**/api/studio', async (route) => {
    await new Promise((resolve) => (letGo = resolve));
    await route.continue();
  });
  // Another script is open when the texts arrive.
  await button('Write for all platforms').click();
  await page.getByText(/^Writing the post texts/).waitFor();
  await page.getByRole('link', { name: 'Scripts', exact: true }).last().click();
  await page
    .getByRole('main')
    .getByRole('link', { name: /slow train/ })
    .click();
  await toPosts();
  letGo();
  await toast(/^The post texts for “.*night bus.*” are written/);
  await on(reels);
  assert.equal(await caption.inputValue(), '', 'Not in the wrong script');
  assert.equal(await postsOf(email), undefined);
  await button('Open').click();
  await page.waitForURL(
    (url) =>
      url.searchParams.get('script') === first.searchParams.get('script'),
  );
  await on(reels);
  await eventually(async () =>
    assert.match(await caption.inputValue(), /Instagram Reels/),
  );
  await saved();

  // Typed while waiting: the reply fills the rest and shows this one first.
  await page.goto(`${second}&view=post`);
  await button('Write for all platforms').click();
  await on(reels);
  await caption.fill('Typed meanwhile');
  letGo();
  await visitor.offer('caption').waitFor();
  assert.equal(await caption.inputValue(), 'Typed meanwhile');
  assert.match(await visitor.title.inputValue(), /^Sample title/);
  // It is still offered after a reload.
  await saved();
  await page.reload();
  await visitor.offer('caption').waitFor();
  await button('Use this caption').click();
  await page.unroute('**/api/studio');
  await saved();

  // Two tabs change the same post: both changes stay.
  const tab = await visitor.context.newPage();
  await tab.goto(page.url());
  const theirs = tab.getByRole('textbox', { name: 'Caption', exact: true });
  await eventually(async () => assert.notEqual(await theirs.inputValue(), ''));
  await theirs.fill('From the other tab');
  await tab.getByText('Saved', { exact: true }).waitFor();
  await visitor.title.fill('From this tab');
  await eventually(async () => {
    const rows = await rowsOf('publish_sets', email);
    const both = rows
      .map((row) => versionIn(row, reels))
      .find(({ title }) => title === 'From this tab');
    assert.equal(both?.caption, 'From the other tab');
  });
  await eventually(async () =>
    assert.equal(await caption.inputValue(), 'From the other tab'),
  );
  await tab.close();

  // No connection: it says so, keeps the words, and catches up.
  await visitor.context.route('**/rest/v1/publish_sets*', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.abort(),
  );
  await caption.fill('Typed in the tunnel');
  await page.getByText('Not saved', { exact: true }).waitFor();
  await fits('post-offline');
  await visitor.context.unroute('**/rest/v1/publish_sets*');
  await page.reload();
  await eventually(async () =>
    assert.equal(await caption.inputValue(), 'Typed in the tunnel'),
  );
  await eventually(async () =>
    assert.match(
      JSON.stringify(await rowsOf('publish_sets', email)),
      /Typed in the tunnel/,
    ),
  );

  // Without the AI everything can still be written by hand.
  await page.route('**/api/studio', (route) => route.abort());
  await visitor.askFor('short script');
  await page.getByRole('alert').first().waitFor();
  await visitor.script.fill('My own ending.');
  await saved();
  await page.unroute('**/api/studio');

  // A reply for someone who signed out reaches nobody.
  await page.route('**/api/studio', async (route) => {
    await new Promise((resolve) => (letGo = resolve));
    await route.continue();
  });
  await visitor.askFor('cover text');
  await eventually(() => assert.ok(letGo));
  await visitor.signOut();
  letGo();
  await page.waitForTimeout(500);
  assert.equal(
    await page.evaluate(() => localStorage.getItem('hooklab_post_drafts')),
    null,
  );
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** Without an account, from something that was recorded already. */
const fromTranscript = async (width) => {
  const visitor = await open(width);
  const { page, button, box, fits, caption, saved, on, heading } = visitor;
  await page.goto('/app/scripts');
  await page.getByRole('link', { name: 'Paste its transcript' }).click();
  await box('Transcript').fill('Too short');
  assert.ok(await button('Go on to the posts').isDisabled());
  await box('Transcript').fill('word '.repeat(2600));
  await page.getByText(/characters too long/).waitFor();
  await fits('transcript-too-long');
  await box('Transcript').fill(
    [
      ...['1', '00:00:01,000 --> 00:00:04,000', 'We took the night bus.', ''],
      ...['2', '00:00:04,000 --> 00:00:09,000', 'The driver sang all the way.'],
    ].join('\n'),
  );
  await page.reload();
  await eventually(async () =>
    assert.match(await box('Transcript').inputValue(), /The driver sang/),
  );
  await box(/^Name/).fill('Bus talk');
  await fits('transcript-new');
  await button('Go on to the posts').dblclick();
  await page.waitForURL(/transcript=(?!new)/);
  const url = page.url();
  const sets = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('hooklab_posts')));
  assert.equal((await sets()).length, 1, 'Pressed twice, made once');
  assert.doesNotMatch((await sets())[0].transcript, /-->/);

  await button('Write for all platforms').click();
  await on(reels);
  await eventually(async () =>
    assert.match(await caption.inputValue(), /Instagram Reels/),
  );
  await saved('Saved in this browser');
  await fits('transcript-posts');

  // The transcript can be changed, but not emptied.
  await button('Transcript').click();
  const words = page.getByRole('textbox', { name: 'What is said' });
  await words.fill('');
  await page.getByText(/^A transcript needs some words/).waitFor();
  await words.fill('We took the night bus, and the driver sang to all of us.');
  await page.getByText(/^The transcript changed since/).waitFor();
  await fits('transcript-open');
  await button('They still fit').click();
  await saved('Saved in this browser');

  await page.goto('/app/scripts');
  await heading('From transcripts').waitFor();
  await fits('transcript-list');
  await page.getByRole('link', { name: /Bus talk/ }).click();
  await button('Delete').click();
  await button('Delete transcript').click();
  await page.waitForURL((now) => !now.search);
  assert.deepEqual(await sets(), []);
  await page.goto(url);
  await heading('Transcript not found').waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const passed = await runJourneys(
  {
    'computer: plan to published': () => planToPublished(1440),
    'phone: plan to published': () => planToPublished(375),
    'late replies, two tabs, no connection': lateAndTwice,
    'tablet: from a transcript': () => fromTranscript(768),
    'phone: from a transcript': () => fromTranscript(375),
  },
  { browser, output, only: process.argv[2] },
);
assert.deepEqual(ai.blocked, [], 'Nothing on the internet was asked');
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
