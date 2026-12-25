/**
 * Teams in a real browser: two teams and someone who works alone, from the
 * invitation to the last person leaving, at four widths: npm run test:ui:teams
 *
 * The site answers its own requests with its real code; the AI, the database and
 * the mail service are stand-ins on this computer. No mail is sent.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { mailPath } from './local-mail.mjs';
import { startSite } from './site-with-accounts.mjs';
import {
  eventually,
  launchBrowser,
  makeOutput,
  openWindow,
  runJourneys,
} from './ui-tools.mjs';

const output = await makeOutput('teams');
const site = await startSite({ sampleAi: true, mail: true });
const { supabase, mail } = site;
const browser = await launchBrowser();
const open = (width) =>
  openWindow(browser, { baseURL: site.url, width, output });
const query = async (sql, values) =>
  (await supabase.db.query(sql, values)).rows;

const scene = (id, part, spoken) => ({
  id,
  part,
  spoken,
  onScreen: '',
  visual: 'Hands on the wheel',
  hold: 0,
});
const brief = {
  idea: 'How a bowl is made',
  facts: 'It costs 400',
  hook: '',
  tone: 'Story',
  format: 'vlog',
  audience: '',
  goal: 'reach',
  cta: '',
};
const words = [
  scene('s1', 'opening', 'This bowl took me nine tries.'),
  scene('s2', 'body', 'The first eight are in the garden.'),
];

/** A team that exists already, with people, a project and a script. */
const makeTeam = async (name, owner, others = {}) => {
  const [{ id: team }] = await query(
    'insert into teams (name) values ($1) returning id',
    [name],
  );
  for (const [user, role] of [[owner, 'owner'], ...Object.entries(others)]) {
    await query(
      'insert into team_members (team_id, user_id, role) values ($1, $2, $3)',
      [team, user, role],
    );
  }
  await query(
    `insert into creator_profiles (team_id, is_primary, creator_name, creator_type, niche)
     values ($1, false, $2, 'food', 'Pottery')`,
    [team, name],
  );
  const [{ id: project }] = await query(
    `insert into projects (team_id, title, platform, original_idea, notes)
     values ($1, $2, 'TikTok', 'How a bowl is made', 'Ask about the kiln') returning id`,
    [team, `${name} bowls`],
  );
  await query(
    `insert into project_hooks (team_id, project_id, hook_text, framework, platform, is_selected)
     values ($1, $2, 'Nine tries for one bowl.', 'STORY OPEN', 'TikTok', true)`,
    [team, project],
  );
  const [{ id: script }] = await query(
    `insert into scripts (team_id, project_id, title, platform, language, brief, scenes)
     values ($1, $2, $3, 'TikTok', 'English', $4, $5) returning id`,
    [team, project, `${name} script`, brief, JSON.stringify(words)],
  );
  await query(
    `insert into research_sources (team_id, project_id, kind, body)
     values ($1, $2, 'note', 'Clay from the river costs nothing')`,
    [team, project],
  );
  return { team, project, script };
};

/** Picks something in the list of workspaces. */
const switchTo = async ({ button, isPhone, menuItem }, name) => {
  if (isPhone) await button('Open menu').click();
  await button(/^Workspace: /)
    .filter({ visible: true })
    .click();
  await menuItem(name).click();
};

