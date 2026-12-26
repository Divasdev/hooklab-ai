import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { startGuestSite } from './site-with-accounts.mjs';

/**
 * Walks through the app in a real browser with every API reply mocked, on a
 * phone and a desktop size at the same time. No AI request is ever made. It
 * starts a site of its own, unless TEST_BASE_URL names one.
 */
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = await mkdtemp(join(tmpdir(), 'hooklab-ui-'));
const ownSite = process.env.TEST_BASE_URL ? null : await startGuestSite();
const baseURL = process.env.TEST_BASE_URL || ownSite.url;
const validKey = 'HL1-creator01-20991231-0123456789abcdef01234567';

const frameworks = [
  'CURIOSITY GAP',
  'BOLD CLAIM',
  'PATTERN INTERRUPT',
  'STORY OPEN',
  'CONTROVERSY',
  'STAT SHOCK',
  'DIRECT CALLOUT',
  'COLD OPEN',
  'QUESTION HOOK',
  'STAKES FIRST',
];
const makeHooks = (mode) =>
  frameworks.map((framework, index) => ({
    framework,
    text: `${mode === 'roast' ? 'Rewritten' : 'Original'} hook ${index + 1}: this editing mistake cost me hours.`,
    why: 'Opens a specific question about the editing workflow.',
    timecode: '00:00–00:05',
    best_pick: index === 0,
    scores: { curiosity: 80, clarity: 88, scroll_stop: 81, platform_fit: 90 },
    ...(index === 0 ? { check_numbers: ['₹4,000'] } : {}),
  }));
const makeIdeas = (batch) =>
  Array.from({ length: 6 }, (_, index) => ({
    title: `Idea ${batch}.${index + 1}: a bus trip on camera`,
    angle: 'Show the real bill instead of saying it was cheap.',
    format: 'Walk and talk',
    hook: `First line ${batch}.${index + 1} for the bus trip.`,
    shots: ['Ticket in hand', 'Window seat', 'The last stop'],
    effort: 'quick',
    ...(index === 0 ? { fill_in: 'what the ticket cost you' } : {}),
  }));
const outline = (hook) => ({
  outline: {
    hook_recap: hook,
    beats: ['SETUP', 'TENSION', 'TURN', 'PAYOFF'].map((label, index) => ({
      label,
      duration_hint: `0:${10 + index * 10}-0:${20 + index * 10}`,
      description: 'Show the relevant part of the editing workflow.',
    })),
    cta_suggestion: 'Invite viewers to try the workflow.',
  },
});
const compare = {
  winner: 'A',
  confidence: 82,
  summary: 'A makes the editing problem more specific.',
  analysis: Object.fromEntries(
    ['clarity', 'curiosity', 'emotion', 'retention'].map((key) => [
      key,
      { winner: 'A', reason: 'The opening has a more concrete promise.' },
    ]),
  ),
  improvedHook: 'This tiny editing change saved me an entire afternoon.',
};
const roast = {
  grade: 'B',
  bullets: ['Be specific.', 'Show stakes.', 'Tighten it.', 'Show the payoff.'],
  biggest_fix: 'Name the editing mistake.',
};
const limits = {
  free: {
    generate: 3,
    rewrite: 5,
    expand: 2,
    ideas: 3,
    ask: 15,
    voice: 0,
    plan: 0,
  },
  pro: {
    generate: 100,
    rewrite: 200,
    expand: 100,
    ideas: 40,
    ask: 200,
    voice: 10,
    plan: 10,
  },
};

