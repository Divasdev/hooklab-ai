/**
 * Accounts, projects and Creator DNA in a real browser, on a computer and a
 * phone at the same time: npm run test:ui:accounts
 *
 * It starts the site and a stand-in for Supabase itself (supabase-local.mjs),
 * and every AI reply is made up here. No real project or quota is touched.
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { startSite } from './site-with-accounts.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = await mkdtemp(join(tmpdir(), 'hooklab-accounts-'));

const frameworks = [
  ...['CURIOSITY GAP', 'BOLD CLAIM', 'PATTERN INTERRUPT', 'STORY OPEN'],
  ...['CONTROVERSY', 'STAT SHOCK', 'DIRECT CALLOUT', 'COLD OPEN'],
  ...['QUESTION HOOK', 'STAKES FIRST'],
];
const limits = { ideas: 3, generate: 3, rewrite: 5, expand: 2, ask: 15 };

const site = await startSite({ confirmEmail: true });
const { supabase } = site;
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
});

/** The page updates a moment after a click, so a check gets a few tries. */
const eventually = async (check) => {
  const deadline = Date.now() + 4000;
  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
};

const openVisitor = async (width) => {
  const context = await browser.newContext({
    baseURL: site.url,
    viewport: { width, height: 900 },
    reducedMotion: 'reduce',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const server = { errors: [], cuts: [], events: [], label: 'Hook', delay: 0 };
  page.on('pageerror', (error) => server.errors.push(error.message));

  await context.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const resetAt = Date.now() + 5 * 3_600_000;
    if (path === '/api/account') {
      if (request.method() === 'POST') server.events.push(request.postData());
      return route.fulfill({
        json: {
          plan: 'free',
          usage: Object.fromEntries(
            Object.entries(limits).map(([action, limit]) => [
              action,
              {
                used: action === 'generate' ? server.cuts.length : 0,
                limit,
              },
            ]),
          ),
          resetAt,
          waitlistOpen: true,
        },
      });
    }
    if (path === '/api/billing') {
      // Pro isn't sold here; ui-billing.mjs is about that.
      assert.equal(request.method(), 'GET', 'Nobody starts a payment here');
      const nothing = { prices: [], subscriptions: [], payments: [] };
      return route.fulfill({ json: { open: false, mode: null, ...nothing } });
    }
    assert.equal(path, '/api/generate-hooks', 'Only hooks are asked for here');
    const body = request.postDataJSON();
    server.cuts.push(body);
    const { label } = server;
    await new Promise((resolve) => setTimeout(resolve, server.delay));
    return route.fulfill({
      json: {
        mode: 'generate',
        hooks: frameworks.map((framework, index) => ({
          framework,
          text: `${label} ${index + 1}: this bus ticket changed my trip.`,
          why: 'Opens a question about the ticket.',
          timecode: '00:00–00:05',
          best_pick: index === 0,
          scores: {
            ...{ curiosity: 80, clarity: 88 },
            ...{ scroll_stop: 81, platform_fit: 90 },
          },
        })),
      },
    });
  });

  const button = (name, scope = page) =>
    scope.getByRole('button', { name, exact: typeof name === 'string' });
  const box = (name, scope = page) =>
    scope.getByRole('textbox', { name, exact: typeof name === 'string' });
  const heading = (name) => page.getByRole('heading', { name }).first();
  const isPhone = width < 768;
  /** Opens the drawer first where there is no side bar. */
  const menu = async () => {
    if (isPhone) await button('Open menu').click();
  };
  const visitor = {
    ...{ context, page, server, button, box, heading, isPhone },
    cards: page
      .locator('article')
      .filter({ has: page.getByRole('button', { name: 'More actions' }) }),
    go: async (name) => {
      await menu();
      await page
        .getByRole('navigation', { name: 'Workspace' })
        .getByRole('link', { name, exact: true })
        .filter({ visible: true })
        .click();
    },
    account: async (item) => {
      await menu();
      await button(/account menu$/)
        .filter({ visible: true })
        .click();
      await page.getByRole('menuitem', { name: item }).click();
    },
    signIn: async (email, password = 'password123') => {
      await box('Email').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await button('Sign in').click();
    },
    fits: async (label) => {
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        `No sideways scrolling on ${label} at ${width}`,
      );
      await page.screenshot({
        path: join(output, `${label}-${width}.png`),
        fullPage: true,
      });
    },
    toast: (text) =>
      page.getByRole('status').filter({ hasText: text }).first().waitFor(),
    /** What this browser keeps, by key. */
    stored: () => page.evaluate(() => ({ ...localStorage })),
  };
  return visitor;
};

