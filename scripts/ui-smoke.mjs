import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHANNEL
    ? { channel: process.env.PLAYWRIGHT_CHANNEL }
    : {}),
});
const output = await mkdtemp(join(tmpdir(), 'hooklab-ui-'));
const baseURL = process.env.TEST_BASE_URL || 'http://127.0.0.1:5174';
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

try {
  for (const width of [375, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: 'reduce',
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let expansionBody;
    let failExpansion = false;
    let generateCalls = 0;
    let limitReached = false;
    const validKey = 'HL1-creator01-20991231-0123456789abcdef01234567';
    const resetAt = Date.now() + 5 * 60 * 60 * 1000;
    const accountStatus = (pro) => ({
      plan: pro ? 'pro' : 'free',
      usage: {
        generate: { used: pro ? 0 : generateCalls, limit: pro ? 100 : 3 },
        rewrite: { used: 0, limit: pro ? 200 : 5 },
        expand: { used: 0, limit: pro ? 100 : 2 },
      },
      resetAt,
      waitlistOpen: true,
      ...(pro ? { licenseExpiresAt: resetAt + 30 * 86_400_000 } : {}),
    });
    // The account route never reaches the AI model; it is mocked so the test
    // does not depend on what the local server has counted.
    await page.route('**/api/account', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ json: { ok: true } });
        return;
      }
      const key = route.request().headers()['x-hooklab-license'];
      await route.fulfill({
        json:
          key && key !== validKey
            ? { ...accountStatus(false), licenseError: "That key isn't valid." }
            : accountStatus(Boolean(key)),
      });
    });
    await page.route('**/api/generate-hooks', async (route) => {
      const request = route.request().postDataJSON();
      const pro = route.request().headers()['x-hooklab-license'] === validKey;
      if (limitReached && !pro) {
        await route.fulfill({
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
        return;
      }
      generateCalls += 1;
      const payload =
        request.mode === 'compare'
          ? {
              mode: 'compare',
              compare: {
                winner: 'A',
                confidence: 82,
                summary: 'A makes the editing problem more specific.',
                analysis: Object.fromEntries(
                  ['clarity', 'curiosity', 'emotion', 'retention'].map(
                    (key) => [
                      key,
                      {
                        winner: 'A',
                        reason: 'The opening has a more concrete promise.',
                      },
                    ],
                  ),
                ),
                improvedHook:
                  'This tiny editing change saved me an entire afternoon.',
              },
            }
          : {
              mode: request.mode,
              hooks: makeHooks(request.mode),
              ...(request.mode === 'roast'
                ? {
                    roast: {
                      grade: 'B',
                      bullets: [
                        'Be specific.',
                        'Show the stakes.',
                        'Tighten the wording.',
                        'Make the payoff clear.',
                      ],
                      biggest_fix: 'Name the editing mistake.',
                    },
                  }
                : {}),
            };
      await route.fulfill({
        json: payload,
        headers: {
          'X-HookLab-Usage': JSON.stringify({
            action: 'generate',
            plan: pro ? 'pro' : 'free',
            used: generateCalls,
            limit: pro ? 100 : 3,
            resetAt,
          }),
        },
      });
    });
    await page.route('**/api/expand-hook', async (route) => {
      expansionBody = route.request().postDataJSON();
      await new Promise((resolve) => setTimeout(resolve, 250));
      await route.fulfill(
        failExpansion
          ? { status: 429, json: { error: 'Busy', code: 'busy' } }
          : { json: outline(expansionBody.hook) },
      );
    });
    const cards = page.locator('article').filter({
      has: page.getByRole('button', { name: 'More actions' }),
    });
    const noOverflow = async (label) =>
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        `No horizontal overflow on ${label} at ${width}`,
      );

    // Home page: an idea typed in the hero opens the app and runs once.
    await page.goto(baseURL);
    await page
      .getByRole('heading', { level: 1, name: /lose them at/ })
      .waitFor();
    await noOverflow('home');
    await page.screenshot({ path: join(output, `home-${width}.png`) });
    await page
      .getByRole('textbox', { name: 'Get an email when Pro opens' })
      .fill('creator@example.com');
    await page.getByRole('button', { name: 'Notify me' }).click();
    await page.getByText(/You're on the list/).waitFor();
    const idea = page.getByRole('textbox', {
      name: 'Your video idea or script',
    });
    await idea.fill('Too short');
    await page
      .getByRole('button', { name: 'Cut 10 hooks', exact: true })
      .click();
    await page.getByText(/at least 20 characters/).waitFor();
    await idea.fill(
      'I spent a month improving my editing workflow and saved hours.',
    );
    await page
      .getByRole('button', { name: 'Cut 10 hooks', exact: true })
      .click();
    await page.waitForURL(/\/app$/);
    await cards.first().waitFor();
    assert.equal(generateCalls, 1, 'The idea from the home page runs once');
    await page.getByText('2 of 3 free cuts left today').waitFor();

    // Daily limit: results stay, the button locks, and a Pro key unlocks it.
    limitReached = true;
    await page
      .getByRole('button', { name: 'Cut 10 Hooks', exact: true })
      .click();
    await page.getByText("That's today's 3 free cuts.").waitFor();
    assert.equal(await cards.count(), 10, 'Hitting the limit keeps the hooks');
    assert.equal(
      await page
        .getByRole('button', { name: 'Cut 10 Hooks', exact: true })
        .isDisabled(),
      true,
    );
    await page.getByRole('button', { name: 'See Pro limits' }).click();
    const plan = page.getByRole('dialog', { name: 'Your plan' });
    await plan.waitFor();
    await page.screenshot({ path: join(output, `plan-${width}.png`) });
    await plan
      .getByRole('textbox', { name: 'Have a Pro key?' })
      .fill('HL1-wrong');
    await plan.getByRole('button', { name: 'Activate' }).click();
    await plan.getByText("That key isn't valid.").waitFor();
    await plan.getByRole('textbox', { name: 'Have a Pro key?' }).fill(validKey);
    await plan.getByRole('button', { name: 'Activate' }).click();
    await page.getByRole('dialog', { name: 'HookLab Pro' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByText('100 of 100 Pro cuts left today').waitFor();
    await page.evaluate(() => localStorage.removeItem('hooklab_license_key'));
    limitReached = false;
    generateCalls = 0;

    // A shared hook that still points at the old address opens in the app.
    await page.goto(`${baseURL}/?h=A%20shared%20hook&f=BOLD%20CLAIM&p=TikTok`);
    await page.waitForURL(/\/app$/);
    await page.getByText('Someone shared a hook with you').waitFor();

    await page.goto(`${baseURL}/app`);
    await page
      .getByRole('textbox', { name: 'Your script' })
      .fill('I spent a month improving my editing workflow and saved hours.');
    await page
      .getByRole('button', { name: 'Cut 10 Hooks', exact: true })
      .click();
    await cards.first().waitFor();
    await noOverflow('app');
    const first = cards.first();
    assert.equal(
      await first.evaluate((element) => getComputedStyle(element).opacity),
      '1',
      'Cards must be visible with reduced motion',
    );
    await first.getByRole('button', { name: 'Save hook', exact: true }).click();
    await cards
      .nth(1)
      .getByRole('button', { name: 'Save hook', exact: true })
      .click();
    await first.getByRole('button', { name: /^Copy( hook)?$/ }).click();
    assert.match(
      await page.evaluate(() => navigator.clipboard.readText()),
      /Original hook 1/,
    );
    const pngDownload = page.waitForEvent('download');
    await first.getByRole('button', { name: 'More actions' }).click();
    await first.getByRole('button', { name: 'Save as image' }).click();
    const png = await pngDownload;
    const pngPath = join(output, `hook-${width}.png`);
    await png.saveAs(pngPath);
    const bytes = await readFile(pngPath);
    assert.equal(bytes.readUInt32BE(16), 1080);
    assert.ok(bytes.length > 10000, 'Export should contain rendered text');
    await first
      .getByRole('button', { name: /Turn into script outline/ })
      .click();
    await first.getByRole('button', { name: 'Building outline…' }).waitFor();
    const outlineDialog = page.getByRole('dialog', { name: 'Script outline' });
    await outlineDialog.waitFor();
    await outlineDialog.getByRole('button', { name: 'Copy Outline' }).click();
    assert.match(
      await page.evaluate(() => navigator.clipboard.readText()),
      /1\. SETUP/,
    );
    await page.screenshot({ path: join(output, `outline-${width}.png`) });
    await page.keyboard.press('Escape');
    failExpansion = true;
    await first
      .getByRole('button', { name: /Turn into script outline/ })
      .click();
    await first.getByText(/at its AI limit right now/).waitFor();
    failExpansion = false;
    await page.getByRole('button', { name: /Open saved hooks/ }).click();
    const library = page.getByRole('dialog', { name: /Saved Hooks/ });
    await library.waitFor();
    await library
      .getByRole('textbox', { name: /Labels for Original hook 1/ })
      .fill('launch, editing');
    await library.getByRole('searchbox').fill('launch');
    assert.equal(await library.locator('article').count(), 1);
    await library.getByRole('combobox').selectOption('TikTok');
    await library.getByText('No hooks match these filters.').waitFor();
    await library.getByRole('combobox').selectOption('');
    await library.getByRole('checkbox', { name: /Select visible/ }).check();
    const csvDownload = page.waitForEvent('download');
    await library.getByRole('button', { name: 'Export CSV' }).click();
    const csv = await csvDownload;
    const csvPath = join(output, `hooks-${width}.csv`);
    await csv.saveAs(csvPath);
    assert.match(await readFile(csvPath, 'utf8'), /launch, editing/);
    await library.getByRole('searchbox').fill('');
    await library.getByRole('checkbox', { name: /Select visible/ }).check();
    await page.screenshot({ path: join(output, `library-${width}.png`) });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    assert.equal(overflow, false, `No horizontal overflow at ${width}`);
    await library.getByRole('button', { name: 'Compare 2' }).click();
    await page.locator('button[type="submit"]').click();
    await page.getByText('Winner: Hook A', { exact: true }).waitFor();
    await page
      .getByRole('textbox', { name: 'Hook A', exact: true })
      .fill('This is an edited draft unrelated to the completed result.');
    await page.getByRole('button', { name: /Expand into outline/ }).click();
    await outlineDialog.waitFor();
    assert.match(expansionBody.hook, /Original hook/);
    assert.equal(expansionBody.platform, 'YouTube Shorts');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Save hook', exact: true }).click();
    await page.screenshot({ path: join(output, `compare-${width}.png`) });
    await page.reload();
    await page.getByRole('button', { name: /Open saved hooks \(3\)/ }).click();
    assert.equal(await library.locator('article').count(), 3);
    await library.getByRole('searchbox').fill('launch');
    await library.getByRole('button', { name: 'Roast this hook' }).click();
    await page.locator('button[type="submit"]').click();
    await cards
      .first()
      .getByRole('button', { name: 'Save hook', exact: true })
      .click();
    await page.getByRole('button', { name: /Open saved hooks \(4\)/ }).click();
    await library.getByRole('searchbox').fill('Rewritten');
    await library
      .getByRole('button', { name: 'Remove from saved hooks' })
      .click();
    await library.getByText('No hooks match these filters.').waitFor();
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      `Passed home page, daily limit, Pro key, shared link, saved hooks, copy, PNG, CSV, filters, compare, roast, outline and persistence at ${width}px.`,
    );
  }
  const context = await browser.newContext();
  const response = await context.request.post(`${baseURL}/api/expand-hook`, {
    data: {},
  });
  assert.equal(
    response.status(),
    400,
    'Local expansion route must exist and validate input',
  );
  await context.close();
  console.log(`Screenshots and exports: ${output}`);
} finally {
  await browser.close();
}