/** A fresh visitor with a mocked server that remembers what it was asked. */
const openVisitor = async (browser, width) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width, height: 900 },
    reducedMotion: 'reduce',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const resetAt = Date.now() + 5 * 60 * 60 * 1000;
  const server = {
    errors: [],
    events: [],
    studio: [],
    used: {},
    cuts: 0,
    lastCut: null,
    lastExpansion: null,
    limitReached: false,
    fail: new Set(),
    delay: 0,
  };
  page.on('pageerror', (error) => server.errors.push(error.message));

  const planOf = (route) =>
    route.request().headers()['x-hooklab-license'] === validKey
      ? 'pro'
      : 'free';
  const reply = async (route, action, json) => {
    const plan = planOf(route);
    server.used[action] = (server.used[action] ?? 0) + 1;
    await route.fulfill({
      json,
      headers: {
        'X-HookLab-Usage': JSON.stringify({
          action,
          plan,
          used: server.used[action],
          limit: limits[plan][action],
          resetAt,
        }),
      },
    });
  };
  const wait = () =>
    new Promise((resolve) => setTimeout(resolve, server.delay));

  await page.route('**/api/account', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      if (body.action === 'event') server.events.push(body);
      return route.fulfill({ json: { ok: true } });
    }
    const key = route.request().headers()['x-hooklab-license'];
    const plan = planOf(route);
    return route.fulfill({
      json: {
        plan,
        usage: Object.fromEntries(
          Object.entries(limits[plan]).map(([action, limit]) => [
            action,
            { used: plan === 'pro' ? 0 : (server.used[action] ?? 0), limit },
          ]),
        ),
        resetAt,
        waitlistOpen: true,
        ...(plan === 'pro'
          ? { licenseExpiresAt: resetAt + 30 * 86_400_000 }
          : key
            ? { licenseError: "That key isn't valid." }
            : {}),
      },
    });
  });
  await page.route('**/api/studio', async (route) => {
    const body = route.request().postDataJSON();
    server.studio.push(body);
    await wait();
    if (server.fail.has(body.action)) {
      return route.fulfill({ status: 502, json: { error: 'Internal detail' } });
    }
    if (body.action === 'ideas') {
      return reply(route, 'ideas', {
        ideas: makeIdeas((server.used.ideas ?? 0) + 1),
      });
    }
    if (body.action === 'idea') {
      return reply(route, 'rewrite', {
        idea: { ...makeIdeas(7)[0], title: 'One other idea about the bus' },
      });
    }
    if (body.action === 'ask') {
      return reply(route, 'ask', {
        reply: 'Start with the ticket in your hand.\nSay the total first.',
        suggestions: ['Write that script for me'],
        video_idea: 'What a night bus to Jaipur really costs, ticket by ticket',
      });
    }
    if (body.action === 'plan') {
      return reply(route, 'plan', {
        theme: 'One trip, told honestly',
        videos: makeIdeas(9)
          .slice(0, body.videos)
          .map((idea) => ({ ...idea, purpose: 'reach' })),
      });
    }
    return reply(route, 'voice', {
      voice: {
        summary: 'Short and dry. You say the price and move on.',
        traits: ['Short sentences'],
        avoid: ['Hype words'],
        phrases: ['seedhi baat'],
        sample: 'Do din, ek bag, aur yeh raha bill.',
      },
    });
  });
  await page.route('**/api/generate-hooks', async (route) => {
    const request = route.request().postDataJSON();
    if (server.limitReached && planOf(route) === 'free') {
      return route.fulfill({
        status: 429,
        json: {
          error: 'Daily limit reached.',
          code: 'daily_limit',
          usage: {
            action: 'generate',
            plan: 'free',
            used: 3,
            limit: 3,
            resetAt,
          },
        },
      });
    }
    server.cuts += 1;
    server.lastCut = request;
    await wait();
    return reply(
      route,
      'generate',
      request.mode === 'compare'
        ? { mode: 'compare', compare }
        : {
            mode: request.mode,
            hooks: makeHooks(request.mode),
            ...(request.mode === 'roast' ? { roast } : {}),
          },
    );
  });
  await page.route('**/api/expand-hook', async (route) => {
    server.lastExpansion = route.request().postDataJSON();
    await new Promise((resolve) => setTimeout(resolve, 250));
    return server.fail.has('expand')
      ? route.fulfill({ status: 429, json: { error: 'Busy', code: 'busy' } })
      : route.fulfill({ json: outline(server.lastExpansion.hook) });
  });

  const button = (name, scope = page) =>
    scope.getByRole('button', { name, exact: typeof name === 'string' });
  const box = (name, scope = page) =>
    scope.getByRole('textbox', { name, exact: typeof name === 'string' });
  const tools = {
    page,
    server,
    button,
    box,
    cards: page
      .locator('article')
      .filter({ has: page.getByRole('button', { name: 'More actions' }) }),
    ideas: page
      .locator('article:visible')
      .filter({ has: page.getByRole('button', { name: 'Write hooks' }) }),
    go: (name) =>
      page
        .getByRole('link', { name, exact: true })
        .filter({ visible: true })
        .first()
        .click(),
    openYou: () =>
      page
        .getByRole('link', { name: /^You/ })
        .filter({ visible: true })
        .click(),
    shot: (name) =>
      page.screenshot({ path: join(output, `${name}-${width}.png`) }),
    fits: async (label) =>
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        `No sideways scrolling on ${label} at ${width}`,
      ),
    download: async (action, name) => {
      const waiting = page.waitForEvent('download');
      await action();
      const path = join(output, `${width}-${name}`);
      await (await waiting).saveAs(path);
      return path;
    },
    clipboard: () => page.evaluate(() => navigator.clipboard.readText()),
    close: () => context.close(),
  };
  return tools;
};