const rows = async (table, email) =>
  (
    await supabase.db.query(
      `select t.* from public.${table} t join auth.users u
         on u.id = t.${table === 'profiles' ? 'id' : 'user_id'}
       where u.email = $1`,
      [email],
    )
  ).rows;
const linkFor = (email, type) =>
  eventually(async () => {
    const found = supabase.emails.findLast(
      (message) => message.to === email && message.type === type,
    );
    assert.ok(found, `A ${type} email to ${email}`);
    return found.link;
  });

/** From a guest's first hooks to a second person on the same computer. */
const wholeJourney = async (width) => {
  const visitor = await openVisitor(width);
  const { page, server, button, box, heading, cards, go, fits } = visitor;
  const email = `asha-${width}@example.com`;

  // 1. A guest makes hooks from the home page and saves one.
  await page.goto('/');
  await page.getByRole('link', { name: 'Get started' }).waitFor();
  await fits('home');
  await box('Your video idea or script').fill(
    'A night bus to Jaipur with one bag and no plan',
  );
  await button('Cut 10 hooks').click();
  await cards.first().waitFor();
  assert.equal(new URL(page.url()).pathname, '/app/create');
  assert.equal(server.cuts[0].creator, undefined, 'Nothing about a guest');
  await button('Save hook', cards.first()).click();
  assert.equal(await button('Add to a project').count(), 0);

  // 2. Sign up, confirm the email, answer the questions.
  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'Create an account' }).click();
  await box('Your name').fill('Asha Rai');
  await box('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('short');
  await button('Create account').click();
  await page.getByRole('alert').first().waitFor();
  assert.equal(supabase.emails.filter(({ to }) => to === email).length, 0);
  await page.getByLabel('Password', { exact: true }).fill('password123');
  await fits('signup');
  await button('Create account').click();
  await heading('Check your inbox').waitFor();
  await page.goto(await linkFor(email, 'signup'));
  await heading('Who are you, and what do you make?').waitFor();
  assert.equal(new URL(page.url()).search, '', 'No code left in the address');
  await fits('onboarding');
  await box('Creator name').fill('Asha goes');
  await button('Travel').click();
  await box(/^Your main topic/).fill('budget Himachal trips');
  await button('Continue').click();
  await heading('Where do you post?').waitFor();
  await button('Instagram Reels').click();
  await button('Continue').click();
  await heading('Who are you talking to?').waitFor();
  // Leaving halfway keeps the place and the answers.
  await page.reload();
  await heading('Who are you talking to?').waitFor();
  await box(/^Who are your videos for/).fill('Students who travel cheaply');
  await button('Hinglish').click();
  await button('Continue').click();
  await heading('How should it sound?').waitFor();
  await button('Story').click();
  await button('Funny').click();
  await button('Continue').click();
  await heading('Your Creator DNA').waitFor();
  await page.getByText('Travel: budget Himachal trips').waitFor();
  await button('Open dashboard').click();
  await heading(/^Good .*, Asha/).waitFor();
  assert.equal(new URL(page.url()).pathname, '/dashboard');

  // 9. The guest's work is offered, copied once, and stays where it was.
  assert.equal((await rows('saved_hooks', email)).length, 0, 'Asked first');
  await fits('dashboard-new');
  await button('Import existing data').click();
  await visitor.toast('Copied 2 items into your account.');
  assert.equal((await rows('saved_hooks', email)).length, 1);
  assert.equal((await rows('generation_history', email)).length, 1);
  await button('Close').click();
  await page.reload();
  await page.getByText('Hook 1: this bus ticket').first().waitFor();
  assert.equal(await button('Import existing data').count(), 0);
  assert.ok((await visitor.stored()).hooklab_saved_hooks_v1.includes('Hook 1'));

  // 4. Creator DNA: checked, saved, and kept after a reload.
  await go('Creator DNA');
  await heading('Creator DNA').waitFor();
  const avoid = page.getByLabel(/^Words you never want to see/);
  await avoid.fill('insane');
  await avoid.press('Enter');
  await box(/^Your style in your own words/).fill('Short and honest.');
  await button('Save changes').click();
  await eventually(async () => {
    const [dna] = await rows('creator_profiles', email);
    assert.deepEqual(dna.words_to_avoid, ['insane']);
    assert.equal(dna.writing_style, 'Short and honest.');
  });
  await fits('creator-dna');
  await page.reload();
  await eventually(async () =>
    assert.equal(
      await box(/^Your style in your own words/).inputValue(),
      'Short and honest.',
    ),
  );

  // 5. A project: made, found, renamed, and its status changed.
  await go('Projects');
  await button('New project').last().click();
  const dialog = page.getByRole('dialog');
  await box('Name', dialog).fill('Night bus');
  await box(/^Video idea/, dialog).fill('What a night bus to Jaipur costs');
  await fits('project-dialog');
  await button('Create project', dialog).click();
  await heading('Night bus').waitFor();
  const projectUrl = new URL(page.url()).pathname;
  assert.match(projectUrl, /^\/projects\/[0-9a-f-]{36}$/);
  await button('Rename the project').click();
  await box('Project name').fill('Night bus to Jaipur');
  await box('Project name').press('Enter');
  await heading('Night bus to Jaipur').waitFor();
  await page.getByLabel('Status').selectOption({ label: 'In progress' });
  await box(/^Notes/).fill('Ask the driver first.');
  await eventually(async () => {
    const [project] = await rows('projects', email);
    assert.equal(project.title, 'Night bus to Jaipur');
    assert.equal(project.status, 'in_progress');
    assert.equal(project.notes, 'Ask the driver first.');
  });

  // 6. Hooks for that project start from its idea and from Creator DNA.
  server.label = 'Bus line';
  await button('Generate hooks').click();
  await page.getByText('Writing for').waitFor();
  const script = page.getByLabel('Your script');
  await eventually(async () =>
    assert.equal(await script.inputValue(), 'What a night bus to Jaipur costs'),
  );
  await button(/^Cut 10 hooks/).click();
  await cards.first().getByText('Bus line 1').waitFor();
  const asked = server.cuts.at(-1);
  assert.equal(asked.platform, 'Instagram Reels');
  assert.equal(asked.language, 'Hinglish');
  assert.equal(asked.tone, 'Story');
  assert.deepEqual(asked.creator.dna.avoid, ['insane']);
  assert.equal(asked.creator.dna.audience, 'Students who travel cheaply');
  assert.ok(!JSON.stringify(asked).includes('Asha'), 'No name to the AI');
  assert.ok(!JSON.stringify(asked).includes('@'), 'No email to the AI');
  await fits('studio');

  // 7 and 8. Keep two, pick the final one, and find it all again.
  await button(/^Add to Night bus/, cards.nth(0)).click();
  await cards.nth(0).getByText('In this project').waitFor();
  await button(/^Add to Night bus/, cards.nth(1)).click();
  await button('Make it the final hook', cards.nth(1)).click();
  await button('Final hook', cards.nth(1)).waitFor();
  const kept = await rows('project_hooks', email);
  assert.deepEqual(
    kept.map((hook) => [hook.hook_text.slice(0, 10), hook.is_selected]),
    [
      ['Bus line 1', false],
      ['Bus line 2', true],
    ],
  );
  await page.goto(projectUrl);
  await page.getByText('Bus line 2').first().waitFor();
  await fits('project');
  const list = page.getByRole('region', { name: 'Hooks', exact: true });
  assert.match(
    await list.getByRole('listitem').first().innerText(),
    /^Final hook\s+Bus line 2/,
  );
  assert.equal(await list.getByRole('listitem').count(), 2);
  await button('Make it the final hook', list).click();
  await eventually(async () =>
    assert.match(
      await list.getByRole('listitem').first().innerText(),
      /Bus line 1/,
    ),
  );

  // The dashboard counts what is really there.
  await go('Home');
  await heading(/^Good .*, Asha/).waitFor();
  const overview = page.getByRole('region', { name: 'Workspace', exact: true });
  await eventually(async () =>
    assert.match(
      (await overview.innerText()).replace(/\s+/g, ' '),
      /Total projects 1 Active projects 1 Saved hooks 1 Generation runs 2/,
    ),
  );
  await fits('dashboard');
  await page.getByRole('link', { name: 'Compare hooks' }).click();
  await page
    .getByLabel(/Hook B/)
    .first()
    .waitFor();

  // Settings: the file holds the work but no password or key.
  await go('Settings');
  await heading('Settings').waitFor();
  await fits('settings');
  const download = page.waitForEvent('download');
  await button('Download everything').click();
  const file = join(output, `export-${width}.json`);
  await (await download).saveAs(file);
  const saved = await readFile(file, 'utf8');
  assert.ok(saved.includes('Night bus to Jaipur') && saved.includes(email));
  assert.doesNotMatch(saved, /password123|access_token|refresh_token|HL1-/);
  const history = page.getByLabel(/^Save my runs/);
  await history.click();
  await eventually(async () => assert.equal(await history.isChecked(), false));
  await eventually(async () => {
    const [row] = await rows('user_preferences', email);
    assert.equal(row.save_history, false);
  });

  // With history off, a run is not stored.
  await go('Hook Studio');
  await page
    .getByRole('radio', { name: 'Generate' })
    .or(button('Generate'))
    .first()
    .click();
  await script.fill('A second idea about trains this time');
  await button(/^Cut 10 hooks/).click();
  await eventually(() => assert.equal(server.cuts.length, 3));
  await cards.first().waitFor();
  assert.equal((await rows('generation_history', email)).length, 2);

  // 10. Signed out: the guest's own work is back and the account's is gone.
  await visitor.account('Sign out');
  await page.waitForURL('**/app');
  await page.goto('/app/library');
  await page.getByText('Hook 1: this bus ticket').first().waitFor();
  assert.equal(await page.getByText('Bus line').count(), 0);
  await page.goto('/app/create');
  assert.doesNotMatch(
    await page.getByLabel('Your script').inputValue(),
    /train/,
  );
  assert.equal((await visitor.stored())['hooklab-session'], undefined);
  await page.goto('/projects');
  await heading('Sign in').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('next'), '/projects');

  // 11. Another person on this computer sees nothing of the first.
  const other = `ravi-${width}@example.com`;
  await supabase.addUser(other, 'password123', 'Ravi');
  await visitor.signIn(other);
  await heading('Projects').waitFor();
  await page.getByText('Start with one video').waitFor();
  assert.equal(await page.getByText('Night bus').count(), 0);
  await page.goto(projectUrl);
  await heading('Project not found').waitFor();
  await page.goto('/app/library');
  await page
    .getByText('Nothing saved yet')
    .or(heading(/Library/))
    .first()
    .waitFor();
  assert.equal(await page.getByText('this bus ticket').count(), 0);
  await page.goto('/studio/hooks');
  assert.equal(await page.getByLabel('Your script').inputValue(), '');

  // 3. The first person signs in again and lands on the dashboard.
  await visitor.account('Sign out');
  await page.waitForURL('**/app');
  await page.goto('/login');
  await visitor.signIn(email);
  await heading(/^Good .*, Asha/).waitFor();
  await page.getByText('Night bus to Jaipur').first().waitFor();

  const sent = server.events.join(' ');
  assert.doesNotMatch(sent, /bus|Asha|example\.com|Jaipur/, 'Counts only');
  assert.deepEqual(server.errors, []);
  await visitor.context.close();
};