/** The whole way of one team, with four people in their own windows. */
const together = async () => {
  await Promise.all(
    ['Asha', 'Ravi', 'Meera'].map((name) =>
      supabase.addUser(
        `${name.toLowerCase()}@example.com`,
        'password123',
        name,
      ),
    ),
  );
  const [asha, ravi, meera, client] = await Promise.all(
    [1440, 1024, 375, 768].map(open),
  );

  // --- Starting: one way in, and nothing else that is new ---
  await asha.signIn('asha@example.com');
  assert.equal(await asha.button(/^Workspace: /).count(), 0);
  await asha.go('Settings');
  await asha.page.getByRole('link', { name: 'Start a team' }).click();
  await asha.button('Start the team').click();
  await asha.page.getByText('Give the team a name first.').waitFor();
  await asha.box(/^Name of the team/).fill('Kiln Studio');
  await asha.button('Start the team').click();
  await asha.heading('Kiln Studio').waitFor();
  await asha.button(/^Workspace: Kiln Studio/).waitFor();

  // --- An invitation by mail, and one by a copied link ---
  const invite = async (email, role) => {
    await asha.box('Email address').fill(email);
    await asha.page.getByLabel('Role', { exact: true }).selectOption(role);
    await asha.button('Invite').click();
  };
  await invite('nobody', 'editor');
  await asha.page.getByText('Check the email address.').waitFor();
  await invite('ravi@example.com', 'editor');
  await asha.box('Link').waitFor();
  const [sent] = mail.mails;
  assert.equal(sent.to, 'ravi@example.com');
  await asha.fits('invited');
  await asha.button('Done').click();
  await invite('meera@example.com', 'viewer');
  const copied = await asha.box('Link').inputValue();
  assert.match(copied, /\/join#\S{40,}$/);
  await asha.button('Done').click();
  assert.equal(await asha.box('Link').count(), 0, 'It is shown once');
  await asha.page.getByText('Waiting for an answer').waitFor();

  // Ravi finds it in the local mailbox and has to sign in first.
  const addresses = [];
  ravi.page.on('request', (request) => addresses.push(request.url()));
  await ravi.page.goto(mailPath);
  await ravi.page.getByText('Kiln Studio').first().waitFor();
  const link = /http\S+\/join#\S+/.exec(sent.text)[0];
  const secret = link.split('#')[1];
  await ravi.page.goto(link);
  await ravi.heading('Join “Kiln Studio”').waitFor();
  assert.equal(new URL(ravi.page.url()).hash, '', 'Not left in the address');
  await ravi.fits('join');
  await ravi.page.getByRole('link', { name: 'Sign in to join' }).click();
  await ravi.box('Email').fill('ravi@example.com');
  await ravi.page.getByLabel('Password', { exact: true }).fill('password123');
  await ravi.button('Sign in').click();
  await ravi.button('Join the team').click();
  await ravi.button(/^Workspace: Kiln Studio/).waitFor();
  assert.ok(
    addresses.every((address) => !address.includes(secret)),
    'The secret is in no address that was asked for',
  );

  // Meera's link is worth nothing in other hands, and works once in hers.
  await ravi.page.goto(copied);
  await ravi.button('Join the team').click();
  await ravi.page.getByText('You are signed in as').waitFor();
  await meera.signIn('meera@example.com');
  await meera.page.goto(copied);
  await meera.button('Join the team').click();
  await meera.page.waitForURL(/\/dashboard|\/team/);
  await meera.page.goto(copied);
  await meera.page
    .getByRole('link', { name: 'Go to your workspace' })
    .waitFor();

  // --- Work: a project, a task for Ravi, his script ---
  await asha.page.goto('/projects');
  await asha.button('New project').first().click();
  const dialog = asha.page.getByRole('dialog');
  await asha.box(/^(Name|Title)/, dialog).fill('Nine bowls');
  await asha.button('Create project', dialog).click();
  await asha.heading('Nine bowls').waitFor();
  await asha.button('Add a task').click();
  await asha.box(/^What has to be done/).fill('Write the script');
  const doers = asha.page.getByLabel('Who does it?');
  assert.deepEqual(
    (await doers.locator('option').allTextContents()).map((name) =>
      name.replace(' (you)', ''),
    ),
    ['Nobody yet', 'Asha', 'Ravi'],
    'Nobody who only reads',
  );
  await doers.selectOption({ label: 'Ravi' });
  await asha.page
    .getByLabel(/^Due day/)
    .fill(new Date().toLocaleDateString('en-CA'));
  await asha.button('Add the task').click();
  const tasksHere = asha.page.getByRole('region', { name: 'Tasks' });
  await tasksHere.getByText('Ravi').waitFor();

  await ravi.page.goto('/dashboard');
  const tasks = ravi.page.getByRole('region', { name: 'Your tasks' });
  await tasks.getByText('Write the script').waitFor();
  await tasks.getByRole('link', { name: 'Nine bowls' }).click();
  await ravi.heading('Nine bowls').waitFor();

  // Both write in the notes before either has seen the other's words.
  const notesOf = async () =>
    (await query(`select notes from projects where title = 'Nine bowls'`))[0]
      .notes;
  await ravi.box(/^Notes/).fill('Bring the wheel');
  await ravi.box(/^Notes/).blur();
  await eventually(async () =>
    assert.equal(await notesOf(), 'Bring the wheel'),
  );
  await asha.box(/^Notes/).fill('Ask for clay');
  await asha.box(/^Notes/).blur();
  await asha.toast(/^This text was changed somewhere else, too/);
  assert.equal(
    await asha.box(/^Notes/).inputValue(),
    'Bring the wheel\nAsk for clay',
  );
  assert.equal(await notesOf(), 'Bring the wheel\nAsk for clay');

  const [{ team_id: team, id: project }] = await query(
    `select team_id, id from projects where title = 'Nine bowls'`,
  );
  const [{ id: script }] = await query(
    `insert into scripts (team_id, project_id, title, platform, language, brief, scenes)
     values ($1, $2, 'Nine bowls script', 'TikTok', 'English', $3, $4) returning id`,
    [team, project, brief, JSON.stringify(words)],
  );
  const path = `/studio/scripts?script=${script}`;
  await ravi.page.goto(path);
  const opening = ravi.page.locator('li[id^=scene-] textarea').first();
  await opening.waitFor();
  await ravi.button('Ask for a review').click();
  await ravi.box(/^A note for them/).fill('Is the start clear?');
  await ravi.button('Ask for a review').click();
  await ravi.page.getByText(/asked for a review/).waitFor();
  assert.equal(await ravi.button('Approve').count(), 0, 'Not up to an editor');

  // --- Review: a comment, changes, an approval, and a text that moves on ---
  await meera.page.goto(path);
  await meera.page.getByText('This bowl took me nine tries.').waitFor();
  assert.equal(
    await meera.page.locator('li[id^=scene-] textarea').count(),
    0,
    'A viewer has nothing to type in',
  );
  assert.equal(await meera.button(/for a review$/).count(), 0);
  await meera.box(/^Add a comment/).fill('Lovely start');
  await meera.button('Comment').click();
  await meera.page.getByText('Lovely start').waitFor();
  await meera.fits('script-reader');

  await asha.page.goto('/dashboard');
  await asha.page
    .getByRole('region', { name: 'Waiting for your review' })
    .getByRole('link')
    .first()
    .click();
  await asha.page.getByText('Lovely start').waitFor();
  await asha.button('Ask for changes').click();
  await asha.button('Send').click();
  await asha.page.getByText('Write what should change.').waitFor();
  await asha.box(/^What should change/).fill('Say what it cost');
  await asha.button('Send').click();
  await asha.page.getByText('“Say what it cost”').waitFor();

  await ravi.page.reload();
  await ravi.page.getByText('“Say what it cost”').waitFor();
  await opening.fill('This bowl cost me 400 and nine tries.');
  await ravi.page.getByText(/Out of date: the text has changed/).waitFor();
  await ravi.button('Read the text from then').click();
  await ravi.page
    .getByRole('dialog')
    .getByText('This bowl took me nine tries.')
    .waitFor();
  await ravi.page.keyboard.press('Escape');
  await eventually(async () =>
    assert.equal(
      (
        await query(
          `select scenes->0->>'spoken' as said from scripts
                     where id = $1`,
          [script],
        )
      )[0].said,
      'This bowl cost me 400 and nine tries.',
    ),
  );

  // Asha still has the old text open: nothing is decided about the new one.
  await asha.button('Approve').click();
  await asha.page.getByText(/Someone changed the text meanwhile/).waitFor();
  assert.deepEqual(
    await query(`select 1 from reviews where status = 'approved'`),
    [],
  );
  await asha.page.reload();
  await eventually(async () =>
    assert.equal(
      await asha.page.locator('li[id^=scene-] textarea').first().inputValue(),
      'This bowl cost me 400 and nine tries.',
    ),
  );
  await asha.button('Approve').click();
  await asha.page.getByText(/approved this/).waitFor();
  await asha.fits('script-approved');

  // --- A client, without an account ---
  await asha.button('Make a client link').click();
  await asha.box(/^Who is it for/).fill('Pottery Co');
  await asha.button('Make the link').click();
  const review = await asha.box('Link').inputValue();
  assert.match(review, /\/review#\S{40,}$/);
  await asha.button('Done').click();
  const asked = [];
  client.page.on('request', (request) => asked.push(request.url()));
  await client.page.goto(review);
  await client.page
    .getByText('This bowl cost me 400 and nine tries.')
    .first()
    .waitFor();
  assert.equal(new URL(client.page.url()).hash, '');
  assert.ok(asked.every((address) => !address.includes(review.split('#')[1])));
  assert.doesNotMatch(
    await client.page.locator('body').innerText(),
    /Lovely start|Say what it cost|Ravi|Asha|Meera|example\.com/,
    'Nothing the team says among itself',
  );
  await client.page.reload();
  await client.box(/^Your comment/).fill('Can you show the glaze?');
  await client.button('Send comment').click();
  await client.page.getByText('Can you show the glaze?').waitFor();
  await client.button('Approve this script').click();
  await eventually(async () =>
    assert.equal(
      (
        await query(
          `select guest_name from reviews
           where status = 'approved' and guest_name is not null`,
        )
      )[0]?.guest_name,
      'Pottery Co',
    ),
  );
  await client.fits('client-review');

  await asha.page.reload();
  await asha.page.getByText('Can you show the glaze?').waitFor();
  await asha.button('Answer').click();
  await asha.box(/^Answer to Pottery Co/).fill('Yes, at the end.');
  await asha.button('Send answer').click();
  await asha.page.getByText('Yes, at the end.').waitFor();
  await client.page.reload();
  await client.page.getByText('Yes, at the end.').waitFor();
  assert.doesNotMatch(await client.page.locator('body').innerText(), /Asha/);

  await asha.button('Turn off the link for Pottery Co').click();
  await asha.toast('The link is off');
  await client.box(/^Your comment/).fill('One more thing');
  await client.button('Send comment').click();
  await client.page
    .getByText(/no longer works|doesn't open anything/)
    .waitFor();
  await client.page.goto(review);
  await client.heading("This link doesn't open anything").waitFor();
  await client.fits('client-closed');

  // --- Roles change while people are working ---
  const people = asha.page.getByRole('region', { name: 'People' });
  await asha.go('Team');
  await people.getByLabel('Role of Meera').selectOption('editor');
  await asha.toast('Meera: editor from now on.');
  await meera.page.goto('/projects');
  await meera.button('New project').first().waitFor();
  await people.getByLabel('Role of Ravi').selectOption('viewer');
  await asha.toast('Ravi: viewer from now on.');
  // His page doesn't know yet. The database does, and it is said.
  await opening.fill('Something he may not write');
  await ravi.page
    .getByText(/role|not allowed|may not|couldn't be saved|Not saved/i)
    .first()
    .waitFor();
  assert.deepEqual(
    await query(
      `select 1 from scripts where scenes::text like '%may not write%'`,
    ),
    [],
  );
  await ravi.fits('demoted');
  await ravi.page.goto('/projects');
  await ravi.page.getByRole('link', { name: 'Nine bowls' }).first().waitFor();
  assert.equal(await ravi.button('New project').count(), 0);

  // --- Removed: out at once, with one's own things untouched ---
  await asha.button('Remove Ravi').click();
  await asha.page
    .getByText(/They lose access to “Kiln Studio” at once/)
    .waitFor();
  await asha.button('Remove', asha.page.getByRole('dialog')).click();
  await asha.toast('Ravi is no longer in the team.');
  // His own workspace opens; he hasn't answered its first questions yet.
  await ravi.page.goto(path);
  await ravi.button('Skip for now').click();
  await ravi.page.goto(path);
  await ravi.heading(/not found/i).waitFor();
  assert.equal(await ravi.button(/^Workspace: /).count(), 0);
  await ravi.page.goto('/projects');
  await ravi.button('New project').first().waitFor();
  assert.equal(await ravi.page.getByText('Nine bowls').count(), 0);

  // --- Handing over, and what the old owner can still do ---
  await asha.page.getByLabel('New owner').selectOption({ label: 'Meera' });
  await asha.button('Hand over the team').click();
  await asha.button('Hand it over').click();
  await asha.toast('Meera owns the team now. You are an admin.');
  await asha.button('Leave the team').waitFor();
  assert.equal(await asha.button('Delete the team…').count(), 0);
  await meera.page.goto('/team');
  await meera.button('Delete the team…').waitFor();
  await meera.fits('team-owner');
  await asha.button('Leave the team').click();
  await asha.button('Leave').click();
  await asha.toast('You left “Kiln Studio”.');
  await eventually(async () =>
    assert.equal(await asha.button(/^Workspace: /).count(), 0),
  );

  await meera.button('Delete the team…').click();
  const last = meera.page.getByRole('dialog');
  assert.ok(await meera.button('Delete the team', last).isDisabled());
  await meera.box(/^Type “Kiln Studio”/).fill('Kiln Studio');
  await meera.button('Delete the team', last).click();
  await meera.toast('“Kiln Studio” is deleted.');
  assert.deepEqual(
    await query(`select 1 from teams where name = 'Kiln Studio'`),
    [],
  );
  for (const visitor of [asha, ravi, meera, client]) {
    assert.deepEqual(visitor.errors, []);
    await visitor.context.close();
  }
};

/** Two teams and a private account, by link, by guess and by sharing. */
const apart = async (width) => {
  const at = `${width}@example.com`;
  const [nila, dev, solo] = await Promise.all(
    ['nila', 'dev', 'solo'].map((name) =>
      supabase.addUser(`${name}-${at}`, 'password123', name),
    ),
  );
  const north = await makeTeam(`North ${width}`, nila, { [dev]: 'viewer' });
  const south = await makeTeam(`South ${width}`, dev);
  const [{ id: secret }] = await query(
    `insert into projects (user_id, title, platform, original_idea)
     values ($1, 'My own film', 'TikTok', 'Nobody knows yet') returning id`,
    [solo],
  );

  await query(
    `update creator_profiles set creator_type = 'travel' where user_id = $1`,
    [dev],
  );
  // A result of his own, kept in his account.
  await query(
    `insert into user_preferences (user_id, save_results) values ($1, true)
     on conflict (user_id) do update set save_results = true`,
    [dev],
  );
  await query(
    `insert into posted_videos (user_id, client_id, title, hook, verdict, platform, posted_on)
     values ($1, 'own', 'My posted clip', 'Nobody told me this', 'worked', 'TikTok', '2026-12-20')`,
    [dev],
  );

  await query('insert into voice_profiles (user_id, voice) values ($1, $2)', [
    dev,
    {
      summary: 'Dry and short',
      traits: ['short'],
      avoid: [],
      phrases: [],
      sample: '',
    },
  ]);

  // Someone alone: no trace of teams, and no way in by a guessed address.
  const alone = await open(width);
  await alone.signIn(`solo-${at}`);
  for (const path of [
    `/projects/${north.project}`,
    `/studio/scripts?script=${south.script}`,
  ]) {
    await alone.page.goto(path);
    await alone.heading(/not found/i).waitFor();
  }
  await alone.page.goto('/projects');
  await alone.page.getByRole('link', { name: 'My own film' }).first().waitFor();
  assert.equal(await alone.page.getByText(/team/i).count(), 0);
  assert.deepEqual(alone.errors, []);
  await alone.context.close();

  // In both teams, with another role in each. A link opens the right workspace.
  const both = await open(width);
  const { page, button, box, menuItem, fits, heading, toast } = both;
  await both.signIn(`dev-${at}`);
  await page.goto(`/projects/${north.project}`);
  await heading(`North ${width} bowls`).waitFor();
  await page.getByText('Ask about the kiln').waitFor();
  assert.equal(await button('Generate hooks').count(), 0, 'Only reads here');
  const research = page.getByRole('region', { name: 'Research' });
  await research.getByText('Clay from the river costs nothing').waitFor();
  assert.equal(await research.getByRole('button').count(), 0);
  await fits('project-reader');
  await page.goto('/app/create');
  await page.waitForURL(/\/dashboard/);
  await page.goto('/app/plan');
  await heading(/plan/i).waitFor();
  await fits('plan-reader');
  await page.goto(`/projects/${secret}`);
  await heading(/not found/i).waitFor();
  await switchTo(both, `South ${width}`);
  await page
    .getByRole('link', { name: `South ${width} bowls` })
    .first()
    .waitFor();
  assert.equal(await page.getByText(`North ${width} bowls`).count(), 0);
  await page.goto(`/projects/${south.project}`);
  await button('Add a note or source').click();
  const form = page.getByRole('form', { name: 'New note or source' });
  await button('A note', form).or(button(/note/i, form)).first().click();
  await box(/^What you know/, form).fill('The fair opens on Friday');
  await button('Add it', form).click();
  await form.waitFor({ state: 'detached' });
  await research.getByText('The fair opens on Friday').waitFor();
  await fits('project');

  // His own results have no place in a team, and are where he left them.
  await page.goto('/app/library?tab=results');
  await page.getByText(/Results belong to a person, not to a team/).waitFor();
  assert.equal(await page.getByText('My posted clip').count(), 0);
  await fits('library-results');
  await button('Open your own results').click();
  await page.getByText('My posted clip').first().waitFor();
  // What an AI request takes along is kept per workspace: a team's has neither
  // his voice nor what did well for him.
  const kept = await page.evaluate(() =>
    Object.keys(localStorage).filter((key) => /_(voice|wins)$/.test(key)),
  );
  assert.deepEqual(
    kept.map((key) => key.includes('_team_')),
    [false, false],
    kept.join(),
  );
  await switchTo(both, `South ${width}`);

  // A conversation about the team stays there.
  await page.goto('/app/ask');
  await box('Your question').fill('What about the kiln?');
  await button('Send').click();
  await page.getByRole('log').getByText('What about the kiln?').waitFor();
  await button('Send').waitFor();
  await switchTo(both, 'Your own workspace');
  await page.goto('/app/ask');
  await box('Your question').waitFor();
  assert.equal(await page.getByText('What about the kiln?').count(), 0);
  await page.goto(`/projects/${south.project}`);
  await button('More actions').waitFor();

  // Out of the team by copy: it says who sees it, and the team keeps its own.
  await button('More actions').click();
  await menuItem('Copy or move out…').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Only you will see it').waitFor();
  assert.deepEqual(
    await dialog.getByLabel('Where to?').locator('option').allTextContents(),
    ['Your own workspace'],
    'Not to a team where he only reads',
  );
  await fits('take-out');
  await button('Copy to my workspace', dialog).click();
  await button('Open it there').click();
  await eventually(async () =>
    assert.notEqual(new URL(page.url()).pathname, `/projects/${south.project}`),
  );
  await page.getByText('Nine tries for one bowl.').first().waitFor();
  await research.getByText('The fair opens on Friday').waitFor();
  assert.equal(
    await page.getByRole('region', { name: 'Tasks' }).count(),
    0,
    'No team tools on a project of one’s own',
  );

  // Into the team by moving: it leaves the own workspace.
  await button('More actions').click();
  await menuItem('Share with a team…').click();
  await dialog.getByLabel(/^Move it/).check();
  await fits('share');
  await button('Move to the team', dialog).click();
  await toast(`South ${width}`);
  await page.waitForURL(/\/projects$/);
  assert.deepEqual(
    await query('select team_id, user_id from projects where title = $1', [
      `South ${width} bowls`,
    ]),
    [
      { team_id: south.team, user_id: null },
      { team_id: south.team, user_id: null },
    ],
  );

  // An account's own file has nothing of its teams.
  await page.goto('/settings');
  const path = await both.download(
    () => button('Download everything').click(),
    'export.json',
  );
  assert.doesNotMatch(
    await readFile(path, 'utf8'),
    /bowls|Nine tries|kiln/i,
    'A private export',
  );
  assert.deepEqual(both.errors, []);
  await both.context.close();
};

/** Every team screen, filled in, at one width. */
const screens = async (width) => {
  const email = `owner-${width}@example.com`;
  const [owner, editor, admin] = await Promise.all([
    supabase.addUser(email, 'password123', 'Leela Kapoor'),
    supabase.addUser(`editor-${width}@example.com`, 'password123', 'Tom'),
    supabase.addUser(`admin-${width}@example.com`, 'password123', 'Zoya'),
  ]);
  const { team, project, script } = await makeTeam('Clay and Fire', owner, {
    [editor]: 'editor',
    [admin]: 'admin',
  });
  await query(
    `insert into creator_profiles (team_id, is_primary, creator_name, creator_type)
     values ($1, false, 'Second creator', 'food')`,
    [team],
  );
  await query(
    `insert into assignments (team_id, project_id, title, assignee_id, due_day)
     values ($1, $2, 'Film the glaze', $3, '2026-01-02'),
            ($1, $2, 'Edit the first cut', $4, null)`,
    [team, project, owner, editor],
  );
  await query(
    `insert into comments (team_id, script_id, scene_id, body, author_id)
     values ($1, $2, 's2', 'Say how long the kiln takes.', $3)`,
    [team, script, admin],
  );
  await query(
    `insert into comments (team_id, project_id, body, author_id)
     values ($1, $2, 'The client wants it before the fair.', $3)`,
    [team, project, editor],
  );
  const visitor = await open(width);
  const { page, button, box, fits, heading, menuItem } = visitor;
  await visitor.signIn(email);
  await page.goto('/team');
  await heading('Teams').waitFor();
  await fits('teams');
  await button('Open Clay and Fire').click();
  await page.goto('/dashboard');
  await page.getByText('Film the glaze', { exact: true }).waitFor();
  await fits('home');

  // Without a mail service the site says so and gives the link.
  await page.route('**/api/team', (route) =>
    route.fulfill({ json: { canMail: false } }),
  );
  await page.goto('/team');
  await page.getByLabel('Role of Tom').waitFor();
  await page.getByText(/This site can't send email yet/).waitFor();
  await box('Email address').fill('new@example.com');
  await button('Invite').click();
  await box('Link').waitFor();
  await button('Done').click();
  await fits('team');
  await button('Take back the invitation for new@example.com').click();
  await visitor.toast('Taken back');

  await page.goto(`/projects/${project}`);
  await page.getByText('Edit the first cut', { exact: true }).waitFor();
  await page.getByText('The client wants it before the fair.').waitFor();
  await page.getByLabel('Made for').waitFor();
  await button('Add a task').click();
  await button('Make a client link').click();
  await fits('project-tools');
  await page.goto(`/studio/scripts?script=${script}`);
  await page.getByText('Say how long the kiln takes.').waitFor();
  await fits('script-tools');

  await page.goto('/creator-profile');
  const choice = page.getByLabel('Creator', { exact: true });
  await choice.waitFor();
  const name = box(/^Creator name/);
  await choice.selectOption({ label: 'Clay and Fire' });
  await name.fill('Clay, renamed');
  await choice.selectOption({ label: 'Second creator' });
  await eventually(async () =>
    assert.equal(await name.inputValue(), 'Second creator'),
  );
  await fits('creators');
  await choice.selectOption({ index: 0 });
  await eventually(async () =>
    assert.equal(
      await name.inputValue(),
      'Clay, renamed',
      'What was typed for one creator waits there',
    ),
  );
  await page.goto('/settings');
  await heading('Team').waitFor();
  await page
    .getByText(/You own a team\. While other people are in it/)
    .waitFor();
  await fits('settings');

  // The list of workspaces, by keyboard, and what each says about itself.
  if (visitor.isPhone) await button('Open menu').click();
  await button(/^Workspace: Clay and Fire/)
    .filter({ visible: true })
    .focus();
  await page.keyboard.press('Enter');
  await page.getByText(/Everyone in the team sees what is here/).waitFor();
  await menuItem('Your own workspace').waitFor();
  await fits('switch');
  await menuItem('Your own workspace').press('Enter');
  await page.waitForURL(/dashboard/);
  await heading(/^Good /).waitFor();
  assert.equal(await page.getByText('Film the glaze').count(), 0);
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const passed = await runJourneys(
  {
    together,
    'apart on a phone': () => apart(375),
    'apart on a laptop': () => apart(1024),
    'screens at 375': () => screens(375),
    'screens at 768': () => screens(768),
    'screens at 1024': () => screens(1024),
    'screens at 1440': () => screens(1440),
  },
  { browser, output, only: process.argv[2] },
);
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