/** Setup, ideas, hooks for an idea, results, history, backup and deletion. */
/** The page updates a moment after a click, so a check gets a few tries. */
const eventually = async (check) => {
  const deadline = Date.now() + 3000;
  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
};

const newCreator = async (browser, width) => {
  const visitor = await openVisitor(browser, width);
  const { page, server, button, box, cards, ideas, go, fits, shot } = visitor;

  await page.goto('/app');
  await page
    .getByRole('heading', { name: 'What kind of videos do you make?' })
    .waitFor();
  await fits('setup');
  await shot('setup');
  await button('Something else').click();
  await button('Continue').click();
  await page.getByText('Write what your videos are about.').waitFor();
  await button('Back').click();
  await button('Travel').click();
  await button('Budget trips').click();
  await button('Continue').click();
  await button('Instagram Reels').click();
  await button('Hinglish').click();
  await page.getByRole('radio', { name: /Build loyal viewers/ }).check();
  await shot('setup-last');
  await button('Get my first ideas').click();
  await ideas.first().waitFor();
  await eventually(async () => assert.equal(await ideas.count(), 6));
  assert.equal(server.studio.length, 1, 'Setup asks for ideas exactly once');
  assert.deepEqual(server.studio[0].creator, {
    profile: {
      type: 'travel',
      niche: 'Budget trips',
      platform: 'Instagram Reels',
      language: 'Hinglish',
      goal: 'trust',
    },
  });
  assert.deepEqual(
    server.events.map(({ event, detail }) => [event, detail]),
    [
      ['setup_done', 'travel'],
      ['ideas_made', undefined],
    ],
  );
  await fits('today');
  await shot('today');

  // "Not for me" removes an idea, and the next request avoids it.
  await button('Not for me', ideas.nth(5)).click();
  await eventually(async () => assert.equal(await ideas.count(), 5));
  await button('Save idea', ideas.nth(1)).click();
  // Another idea in the place of one: the others stay, and it can go back.
  await button('More for this idea', ideas.nth(2)).click();
  await page
    .getByRole('menuitem', { name: /^Another/ })
    .first()
    .click();
  await ideas.nth(2).getByText('One other idea about the bus').waitFor();
  assert.equal(await ideas.count(), 5);
  assert.equal(server.studio.at(-1).action, 'idea');
  assert.ok(
    server.studio.at(-1).avoid.includes('Idea 1.6: a bus trip on camera'),
  );
  await button('Undo').last().click();
  await ideas.nth(2).getByText('Idea 1.3: a bus trip on camera').waitFor();
  server.fail.add('ideas');
  await box(/Anything happening today/).fill('In Jaipur until Sunday');
  await button('New ideas').click();
  await page.getByText('Something went wrong on our end. Try again.').waitFor();
  await eventually(async () =>
    assert.equal(
      await ideas.count(),
      5,
      'A failed request keeps the old ideas',
    ),
  );
  server.fail.clear();
  await button('Try again').click();
  await page.getByText('Idea 2.1: a bus trip on camera').first().waitFor();
  assert.equal(server.studio.at(-1).focus, 'In Jaipur until Sunday');
  assert.ok(
    server.studio.at(-1).avoid.includes('Idea 1.6: a bus trip on camera'),
  );

  // An idea goes to Create with the creator's own settings.
  await button('Write hooks', ideas.first()).click();
  await page.waitForURL(/\/app\/create$/);
  const script = box('Your script');
  await eventually(async () =>
    assert.match(await script.inputValue(), /Idea 2\.1.*First line 2\.1/s),
  );
  await page
    .getByText('what the ticket cost you')
    .filter({ visible: true })
    .waitFor();
  await fits('create');

  // Leaving while hooks are being written must not lose them.
  server.delay = 500;
  await button('Cut 10 hooks').click();
  await go('Today');
  await page.waitForTimeout(700);
  await go('Create');
  await cards.first().waitFor();
  server.delay = 0;
  assert.equal(server.cuts, 1);
  assert.equal(server.lastCut.platform, 'Instagram Reels');
  assert.equal(server.lastCut.language, 'Hinglish');
  assert.equal(server.lastCut.creator.profile.type, 'travel');
  await cards.first().getByText('Check ₹4,000.').waitFor();
  await fits('results');
  await shot('results');

  // Marking a hook as posted, and as bad, sends no text.
  const first = cards.first();
  await button('More actions', first).click();
  await button('I posted this', first).click();
  await button('Bad hook', first).click();
  await button('Sounds like AI', first).click();
  await first.getByText("Thanks, that's counted.").waitFor();
  assert.deepEqual(server.events.slice(-2), [
    { action: 'event', event: 'hook_posted' },
    { action: 'event', event: 'hook_bad', detail: 'sounds_ai' },
  ]);

  // Library: saved idea, posted hook with a result, and history.
  await go('Library');
  await page.getByText('No saved hooks yet').waitFor();
  await go(/^Ideas/);
  await ideas.first().waitFor();
  await eventually(async () => assert.equal(await ideas.count(), 1));
  await go(/^Results/);
  await page.getByRole('link', { name: 'Videos', exact: true }).click();
  await page.getByRole('button', { name: /No numbers yet$/ }).click();
  await button('Worked').click();
  await button('Add numbers').click();
  await box('Views').fill('12,400');
  await button('Save numbers').click();
  await page.getByRole('button', { name: /12,400 views · Worked$/ }).waitFor();
  const saved = page.getByText('Numbers saved.').locator('..');
  await button('Dismiss', saved).click();
  await fits('results log');
  await shot('results-log');
  await go(/^History/);
  await page.getByRole('button', { name: /^Idea 2\.1/ }).click();
  await page.waitForURL(/\/app\/create$/);
  await cards.first().waitFor();
  assert.equal(server.cuts, 1, 'Opening history costs nothing');

  // Changing the profile changes what Create writes for.
  await visitor.openYou();
  await page.getByRole('link', { name: 'Change' }).click();
  await button('Food and cooking').click();
  await button('Street food').click();
  await button('Hindi').click();
  await button('Save').click();
  await page.waitForURL(/\/app\/you$/);
  await page.getByText('Food and cooking: Street food').waitFor();
  await go('Create');
  await script.fill('A long enough script about one street food stall.');
  await button('Cut 10 hooks').click();
  await page.waitForFunction(
    () => !document.querySelector('[aria-busy="true"]'),
  );
  assert.equal(server.lastCut.language, 'Hindi');
  assert.equal(server.lastCut.creator.profile.niche, 'Street food');

  // Backup, delete everything, then bring it all back.
  await visitor.openYou();
  const backup = await visitor.download(
    () => button('Save a backup').click(),
    'backup.json',
  );
  assert.doesNotMatch(await readFile(backup, 'utf8'), /license/i);
  await button('Delete everything').click();
  await button('Delete everything').click();
  await page
    .getByRole('heading', { name: 'What kind of videos do you make?' })
    .waitFor();
  await eventually(async () =>
    assert.deepEqual(
      await page.evaluate(() =>
        Object.keys(localStorage).filter(
          (key) => key.startsWith('hooklab') && key !== 'hooklab_draft',
        ),
      ),
      [],
    ),
  );
  await visitor.openYou();
  await page.getByLabel('HookLab backup file').setInputFiles({
    name: 'not-a-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"app":"else"}'),
  });
  await page.getByText("That file isn't a HookLab backup").waitFor();
  await page.getByLabel('HookLab backup file').setInputFiles(backup);
  await button('Load it').click();
  await page.getByText('Food and cooking: Street food').waitFor();
  await go('Library');
  await go(/^Results/);
  await page.getByRole('link', { name: 'Videos', exact: true }).click();
  await page.getByRole('button', { name: /12,400 views · Worked$/ }).waitFor();

  assert.deepEqual(server.errors, []);
  await visitor.close();
  return 'setup, ideas, hand-off, running cut, feedback, results, history, profile, backup';
};