/** Hooks must never land in a project they were not written for. */
const rightProject = async () => {
  const visitor = await openVisitor(1024);
  const { page, server, button, box, heading, cards, go } = visitor;
  const email = 'race@example.com';
  await supabase.addUser(email, 'password123', 'Race');
  await page.goto('/login');
  await visitor.signIn(email);
  await button('Skip for now').click();
  await heading(/^Good/).waitFor();

  const makeProject = async (name, idea) => {
    await go('Projects');
    await button('New project').last().click();
    const dialog = page.getByRole('dialog');
    await box('Name', dialog).fill(name);
    await box(/^Video idea/, dialog).fill(idea);
    await button('Create project', dialog).click();
    await heading(name).waitFor();
  };
  await makeProject('First', 'The idea of the first project');
  await makeProject('Second', 'The idea of the second project');

  // Ask for the first project, then move to the second before the answer.
  await go('Projects');
  await page
    .getByRole('link', { name: /^First/ })
    .first()
    .click();
  await heading('First').waitFor();
  await button('Generate hooks').click();
  await eventually(async () =>
    assert.match(
      await page.getByLabel('Your script').inputValue(),
      /first project/,
    ),
  );
  server.label = 'For the first';
  server.delay = 900;
  await button(/^Cut 10 hooks/).click();
  await eventually(() => assert.equal(server.cuts.length, 1));
  await go('Projects');
  await page
    .getByRole('link', { name: /^Second/ })
    .first()
    .click();
  await heading('Second').waitFor();
  await go('Hook Studio');
  await cards.first().getByText('For the first 1').waitFor();
  await button('Switch').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Second/ })
    .click();
  await page.getByText('Writing for Second').waitFor();
  // The results on screen still belong to the first project.
  await button('Add to First', cards.first()).click();
  await cards.first().getByText('In this project').waitFor();
  const [first] = (await rows('projects', email)).filter(
    ({ title }) => title === 'First',
  );
  const [hook] = await rows('project_hooks', email);
  assert.equal(hook.project_id, first.id, 'Kept with its own project');
  const [run] = await rows('generation_history', email);
  assert.equal(run.project_id, first.id, 'The run too');

  // Leaving the project: a hook then asks where it should go.
  server.delay = 0;
  server.label = 'Loose';
  await button('Leave project').click();
  await page.getByText('Not in a project.').waitFor();
  await page.getByLabel('Your script').fill('Something for no project at all');
  await button(/^Cut 10 hooks/).click();
  await cards.first().getByText('Loose 1').waitFor();
  await button('Add to a project', cards.first()).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'New project' })
    .click();
  await box('Name of the new project').fill('Made from a hook');
  await button('Create project').click();
  await visitor.toast('Added to "Made from a hook".');

  // The project menu: copy, archive with undo, delete after a question.
  await go('Projects');
  const act = async (name, item) => {
    await button(`Actions for ${name}`).first().click();
    await page.getByRole('menuitem', { name: item }).click();
  };
  await act('First', 'Duplicate');
  await eventually(async () =>
    assert.equal((await rows('projects', email)).length, 4),
  );
  await act('Second', 'Archive');
  await eventually(async () =>
    assert.equal(await button('Actions for Second').count(), 0),
  );
  await button('Undo').click();
  await button('Actions for Second').waitFor();
  await act('Second', 'Delete…');
  await page
    .getByRole('alertdialog')
    .or(page.getByRole('dialog'))
    .first()
    .waitFor();
  assert.equal((await rows('projects', email)).length, 4, 'Asks first');
  await page
    .getByRole('button', { name: /^Delete/ })
    .last()
    .click();
  await eventually(async () =>
    assert.equal((await rows('projects', email)).length, 3),
  );
  await page.getByLabel('Search projects').fill('made from');
  await eventually(async () =>
    assert.equal(await button(/^Actions for/).count(), 1),
  );
  await visitor.fits('projects');
  assert.deepEqual(server.errors, []);
  await visitor.context.close();
};

