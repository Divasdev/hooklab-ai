/** What the browser suites share. */
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);

/** The page updates a moment after a click, so a check gets a few tries. */
export const eventually = async (check, time = 4000) => {
  const deadline = Date.now() + time;
  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
};

export const makeOutput = (name) => mkdtemp(join(tmpdir(), `hooklab-${name}-`));

export const launchBrowser = () => {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  return chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
};

const barriers = [];
/**
 * Accessibility problems on the page as it is now, when AXE_PATH points at
 * axe-core's axe.min.js. It isn't a dependency, so without it nothing is checked.
 */
const findBarriers = async (page) => {
  if (!process.env.AXE_PATH) return [];
  await page.addScriptTag({ path: process.env.AXE_PATH });
  // Half under the bar at the top, a button would count as too small.
  await page.evaluate(() => window.scrollTo(0, 0));
  const { violations } = await page.evaluate(() =>
    window.axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
    }),
  );
  return violations.flatMap(({ id, nodes }) =>
    nodes.map(
      ({ target, any, all }) =>
        `${id} | ${target.join(' ')} | ${(any[0] ?? all[0])?.message ?? ''}`,
    ),
  );
};

/** One person's browser window, with the shortcuts the journeys use. */
export const openWindow = async (browser, { baseURL, width, output }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width, height: width < 768 ? 800 : 900 },
    reducedMotion: 'reduce',
  });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const button = (name, scope = page) =>
    scope.getByRole('button', { name, exact: typeof name === 'string' });
  const box = (name, scope = page) =>
    scope.getByRole('textbox', { name, exact: typeof name === 'string' });
  const isPhone = width < 768;
  const menu = async () => {
    if (isPhone) await button('Open menu').click();
  };
  return {
    ...{ context, page, errors, button, box, isPhone, width },
    heading: (name) => page.getByRole('heading', { name }).first(),
    /** Follows a link of the workspace menu. */
    go: async (name) => {
      await menu();
      await page
        .getByRole('navigation', { name: 'Workspace' })
        .getByRole('link', { name, exact: true })
        .filter({ visible: true })
        .click();
    },
    signIn: async (email, password = 'password123') => {
      await page.goto('/login');
      await box('Email').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await button('Sign in').click();
      // A new account is sent on to the questions; this one skips them.
      const home = page.getByRole('heading', { name: /^Good / });
      const skip = button('Skip for now');
      await home.or(skip).first().waitFor();
      if (await skip.isVisible()) await skip.click();
      await home.waitFor();
    },
    signOut: async () => {
      await menu();
      await button(/account menu$/)
        .filter({ visible: true })
        .click();
      await page.getByRole('menuitem', { name: 'Sign out' }).click();
      // Pages under /app are for guests too, so those stay open.
      await page.waitForURL(/\/app(\/|$)/);
      await eventually(async () =>
        assert.equal(
          await page.evaluate(() => localStorage.getItem('hooklab-session')),
          null,
        ),
      );
    },
    menuItem: (name) => page.getByRole('menuitem', { name }),
    toast: (text) =>
      page.getByRole('status').filter({ hasText: text }).first().waitFor(),
    download: async (action, name) => {
      const waiting = page.waitForEvent('download');
      await action();
      const path = join(output, `${width}-${name}`);
      await (await waiting).saveAs(path);
      return path;
    },
    /** Nothing sticks out sideways; also keeps a picture. */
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
      const problems = await findBarriers(page);
      if (problems.length > 0) {
        barriers.push(`${label} at ${width}: ${problems.join('\n    ')}`);
      }
    },
  };
};

/** Runs them side by side and reports each. Returns whether all passed. */
export const runJourneys = async (journeys, { browser, output, only }) => {
  const started = Date.now();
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
          const pages = browser.contexts().flatMap((item) => item.pages());
          for (const [index, page] of pages.entries()) {
            await page
              .screenshot({ path: join(output, `failed-${index}.png`) })
              .catch(() => {});
          }
          return false;
        }
      }),
  );
  console.log(
    `${((Date.now() - started) / 1000).toFixed(0)} s. Screenshots: ${output}`,
  );
  for (const barrier of barriers) console.error(`BARRIER ${barrier}`);
  return results.length > 0 && results.every(Boolean) && barriers.length === 0;
};
