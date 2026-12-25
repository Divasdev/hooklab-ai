/**
 * From an idea to a finished script, in a real browser on a computer and a
 * phone at the same time: npm run test:ui:studio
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

const output = await makeOutput('studio');
const site = await startSite({ sampleAi: true });
const { supabase, ai } = site;
const browser = await launchBrowser();
const open = (width) =>
  openWindow(browser, { baseURL: site.url, width, output });

const rows = async (table, email) =>
  (
    await supabase.db.query(
      `select t.* from public.${table} t join auth.users u on u.id = t.user_id
       where u.email = $1 order by t.created_at`,
      [email],
    )
  ).rows;

/** A Hinglish travel creator who posts Reels. */
const addTraveller = async (email) => {
  const id = await supabase.addUser(email, 'password123', 'Asha');
  await supabase.db.query(
    `update public.creator_profiles set creator_type = 'travel',
       niche = 'budget trips', preferred_platforms = '{Instagram Reels}',
       preferred_languages = '{Hinglish}' where user_id = $1`,
    [id],
  );
};

const hookCards = ({ page }) =>
  page
    .locator('article:visible')
    .filter({ has: page.getByRole('button', { name: 'More actions' }) });
const scene = ({ page }, number) =>
  page.getByRole('listitem', { name: new RegExp(`^Scene ${number},`) });