/** Signing in in every other way, and what happens when it goes wrong. */
const signingIn = async () => {
  const visitor = await openVisitor(768);
  const { page, server, button, box, heading } = visitor;
  const email = 'mira@example.com';
  await supabase.addUser(email, 'password123', 'Mira');

  // A page that needs an account is remembered; another site is not.
  await page.goto('/settings#data');
  await heading('Sign in').waitFor();
  await visitor.signIn(email, 'wrong-password');
  await page.getByRole('alert').first().waitFor();
  await visitor.signIn(email);
  await heading('Settings').waitFor();
  await visitor.account('Sign out');
  await page.waitForURL('**/app');
  for (const next of [
    'https://example.org/',
    '//example.org',
    '/\\example.org',
  ]) {
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await visitor.signIn(email);
    await heading(/^(Good|Who are you)/).waitFor();
    assert.equal(new URL(page.url()).origin, site.url, next);
    if (page.url().includes('onboarding')) {
      await button('Skip for now').click();
      await heading(/^Good/).waitFor();
    }
    await visitor.account('Sign out');
    await page.waitForURL('**/app');
  }

  // Forgotten password, with a link that works once.
  await page.goto('/forgot-password');
  await box('Email').fill('nobody@example.com');
  await button('Send the link').click();
  await heading('Check your inbox').waitFor();
  await page.goto('/forgot-password');
  await box('Email').fill(email);
  await button('Send the link').click();
  await heading('Check your inbox').waitFor();
  const link = await linkFor(email, 'recovery');
  await page.goto(link);
  await heading('Choose a new password').waitFor();
  await page
    .getByLabel(/^New password/)
    .first()
    .fill('new-password-1');
  await page
    .getByRole('button', { name: /password$/i })
    .last()
    .click();
  await heading(/^Good/).waitFor();
  await visitor.account('Sign out');
  await page.waitForURL('**/app');
  await page.goto('/login');
  await visitor.signIn(email, 'new-password-1');
  await heading(/^Good/).waitFor();

  // Out in one tab is out in the other, and private data leaves the screen.
  const second = await visitor.context.newPage();
  await second.goto('/dashboard');
  await second.getByRole('heading', { name: /^Good/ }).waitFor();
  await visitor.account('Sign out');
  await second.waitForURL(/\/(app|login)/);

  // Google.
  await page.goto('/login?next=/projects');
  await button('Continue with Google').click();
  await heading(/^(Projects|Who are you)/).waitFor();
  assert.equal(new URL(page.url()).search, '', 'No code left in the address');

  // The service is down: say so, keep the page, and recover.
  const down = '**/rest/v1/projects?*';
  await visitor.context.route(down, (route) =>
    route.fulfill({ status: 503, json: { message: 'Down' } }),
  );
  await page.goto('/projects');
  await button('Try again').first().waitFor();
  await visitor.fits('projects-down');
  await visitor.context.unroute(down);
  await button('Try again').first().click();
  await page.getByText('Start with one video').waitFor();

  // A stored sign-in that can't be checked, then one that is really over.
  const age = () =>
    page.evaluate(() => {
      const session = JSON.parse(localStorage.getItem('hooklab-session'));
      session.expires_at = 1;
      localStorage.setItem('hooklab-session', JSON.stringify(session));
    });
  const tokens = '**/auth/v1/token?*';
  await visitor.context.route(tokens, (route) => route.abort());
  await age();
  await page.reload();
  await button('Try again').waitFor({ timeout: 15_000 });
  await visitor.fits('unreachable');
  await visitor.context.unroute(tokens);
  await button('Try again').click();
  await page.getByText('Start with one video').waitFor();
  await visitor.context.route(tokens, (route) =>
    route.fulfill({
      status: 400,
      json: { error_code: 'refresh_token_not_found', msg: 'Not found' },
    }),
  );
  await age();
  await page.reload();
  await heading('Sign in').waitFor();
  await page.getByText(/session ended/i).waitFor();
  assert.equal(new URL(page.url()).searchParams.get('next'), '/projects');
  await visitor.fits('expired');
  assert.deepEqual(server.errors, []);
  await visitor.context.close();
};

const started = Date.now();
const journeys = {
  'computer: guest to second account': () => wholeJourney(1440),
  'phone: guest to second account': () => wholeJourney(375),
  'the right project': rightProject,
  'signing in': signingIn,
};
const only = process.argv[2];
const results = await Promise.all(
  Object.entries(journeys)
    .filter(([name]) => !only || name.includes(only))
    .map(async ([name, run]) => {
      try {
        await run();
        console.log(`ok      ${name}`);
        return true;
      } catch (error) {
        console.error(`FAILED  ${name}\n${error.stack}`);
        for (const [index, page] of browser
          .contexts()
          .flatMap((context) => context.pages())
          .entries()) {
          await page
            .screenshot({ path: join(output, `failed-${index}.png`) })
            .catch(() => {});
        }
        return false;
      }
    }),
);
await browser.close();
await site.close();
console.log(
  `${((Date.now() - started) / 1000).toFixed(0)} s. Screenshots: ${output}`,
);
process.exit(results.every(Boolean) ? 0 : 1);