/** Chat, then the Pro features before and after a key is added. */
const chatAndPro = async (browser, width) => {
  const visitor = await openVisitor(browser, width);
  const { page, server, button, box, ideas, go, fits, shot } = visitor;

  // A wrong address says so; a niche page leads to its own ideas.
  await page.goto('/for/nothing-here');
  await page.getByRole('heading', { name: "This page isn't here." }).waitFor();
  await fits('missing page');
  await page.goto('/for/food');
  await fits('niche page');
  await shot('niche');
  await go(/^Get ideas for my videos/);

  // It skips the first question.
  await page.waitForURL(/\/app\/setup\?type=food$/);
  await page.getByRole('heading', { name: 'What are they about?' }).waitFor();
  await button('Continue').click();
  await button('Get my first ideas').click();
  await page.waitForURL(/\/app$/);

  // Half-written text survives a hand-off from the chat.
  await go('Create');
  await box('Your script').fill(
    'My own half-written script, not finished yet.',
  );
  await go('Ask');
  const question = box('Your question');
  server.fail.add('ask');
  await question.fill('How do I film alone?');
  await button('Send').click();
  await page.getByText('Something went wrong on our end. Try again.').waitFor();
  server.fail.clear();
  await button('Try again').click();
  await page.getByText('Start with the ticket in your hand.').waitFor();
  assert.deepEqual(server.studio.at(-1).messages, [
    { role: 'user', text: 'How do I film alone?' },
  ]);
  await button('Write that script for me').click();
  await page.getByText('Start with the ticket in your hand.').nth(1).waitFor();
  assert.equal(server.studio.at(-1).messages.length, 3);
  await fits('ask');
  await shot('ask');
  await button('Write hooks for this').last().click();
  await page.waitForURL(/\/app\/create$/);
  await eventually(async () =>
    assert.match(await box('Your script').inputValue(), /night bus to Jaipur/),
  );
  await button('Bring it back').click();
  await eventually(async () =>
    assert.match(await box('Your script').inputValue(), /half-written/),
  );
  await go('Ask');
  await button('New chat').click();
  await page.getByText(/Ask about anything you're stuck on/).waitFor();

  // Free: a week from saved work. Pro: new ideas fill the places left.
  await go('Today');
  await button('Save idea', ideas.nth(1)).click();
  await go('Plan');
  await page.getByRole('heading', { name: 'Plan', exact: true }).waitFor();
  await page.getByText(/HookLab doesn't post for you/).waitFor();
  await fits('plan (empty)');
  await button('Create my week').click();
  const wish = (text) => page.locator('fieldset').filter({ hasText: text });
  await button('5', wish('How many videos')).click();
  await wish('When can you film?').getByRole('button').first().click();
  await button('6 h').click();
  await button('Suggest a week').click();
  await page
    .getByRole('checkbox', { name: 'Idea 1.2: a bus trip on camera' })
    .waitFor();
  await page.getByText('4 places are still free').waitFor();
  assert.ok(
    server.studio.every(({ action }) => action !== 'plan'),
    'A week from own work asks nothing',
  );
  await fits('plan (free)');
  await shot('plan-free');
  await go('Enter it here');
  await page.waitForURL(/\/app\/you#plan$/);
  await shot('you');
  await box('Have a Pro key?').fill('HL1-wrong');
  await button('Activate').click();
  await page.getByText("That key isn't valid.").waitFor();
  await box('Have a Pro key?').fill(validKey);
  await button('Activate').click();
  await page.getByText(/Pro is active on this device/).waitFor();

  await button('Teach it my voice').click();
  const learn = button('Learn my voice');
  await eventually(async () => assert.equal(await learn.isDisabled(), true));
  for (const number of [1, 2, 3]) {
    await box(`Script ${number}`).fill(
      `Seedhi baat, script ${number}: yeh paneer maine khud banaya, bina cream ke.`,
    );
  }
  await learn.click();
  await page.getByText('Do din, ek bag, aur yeh raha bill.').waitFor();

  // The suggestion waited while the key was entered.
  await go('Plan');
  await button('Look at it').click();
  await button('Fill with new ideas').click();
  await button('Add 5 videos to the plan').waitFor();
  const request = server.studio.at(-1);
  assert.equal(request.videos, 4);
  assert.deepEqual(request.planned, ['Idea 1.2: a bus trip on camera']);
  assert.equal(request.creator.voice.phrases[0], 'seedhi baat');
  await fits('plan (Pro)');
  await shot('plan-pro');
  await button('Add 5 videos to the plan').click();
  await page.getByText('5 videos are in your plan.').waitFor();
  await button('List').click();
  // The week shows filming and posting as two rows; the list has one.
  await page.getByRole('heading', { name: 'Coming up' }).waitFor();
  await button(/^Mark filmed: Idea 1\.2/).click();
  await page.getByText('Marked as filmed.').waitFor();
  await button('Download').click();
  const calendar = await readFile(
    await visitor.download(
      () => page.getByRole('menuitem', { name: 'Calendar file' }).click(),
      'week.ics',
    ),
    'utf8',
  );
  const events = (start) =>
    calendar.match(new RegExp(`^SUMMARY:${start}: `, 'gm'))?.length;
  assert.deepEqual([events('Post'), events('Film')], [5, 4]);
  // The filmed one moves to today, and Today says so.
  await button(/^More for Idea 1\.2/).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const details = page.getByRole('dialog', { name: 'Planned video' });
  await button('Today', details).click();
  await button('Save', details).click();
  await details.waitFor({ state: 'hidden' });
  await go('Today');
  const planned = page.getByRole('region', { name: 'In your plan for today' });
  await planned.getByText('Filmed').waitFor();
  await planned.getByText('Idea 1.2: a bus trip on camera').waitFor();

  assert.deepEqual(server.errors, []);
  await visitor.close();
  return 'niche link, chat, retry, unfinished text, Pro key, voice, weekly plan';
};

/** Links from outside, daily limit, and the hook tools. */
const hookTools = async (browser, width) => {
  const visitor = await openVisitor(browser, width);
  const { page, server, button, box, cards, go, fits, shot, clipboard } =
    visitor;

  // Home page: an idea typed in the hero opens the app and runs once.
  await page.goto('/');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await fits('home');
  await shot('home');
  const example = (who) =>
    page.getByText(`Example idea for ${who}`).filter({ visible: true });
  const heroCard = page.locator('figure').first();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await heroCard.scrollIntoViewIfNeeded();
  await example('a travel creator').waitFor();
  const height = (await heroCard.boundingBox()).height;
  await button('Pause the examples').click();
  await button('Play the examples').waitFor();
  await page.getByRole('link', { name: 'Education and exams' }).focus();
  await example('an education creator').waitFor();
  await heroCard.getByText('Pause here. What is your answer?').waitFor();
  assert.equal(
    (await heroCard.boundingBox()).height,
    height,
    'The page does not jump when the example changes',
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('link', { name: 'Gaming' }).focus();
  await example('a gaming creator').waitFor();
  assert.equal(
    await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter(({ animationName }) => animationName?.startsWith('hero'))
          .length,
    ),
    0,
    'Nothing in the hero moves for people who asked for less motion',
  );

  const pricing = page.locator('#pricing');
  await eventually(async () =>
    assert.equal(
      await pricing.evaluate((section) => {
        const edge = section.firstElementChild.getBoundingClientRect().right;
        return [...section.querySelectorAll('*')].every(
          (item) => item.getBoundingClientRect().right <= edge,
        );
      }),
      true,
      'The pricing cards stay inside the page margin',
    ),
  );
  await box('Get an email when Pro opens').fill('creator@example.com');
  await button('Notify me').click();
  await page.getByText(/You're on the list/).waitFor();
  const idea = box('Your video idea or script');
  await idea.fill('Too short');
  await button('Cut 10 hooks').click();
  await page.getByText(/at least 20 characters/).waitFor();
  await idea.fill(
    'I spent a month improving my editing workflow and saved hours.',
  );
  await button('Cut 10 hooks').click();
  await page.waitForURL(/\/app\/create$/);
  await cards.first().waitFor();
  assert.equal(server.cuts, 1, 'The idea from the home page runs once');
  await page.getByText('2 of 3 free cuts left today').waitFor();

  // Daily limit: results stay and the button locks.
  server.limitReached = true;
  await button('Cut 10 hooks').click();
  await page.getByText("That's today's 3 free cuts.").waitFor();
  await eventually(async () =>
    assert.equal(await cards.count(), 10, 'Hitting the limit keeps the hooks'),
  );
  await eventually(async () =>
    assert.equal(await button('Cut 10 hooks').isDisabled(), true),
  );
  await go('See Pro limits');
  await page.waitForURL(/\/app\/you#plan$/);
  server.limitReached = false;
  server.used = {};

  // Shared hooks, on today's link and on the two older ones.
  const shared = '?h=A%20shared%20hook&f=BOLD%20CLAIM&p=TikTok';
  for (const path of ['/app/create', '/app', '/']) {
    await page.goto(`${path}${shared}`);
    await page.waitForURL(/\/app\/create$/);
    await page.getByText('Someone shared a hook with you').waitFor();
  }

  await box('Your script').fill(
    'I spent a month improving my editing workflow and saved hours.',
  );
  await button('Cut 10 hooks').click();
  await cards.first().waitFor();
  const first = cards.first();
  await eventually(async () =>
    assert.equal(
      await first.evaluate((element) => getComputedStyle(element).opacity),
      '1',
      'Cards must be visible with reduced motion',
    ),
  );
  await button('Save hook', first).click();
  await button('Save hook', cards.nth(1)).click();
  await button('Copy', first).click();
  await eventually(async () =>
    assert.match(await clipboard(), /Original hook 1/),
  );
  await button('More actions', first).click();
  const bytes = await readFile(
    await visitor.download(
      () => button('Save as image', first).click(),
      'hook.png',
    ),
  );
  assert.equal(bytes.readUInt32BE(16), 1080);
  assert.ok(bytes.length > 10000, 'Export should contain rendered text');
  await button(/Turn into script outline/, first).click();
  await button('Building outline…', first).waitFor();
  const outlineDialog = page.getByRole('dialog', { name: 'Script outline' });
  await outlineDialog.waitFor();
  await button('Copy Outline', outlineDialog).click();
  await eventually(async () => assert.match(await clipboard(), /1\. SETUP/));
  await shot('outline');
  await page.keyboard.press('Escape');
  server.fail.add('expand');
  await button(/Turn into script outline/, first).click();
  await first.getByText(/at its AI limit right now/).waitFor();
  server.fail.clear();

  // Library: labels, search, export and compare.
  await go('Library');
  const rows = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: 'Roast it' }) });
  const search = page.getByRole('searchbox', { name: 'Search saved hooks' });
  await box(/Labels for Original hook 1/).fill('launch, editing');
  await search.fill('launch');
  await eventually(async () => assert.equal(await rows.count(), 1));
  await page.getByRole('combobox').selectOption('TikTok');
  await page.getByText(/No hooks match/).waitFor();
  await page.getByRole('combobox').selectOption('');
  await page.getByRole('checkbox', { name: /Select all/ }).check();
  const csv = await visitor.download(
    () => button('Export CSV').click(),
    'hooks.csv',
  );
  assert.match(await readFile(csv, 'utf8'), /launch, editing/);
  await search.fill('');
  await page.getByRole('checkbox', { name: 'Select Original hook 2' }).check();
  await fits('library');
  await shot('library');
  await button('Compare 2').click();
  await button('Compare hooks').click();
  await page.getByText('Winner: Hook A', { exact: true }).waitFor();
  await box('Hook A').fill(
    'This is an edited draft unrelated to the completed result.',
  );
  const winner = page.getByRole('article', { name: /^Hook A/ });
  await button('Quick outline', winner).click();
  await outlineDialog.waitFor();
  assert.match(server.lastExpansion.hook, /Original hook/);
  assert.equal(server.lastExpansion.platform, 'YouTube Shorts');
  await page.keyboard.press('Escape');
  await button(
    'Save hook',
    page.getByRole('article', { name: /best of both/ }),
  ).click();
  await shot('compare');

  await page.goto('/app/library');
  await rows.first().waitFor();
  await eventually(async () =>
    assert.equal(await rows.count(), 3, 'Saved hooks survive a reload'),
  );
  await search.fill('launch');
  await button('Roast it').click();
  await button('Roast my hook').click();
  await button('Save hook', cards.first()).click();
  await go('Library');
  await search.fill('Rewritten');
  await button('Remove from saved hooks').click();
  await page.getByText(/No hooks match/).waitFor();

  await page.goto('/app/nothing-here');
  await page.waitForURL(/\/app$/);

  assert.deepEqual(server.errors, []);
  await visitor.close();
  return 'home page, daily limit, shared links, copy, PNG, CSV, outline, library, compare, roast';
};

const journeys = { newCreator, chatAndPro, hookTools };
const asked = process.argv.slice(2);
const runs = [375, 1440].flatMap((width) =>
  Object.entries(journeys)
    .filter(([name]) => asked.length === 0 || asked.includes(name))
    .map(async ([name, journey]) => {
      // A browser each: the clipboard is shared inside one browser.
      const browser = await chromium.launch({
        ...(process.env.PLAYWRIGHT_CHANNEL
          ? { channel: process.env.PLAYWRIGHT_CHANNEL }
          : {}),
      });
      try {
        console.log(`Passed at ${width}px: ${await journey(browser, width)}.`);
      } catch (error) {
        const page = browser.contexts()[0]?.pages()[0];
        const path = join(output, `failed-${name}-${width}.png`);
        await page?.screenshot({ path }).catch(() => undefined);
        console.error(`FAILED ${name} at ${width}px (${path})\n`, error);
        process.exitCode = 1;
      } finally {
        await browser.close();
      }
    }),
);
runs.push(
  (async () => {
    const response = await fetch(`${baseURL}/api/expand-hook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (response.status !== 400) {
      console.error('The local expansion route must validate its input.');
      process.exitCode = 1;
    }
  })(),
);
await Promise.all(runs);
await ownSite?.close();
console.log(`Screenshots and exports: ${output}`);