/** Idea, two hooks, an edit, a script, one scene, a version, an export. */
const ideaToScript = async (width) => {
  const visitor = await open(width);
  const { page, button, box, heading, go, fits, menuItem } = visitor;
  const email = `asha-${width}@example.com`;
  await addTraveller(email);
  await visitor.signIn(email);

  // An idea about this weekend, in the creator's language.
  await go('Ideas');
  await box(/Anything happening today/).fill('In Jaipur this weekend');
  await button(/^(Get|New) ideas$/).click();
  const ideas = page
    .locator('article:visible')
    .filter({ has: page.getByRole('button', { name: 'Write hooks' }) });
  await ideas.first().waitFor();
  assert.ok(
    ai.requests.some(
      ({ system, user }) =>
        /Hinglish/.test(system) && /Jaipur this weekend/.test(user),
    ),
  );
  const title = await ideas.first().getByRole('heading').innerText();
  assert.match(title, /Jaipur/);

  // One other idea is replaced; this one and the rest stay.
  const titles = () => ideas.getByRole('heading').allInnerTexts();
  const before = await titles();
  await button('More for this idea', ideas.nth(1)).click();
  await menuItem(/^Another/)
    .first()
    .click();
  await eventually(async () => {
    const after = await titles();
    assert.notEqual(after[1], before[1]);
    assert.deepEqual(after.toSpliced(1, 1), before.toSpliced(1, 1));
  }, 8000);

  // Pressing it twice makes one project.
  for (const again of [false, true]) {
    if (again) await page.goto('/app');
    await button('More for this idea', ideas.first()).click();
    await menuItem(/project/)
      .first()
      .click();
    await page.waitForURL(/\/projects\/[0-9a-f-]{36}/);
  }
  const projects = await rows('projects', email);
  assert.equal(projects.length, 1, 'One idea, one project');
  const projectUrl = new URL(page.url()).pathname;

  // Two hooks next to each other, compared, with the ten still there.
  await button('Generate hooks').click();
  await page.getByText('Writing for').waitFor();
  await button('Cut 10 hooks').click();
  const cards = hookCards(visitor);
  await eventually(async () => assert.equal(await cards.count(), 10), 8000);
  await button('Shortlist', cards.nth(0)).click();
  await button('Shortlist', cards.nth(1)).click();
  await button('Compare these two').click();
  await page.getByText(/^Winner: Hook [AB]$/).waitFor();
  await fits('compare');
  await button(/^Back to your 10 hooks/).click();
  assert.equal(await cards.count(), 10);

  // The words are the creator's now, and this is the one to film.
  const line = 'Jaipur mein sirf ek weekend hai? Ye mat karna.';
  await button('Edit', cards.first()).click();
  await box('Words of this hook').fill(line);
  await button('Save the words').click();
  await cards.first().getByText('Score the new words').waitFor();
  await button('Use as final hook', cards.first()).click();
  await button('Final hook', cards.first()).waitFor();
  assert.deepEqual(
    (await rows('project_hooks', email)).map((hook) => [
      hook.hook_text,
      hook.is_selected,
    ]),
    [[line, true]],
  );

  // A 30-second script that opens with exactly that line.
  await button('Write script', cards.first()).click();
  await page.waitForURL(/\/studio\/scripts\?new=1/);
  assert.equal(await box(/^Opening line/).inputValue(), line);
  const language = page.getByLabel('Language').filter({ visible: true });
  assert.equal(await language.inputValue(), 'Hinglish');
  await button('30 s').click();
  await fits('script-setup');
  await button('Write the script').click();
  await page.waitForURL(/\/studio\/scripts\?script=/);
  await scene(visitor, 1).waitFor();
  const scriptUrl = page.url();
  const stored = async () => (await rows('scripts', email))[0];
  const first = await stored();
  assert.equal((await rows('scripts', email)).length, 1);
  assert.equal(first.target_seconds, 30);
  assert.equal(first.project_id, projects[0].id);
  assert.equal(first.scenes[0].spoken, line, 'Word for word');
  await fits('script');

  // Only the second scene changes, after it has been seen.
  await button('Change with AI', scene(visitor, 2)).click();
  await button('Make conversational', scene(visitor, 2)).click();
  await button('Use this version').waitFor();
  assert.deepEqual((await stored()).scenes, first.scenes, 'Shown first');
  await fits('scene-change');
  await button('Use this version').click();
  await eventually(async () => {
    const { scenes } = await stored();
    assert.notEqual(scenes[1].spoken, first.scenes[1].spoken);
    assert.equal(scenes[1].id, first.scenes[1].id);
    assert.deepEqual(scenes.toSpliced(1, 1), first.scenes.toSpliced(1, 1));
  });

  // The text from before comes back, and stays after a refresh.
  await button(/^Before a scene was rewritten/).click();
  await button('Restore this version').click();
  await visitor.toast('The older version is back.');
  await eventually(async () =>
    assert.deepEqual((await stored()).scenes, first.scenes),
  );
  await page.reload();
  await scene(visitor, 2).waitFor();
  assert.equal(
    await box('Say', scene(visitor, 2)).inputValue(),
    first.scenes[1].spoken,
  );
  await button('Export and more').click();
  const file = await readFile(
    await visitor.download(
      () => menuItem('Download notes (Markdown)').click(),
      'script.md',
    ),
    'utf8',
  );
  assert.ok(file.includes(line) && file.includes(first.scenes[1].visual));

  // The project leads back to both, and so do Home and the Library.
  await page.goto(projectUrl);
  await heading(title).waitFor();
  await page.getByText(line).first().waitFor();
  await fits('project-with-script');
  await page.getByRole('link', { name: new RegExp(first.title) }).click();
  await scene(visitor, 1).waitFor();
  assert.equal(page.url(), scriptUrl);
  await go('Home');
  await page.getByRole('link', { name: new RegExp(first.title) }).waitFor();
  await go('Library');
  await page
    .getByRole('link', { name: /^Scripts/ })
    .last()
    .click();
  await page
    .getByRole('main')
    .getByRole('link', { name: new RegExp(first.title) })
    .waitFor();

  // Someone else on this computer finds none of it.
  await visitor.signOut();
  await eventually(async () =>
    assert.equal(await page.getByText('Jaipur').count(), 0),
  );
  const other = `ravi-${width}@example.com`;
  await supabase.addUser(other, 'password123', 'Ravi');
  await visitor.signIn(other);
  await page.goto(new URL(scriptUrl).pathname + new URL(scriptUrl).search);
  await heading('Script not found').waitFor();
  await page.goto('/studio/scripts');
  // Nothing to list, so it starts with an empty form.
  await heading('New script').waitFor();
  assert.equal(await box(/^What is the video about/).inputValue(), '');
  assert.equal(await page.getByText('Jaipur').count(), 0);
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** An answer that comes late belongs to the script it was asked for. */
const lateAnswers = async () => {
  const visitor = await open(1024);
  const { page, button, box, menuItem, fits } = visitor;
  const email = 'late@example.com';
  await addTraveller(email);
  await visitor.signIn(email);

  const write = async (name) => {
    await page.goto('/studio/scripts?new=1');
    await box(/^What is the video about/).fill(`${name}: two days by train`);
    await button('Write it myself').click();
    await page.waitForURL(/\?script=/);
    await box('Say', scene(visitor, 1)).fill(`${name}, my own words.`);
    await page.getByText('Saved', { exact: true }).waitFor();
    return page.url();
  };
  const first = await write('First');
  const second = await write('Second');
  const words = async () =>
    (await rows('scripts', email)).map(({ scenes }) => scenes[0].spoken);

  await page.goto(first);
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/studio', async (route) => {
    await held;
    await route.continue();
  });
  await button('Change with AI', scene(visitor, 1)).click();
  await button('Clarify', scene(visitor, 1)).click();
  await page.getByText('Writing a new version of this scene…').waitFor();
  // On to the other script before the answer is there.
  await visitor.go('Script Studio');
  await page
    .getByRole('main')
    .getByRole('link', { name: /Second/ })
    .click();
  await eventually(async () =>
    assert.match(await box('Say', scene(visitor, 1)).inputValue(), /^Second/),
  );
  release();
  await page.waitForResponse('**/api/studio');
  await page.waitForTimeout(300);
  assert.equal(await button('Use this version').count(), 0);
  assert.equal(page.url(), second);
  assert.deepEqual(await words(), [
    'First, my own words.',
    'Second, my own words.',
  ]);
  await page.unroute('**/api/studio');

  // Typing while the AI thinks: it says so, and nothing is replaced unasked.
  await button('Change with AI', scene(visitor, 1)).click();
  await button('Clarify', scene(visitor, 1)).click();
  await box('Say', scene(visitor, 1)).fill('Second, and changed meanwhile.');
  await page.getByText('You changed this scene after asking.').waitFor();
  await button('Keep mine').click();
  await eventually(async () =>
    assert.equal((await words())[1], 'Second, and changed meanwhile.'),
  );

  // The same script in two windows: the older window can't win by accident.
  const other = await visitor.context.newPage();
  await other.goto(second);
  const there = other.getByRole('textbox', { name: 'Say' }).first();
  await there.fill('Written in the other window.');
  await eventually(async () =>
    assert.equal((await words())[1], 'Written in the other window.'),
  );
  await box('Say', scene(visitor, 1)).fill('Written in the old window.');
  await page
    .getByText(/changed somewhere else|another (tab|window)/i)
    .first()
    .waitFor();
  await fits('conflict');
  assert.equal((await words())[1], 'Written in the other window.');
  await other.close();

  // The connection drops: the words wait here and arrive afterwards.
  await page.goto(first);
  await visitor.context.route('**/rest/v1/scripts*', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.continue(),
  );
  await box('Say', scene(visitor, 1)).fill('Typed without a connection.');
  await page.getByText('Not saved', { exact: true }).waitFor();
  await visitor.context.unroute('**/rest/v1/scripts*');
  await page.reload();
  await eventually(async () => {
    assert.equal(
      await box('Say', scene(visitor, 1)).inputValue(),
      'Typed without a connection.',
    );
    assert.equal((await words())[0], 'Typed without a connection.');
  });
  await button('Export and more').click();
  await menuItem('Delete script').click();
  assert.equal((await words()).length, 2, 'Asks first');
  await page
    .getByRole('alertdialog')
    .or(page.getByRole('dialog'))
    .first()
    .waitFor();
  await button('Delete script').last().click();
  await eventually(async () => assert.equal((await words()).length, 1));
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** Without an account: Hindi with the AI, then English without any AI. */
const guestScripts = async (width) => {
  const visitor = await open(width);
  const { page, button, box, fits, menuItem } = visitor;
  await page.goto('/app/scripts?new=1');
  await box(/^What is the video about/).fill(
    'जयपुर में एक दिन, सिर्फ़ बस और पैदल',
  );
  await page.getByLabel('Language').selectOption('Hindi');
  // Half a page of answers survives a refresh.
  await page.reload();
  assert.match(
    await box(/^What is the video about/).inputValue(),
    /जयपुर/,
    'The unfinished brief is still here',
  );
  await button('Write the script').click();
  await page.waitForURL(/\/app\/scripts\?script=/);
  await scene(visitor, 1).waitFor();
  assert.match(
    await box('Say', scene(visitor, 1)).inputValue(),
    /[\u0900-\u097f]/,
  );
  const hindi = page.url();
  await fits('hindi-script');
  const text = await readFile(
    await visitor.download(async () => {
      await button('Export and more').click();
      await menuItem('Download notes (plain text)').click();
    }, 'hindi.txt'),
    'utf8',
  );
  assert.match(text, /यहाँ से नमूना कहानी/);

  // From here on there is no AI at all.
  const asked = ai.requests.length;
  await page.route('**/api/studio', (route) => route.abort());
  await page.goto('/app/scripts?new=1');
  await box(/^What is the video about/).fill(
    'Three desk lamps, one honest test',
  );
  await page.getByLabel('Language').selectOption('English');
  await button('Write it myself').click();
  await page.waitForURL(/\?script=/);
  const manual = page.url();
  assert.notEqual(manual, hindi);
  await box('Name of the script').fill('Lamp test');
  await box('Say', scene(visitor, 1)).fill(
    'I bought three lamps so you only buy one.',
  );
  const count = () => page.getByRole('listitem', { name: /^Scene \d/ }).count();
  const start = await count();
  await button('More for scene 1').click();
  await menuItem('Add a scene after this').click();
  await eventually(async () => assert.equal(await count(), start + 1));
  await box('Say', scene(visitor, 2)).fill('The cheap one flickers.');
  // Moved with the keyboard, and the focus goes along.
  await button('Move scene 2 up').focus();
  await page.keyboard.press('Enter');
  await eventually(async () =>
    assert.equal(
      await box('Say', scene(visitor, 1)).inputValue(),
      'The cheap one flickers.',
    ),
  );
  await button('More for scene 1').click();
  await menuItem('Duplicate').click();
  await eventually(async () => assert.equal(await count(), start + 2));
  await button('More for scene 1').click();
  await menuItem('Delete scene').click();
  await eventually(async () => assert.equal(await count(), start + 1));
  await button('Undo').click();
  await eventually(async () => assert.equal(await count(), start + 2));
  await page.getByText('Saved in this browser').waitFor();
  await button('Only the words').click();
  await fits('manual-script');
  await page.reload();
  await page
    .getByText(/The cheap one flickers/)
    .first()
    .waitFor();
  await page.goto('/app/scripts');
  await page.getByRole('link', { name: /Lamp test/ }).waitFor();
  assert.equal(
    await page.getByRole('main').getByRole('listitem').count(),
    2,
    'Both scripts are listed',
  );
  if (width < 768) assert.ok(ai.requests.length >= asked);

  // An account can take them along, and the guest keeps the originals.
  const email = `guest-${width}@example.com`;
  await supabase.addUser(email, 'password123', 'Guest');
  await visitor.signIn(email);
  await page.getByText(/This browser has 2 scripts/).waitFor();
  assert.equal((await rows('scripts', email)).length, 0, 'Asked first');
  await fits('import');
  await button('Import existing data').click();
  await visitor.toast(/Copied 2 items/);
  assert.deepEqual(
    (await rows('scripts', email)).map(({ language }) => language).sort(),
    ['English', 'Hindi'],
  );
  await visitor.signOut();
  await page.goto('/app/scripts');
  await page.getByRole('link', { name: /Lamp test/ }).waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const passed = await runJourneys(
  {
    'computer: idea to script': () => ideaToScript(1440),
    'phone: idea to script': () => ideaToScript(375),
    'late answers and lost connections': lateAnswers,
    'computer: guest scripts': () => guestScripts(1024),
    'phone: guest scripts': () => guestScripts(375),
  },
  { browser, output, only: process.argv[2] },
);
assert.deepEqual(ai.blocked, [], 'Nothing on the internet was asked');
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
