/**
 * The plan and "Create my week", in a real browser on a computer and a phone at
 * the same time: npm run test:ui:plan
 *
 * The site answers its own requests with its real code; only the AI and the
 * database are stand-ins on this computer. No real project or quota is touched.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Everyone in here lives in India, wherever this runs. The browser follows.
process.env.TZ = 'Asia/Kolkata';

const { startSite } = await import('./site-with-accounts.mjs');
const { eventually, launchBrowser, makeOutput, openWindow, runJourneys } =
  await import('./ui-tools.mjs');

const output = await makeOutput('plan');
const site = await startSite({ sampleAi: true });
const { supabase, ai } = site;
const browser = await launchBrowser();
const open = async (width) => {
  const visitor = await openWindow(browser, {
    baseURL: site.url,
    width,
    output,
  });
  // How planned videos are written; without this, a lost connection is slow.
  return { ...visitor, plan: onPlan(visitor) };
};

// --- Days: next week, so today's weekday doesn't matter ---------------------------

const dayMs = 86_400_000;
const atNoon = new Date();
atNoon.setHours(12, 0, 0, 0);
const dayAfter = (count) => {
  const date = new Date(atNoon.getTime() + count * dayMs);
  const two = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};
const toMonday = 7 - ((atNoon.getDay() + 6) % 7);
/** Monday to Sunday of next week, and the Monday after. */
const next = Array.from({ length: 8 }, (_, index) =>
  dayAfter(toMonday + index),
);
/** "Tue, 29 Dec" */
const say = (day) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
const planOf = (day, more = '') => `/app/plan?day=${day}${more}`;

// --- Shortcuts --------------------------------------------------------------------

const stored = async (email) =>
  (
    await supabase.db.query(
      `select e.*, e.post_day::text as day, e.film_day::text as film,
         left(e.post_time::text, 5) as time
       from public.calendar_entries e join auth.users u on u.id = e.user_id
       where u.email = $1 order by e.created_at, e.title`,
      [email],
    )
  ).rows;
const storedAs = async (email, title) =>
  (await stored(email)).find((row) => row.title === title);

const onPlan = ({ page, button, box }) => {
  const dialog = page.getByRole('dialog');
  return {
    dialog,
    /** Everything on one day of the week or month on screen. */
    on: (day) =>
      page
        .getByLabel(new RegExp(`^${say(day)}(, today)?$`))
        .filter({ visible: true }),
    field: (name, scope = dialog) => scope.getByLabel(name, { exact: true }),
    add: async (day, title, more = async () => {}) => {
      await button(`Add a video on ${say(day)}`).click();
      await box('Video', dialog).fill(title);
      await more();
      await button('Add to the plan', dialog).click();
      await dialog.waitFor({ state: 'hidden' });
    },
    /** The video the keyboard is on, and whether the focus is lost. */
    focused: () =>
      page.evaluate(() => ({
        entry: document.activeElement
          ?.closest('[data-entry]')
          ?.textContent?.trim(),
        isLost: document.activeElement === document.body,
      })),
    /** Requests that change the calendar never arrive, or their answers don't. */
    cut: (after = false) =>
      page.route('**/rest/v1/calendar_entries*', async (route) => {
        if (route.request().method() === 'GET') return route.continue();
        if (after) await route.fetch();
        return route.abort();
      }),
    mend: () => page.unroute('**/rest/v1/calendar_entries*'),
    wishFor: async (videos, day) => {
      const question = (text) =>
        page.locator('fieldset').filter({ hasText: text });
      const weekday = new Date(`${day}T12:00:00`).toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
      });
      await button(String(videos), question('How many videos')).click();
      await button(weekday, question('When can you film?')).click();
    },
  };
};

const newcomer = async (visitor, email, name = 'Asha') => {
  const id = await supabase.addUser(email, 'password123', name);
  await visitor.signIn(email);
  return id;
};
const addProject = async (userId, title, status = 'in_progress') =>
  (
    await supabase.db.query(
      `insert into public.projects (user_id, title, status, platform)
       values ($1, $2, $3, 'Instagram Reels') returning id`,
      [userId, title, status],
    )
  ).rows[0].id;

// --- Journeys ---------------------------------------------------------------------

/** Add, move, undo, month, filter, files, another time zone, delete. */
const useThePlan = async (width) => {
  const visitor = await open(width);
  const { page, button, box, fits, menuItem, toast, isPhone, plan } = visitor;
  const { dialog, on, field, focused } = plan;
  const email = `asha-${width}@example.com`;
  const id = await newcomer(visitor, email);
  await addProject(id, 'Kasol on a budget');
  await visitor.go('Plan');
  await visitor.heading('Plan').waitFor();
  await fits('empty');

  // A video needs a name; the field to fill in gets the keyboard.
  await page.goto(planOf(next[0]));
  await button(`Add a video on ${say(next[1])}`).click();
  await field('Time (optional)').fill('18:30');
  await button('Add to the plan', dialog).click();
  await dialog
    .getByRole('alert')
    .getByText(/Give the video a name/)
    .waitFor();
  await eventually(async () =>
    assert.ok(
      await box('Video', dialog).evaluate((e) => e === document.activeElement),
    ),
  );
  await box('Video', dialog).fill('Night bus');
  await field('Film it on (optional)').fill(next[0]);
  await field('Minutes (optional)').fill('45');
  await button('Project, goal and notes', dialog).click();
  await field('Project').selectOption({ label: 'Kasol on a budget' });
  await box(/^Notes/, dialog).fill('Bring the ticket, it is =1+1 in a sheet');
  await fits('dialog');
  await button('Add to the plan', dialog).click();
  await on(next[1]).getByText('Night bus').waitFor();
  await on(next[0]).getByText('Night bus').waitFor();
  await eventually(async () => {
    const row = await storedAs(email, 'Night bus');
    assert.deepEqual(
      [row.day, row.time, row.film, row.film_minutes],
      [next[1], '18:30', next[0], 45],
    );
    assert.match(row.time_zone, /^Asia\/(Kolkata|Calcutta)$/);
  });
  const longTitle =
    'कसोल में एक रात का असली खर्च, पूरा हिसाब और हर चीज़ की कीमत';
  await plan.add(next[2], longTitle);
  await on(next[2]).getByText(longTitle).waitFor();
  // A day that isn't on screen: it says where the video went.
  await button('Add a video').click();
  await box('Video', dialog).fill('Next month');
  await field('Goes online on').fill(dayAfter(toMonday + 30));
  await button('Add to the plan', dialog).click();
  await toast(`Planned for ${say(dayAfter(toMonday + 30))}.`);
  await fits('week');

  // To another day with only the keyboard, and the keyboard goes along.
  if (isPhone) {
    await button('More for Night bus', on(next[1])).focus();
    await page.keyboard.press('Enter');
    await menuItem('A day later').waitFor();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
  } else {
    await on(next[1])
      .getByText('Night bus')
      .focus()
      .catch(() => {});
    await on(next[1])
      .getByRole('button', { name: /Night bus/ })
      .press('Enter');
    await field('Goes online on').fill(next[2]);
    await page.keyboard.press('Enter');
  }
  await toast(`Moved to ${say(next[2])}.`);
  await on(next[2]).getByText('Night bus').waitFor();
  await eventually(async () => {
    const { entry, isLost } = await focused();
    assert.equal(isLost, false, 'The keyboard is not back at the start');
    assert.match(entry ?? '', /Night bus/);
  });
  const moved = await storedAs(email, 'Night bus');
  assert.deepEqual([moved.day, moved.time], [next[2], '18:30'], 'Same hour');
  await button('Undo').last().click();
  await on(next[1]).getByText('Night bus').waitFor();

  // With a mouse: the day it is posted and the day it is filmed, each alone.
  if (!isPhone) {
    const chip = (day) => on(day).getByRole('button', { name: /Night bus/ });
    await chip(next[1]).dragTo(on(next[4]));
    await toast(`Moved to ${say(next[4])}.`);
    await chip(next[0]).dragTo(on(next[3]));
    await toast(`Filming moved to ${say(next[3])}.`);
    await eventually(async () => {
      const row = await storedAs(email, 'Night bus');
      assert.deepEqual(
        [row.day, row.time, row.film],
        [next[4], '18:30', next[3]],
      );
    });
    await chip(next[4]).dragTo(on(next[1]));
    await chip(next[3]).dragTo(on(next[0]));
    await on(next[0]).getByText('Night bus').waitFor();
    await eventually(async () => {
      const row = await storedAs(email, 'Night bus');
      assert.deepEqual([row.day, row.film], [next[1], next[0]]);
    });
  } else {
    // The menu of the last row opens where there is room for it.
    const last = button(/^More for /).last();
    await last.scrollIntoViewIfNeeded();
    await last.click();
    const list = await page.getByRole('menu').boundingBox();
    assert.ok(list.x >= 0 && list.x + list.width <= width, 'Not cut off');
    assert.ok(list.y >= 0 && list.y + list.height <= 800, 'All on screen');
    await page.keyboard.press('Escape');
  }

  // "Back" closes the details, and a link opens them again.
  await on(next[1])
    .getByRole('button', { name: /Night bus/ })
    .first()
    .click();
  await dialog.waitFor();
  const link = page.url();
  await page.goBack();
  await dialog.waitFor({ state: 'hidden' });
  await on(next[1]).getByText('Night bus').waitFor();
  await page.goto(link);
  await dialog.waitFor();
  assert.equal(await box('Video', dialog).inputValue(), 'Night bus');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });

  // The month: the same videos, and a day to look into.
  await button('Month').click();
  await page.getByRole('table').waitFor();
  await page
    .getByRole('button', { name: new RegExp(`^${say(next[1])}[:,]`) })
    .click();
  await on(next[1]).getByText('Night bus').waitFor();
  await fits('month');
  await button('List').click();
  await page.getByRole('region', { name: 'Coming up' }).waitFor();
  await fits('list');

  // Only the ones that are out, then only one project.
  await button('Mark filmed: Night bus').click();
  await toast('Marked as filmed.');
  await button('Mark the project too').waitFor();
  await button('Filter').click();
  await page.getByLabel('Status', { exact: true }).selectOption('filmed');
  await page.getByText(longTitle).waitFor({ state: 'hidden' });
  await page.getByRole('main').getByText('Night bus').first().waitFor();
  await button('Show all').click();
  await page.getByLabel('Project', { exact: true }).selectOption({ index: 1 });
  await page.getByText(longTitle).waitFor({ state: 'hidden' });
  await fits('filter');
  await button('Show all').click();
  await page.getByRole('main').getByText(longTitle).waitFor();

  // Both files say what the calendar says.
  await button('Filter').click();
  await page.goto(planOf(next[0]));
  await on(next[1]).getByText('Night bus').waitFor();
  const readFileOf = async (kind, name) => {
    await button('Download').click();
    return readFile(
      await visitor.download(() => menuItem(kind).click(), name),
      'utf8',
    );
  };
  const ics = (await readFileOf('Calendar file', 'plan.ics')).replace(
    /\r\n /g,
    '',
  );
  assert.match(
    ics,
    new RegExp(`DTSTART:${next[1].replace(/-/g, '')}T130000Z\r\nDURATION`),
    'Half past six in India',
  );
  assert.match(ics, /SUMMARY:Post: Night bus/);
  assert.ok(ics.includes(`DTSTART;VALUE=DATE:${next[2].replace(/-/g, '')}`));
  assert.doesNotMatch(ics, /Next month/, 'Only the week on screen');
  assert.doesNotMatch(ics, /Film: Night bus/, 'It is filmed');
  const rowOf = (text, title) =>
    text.split('\n').find((line) => line.includes(`"${title}"`));
  const csv = await readFileOf('Spreadsheet', 'plan.csv');
  assert.match(
    rowOf(csv, 'Night bus'),
    new RegExp(`^"${next[1]}","18:30","Asia/(Kolkata|Calcutta)","Filmed"`),
  );
  assert.match(rowOf(csv, 'Night bus'), /"Kasol on a budget"/);

  // Seen from New Zealand it is the next morning. Nothing stored changes.
  await button(/^Times in Kolkata/).click();
  await dialog.waitFor();
  await fits('zone');
  await dialog.getByRole('combobox').selectOption('Pacific/Auckland');
  await button('Use this time zone', dialog).click();
  await on(next[2]).getByText('Night bus').waitFor();
  assert.equal(await on(next[1]).getByText('Night bus').count(), 0);
  await on(next[2]).getByText(longTitle).waitFor();
  await button(/^Times in Auckland, this device is in Kolkata/).waitFor();
  const abroad = rowOf(await readFileOf('Spreadsheet', 'nz.csv'), 'Night bus');
  assert.match(
    abroad,
    new RegExp(`^"${next[2]}","0[12]:[03]0","Pacific/Auckland"`),
  );
  const same = await storedAs(email, 'Night bus');
  assert.deepEqual([same.day, same.time], [next[1], '18:30']);
  await page.reload();
  await on(next[2]).getByText('Night bus').waitFor();

  // Deleted, back again, deleted. The way back ends with this account.
  const remove = async () => {
    await on(next[2])
      .getByRole('button', { name: /Night bus/ })
      .first()
      .click();
    await button('Delete', dialog).click();
    await toast('"Night bus" was removed.');
    await on(next[2]).getByText('Night bus').waitFor({ state: 'hidden' });
  };
  await remove();
  await button('Undo').last().click();
  await on(next[2]).getByText('Night bus').waitFor();
  await remove();
  await eventually(async () =>
    assert.equal(await storedAs(email, 'Night bus'), undefined),
  );

  const other = `ravi-${width}@example.com`;
  if (isPhone) {
    // Messages lie over the bottom of the menu, where signing out is.
    for (const shown of await button('Dismiss').all()) await shown.click();
  }
  await visitor.signOut();
  if (!isPhone) {
    // A message can outlive the account; its button must not reach the next.
    await button('Undo').last().click();
    await page.waitForTimeout(300);
    assert.doesNotMatch(
      await page.evaluate(() => localStorage.getItem('hooklab_calendar') ?? ''),
      /Night bus/,
    );
  }
  await newcomer(visitor, other, 'Ravi');
  await visitor.go('Plan');
  await button(`Add a video on ${say(dayAfter(0))}`).waitFor();
  await page.goto(link);
  await page.getByText(/isn't in your plan any more/).waitFor();
  assert.equal(await page.getByText(longTitle).count(), 0);
  assert.deepEqual(await stored(other), [], 'Nothing came along');
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** A script, a project and an idea become a week; a broken-off save is finished. */
const createMyWeek = async (width) => {
  const visitor = await open(width);
  const { page, button, fits, toast, isPhone, plan } = visitor;
  const email = `week-${width}@example.com`;
  const id = await supabase.addUser(email, 'password123', 'Asha');
  await addProject(id, 'Three hostels in one night', 'recorded');
  await addProject(id, 'Old trip', 'published');
  await supabase.db.query(
    `insert into public.scripts (user_id, title, platform, language, status, scenes)
     values ($1, 'The cheapest bus', 'Instagram Reels', 'English', 'approved', '[]')`,
    [id],
  );
  await supabase.db.query(
    `insert into public.saved_ideas (user_id, client_id, title, effort)
     values ($1, 'one-bag', 'Packing one bag', 'quick')`,
    [id],
  );
  await visitor.signIn(email);
  await visitor.go('Plan');
  await button('Create my week').click();
  await visitor.heading('Create my week').waitFor();
  await page.getByLabel('The week from').fill(next[0]);
  await button('Suggest a week').click();
  await page.getByText('Pick at least one day you can film.').waitFor();
  await fits('wishes');
  await plan.wishFor(5, next[1]);
  await button('Suggest a week').click();

  // Own work first; what is out already isn't planned again.
  const suggested = page.getByRole('region', { name: 'Suggested videos' });
  const video = (title) =>
    suggested.getByRole('listitem').filter({ hasText: title });
  await video('Three hostels in one night')
    .getByText('already filmed')
    .waitFor();
  await video('The cheapest bus').waitFor();
  await video('Packing one bag').waitFor();
  assert.equal(await suggested.getByRole('listitem').count(), 3);
  await page.getByText('2 places are still free').waitFor();
  await page.getByText('None of this is in your calendar yet.').waitFor();
  assert.equal(await page.evaluate(() => scrollY), 0, 'It starts at the top');
  await fits('preview');

  // One is left out, one gets another day, and both survive a reload.
  await video('Packing one bag').getByRole('checkbox').uncheck();
  await video('The cheapest bus').getByLabel('Goes online').fill(next[6]);
  await page.reload();
  await button('Add 2 videos to the plan').waitFor();
  assert.deepEqual(await stored(email), [], 'Nothing is saved by looking');

  // The phone never reaches the account; the computer never hears back.
  await plan.cut(!isPhone);
  await button('Add 2 videos to the plan').click();
  if (isPhone) {
    await page.getByText(/Nothing is added twice/).waitFor();
    await fits('broken-off');
    await plan.mend();
    await page.reload();
    await page.getByText(/^Adding this week was interrupted/).waitFor();
    await button('Add 2 videos to the plan').click();
    await toast('2 videos are in your plan.');
  } else {
    await page.getByText('Everything you picked is in your plan.').waitFor();
    await plan.mend();
    await button('Show my plan').click();
  }
  await plan.on(next[6]).getByText('The cheapest bus').waitFor();
  const titles = async () => (await stored(email)).map(({ title }) => title);
  assert.deepEqual((await titles()).sort(), [
    'The cheapest bus',
    'Three hostels in one night',
  ]);
  const bus = await storedAs(email, 'The cheapest bus');
  assert.deepEqual([bus.day, bus.film], [next[6], next[1]]);
  assert.ok(bus.script_id, 'It knows its script');

  // Once more for the same week: only what was left out is suggested.
  await button('Create my week').click();
  await page.getByText('2 are planned that week already.').waitFor();
  await page.getByLabel('The week from').fill(next[0]);
  await button('5').click();
  await button('Suggest a week').click();
  await video('Packing one bag').waitFor();
  assert.equal(await suggested.getByRole('listitem').count(), 1);
  await button('Add 1 video to the plan').click();
  await toast('1 video is in your plan.');
  assert.equal((await stored(email)).length, 3);
  const bag = await storedAs(email, 'Packing one bag');
  assert.equal(bag.idea.title, 'Packing one bag');

  // Asked for less than there is: it says so, with a way on.
  await button('Create my week').click();
  await button('2').click();
  await button('Suggest a week').click();
  await page
    .getByText(/You asked for 2 videos and that week already has 3/)
    .waitFor();
  await fits('full-week');
  await page
    .getByRole('main')
    .getByRole('button', { name: 'Plan', exact: true })
    .click();
  await visitor.heading('Plan').waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** With Pro, new ideas fill the places that are left. */
const fillWithIdeas = async () => {
  const visitor = await open(1024);
  const { page, button, fits, toast, plan } = visitor;
  const email = 'pro@example.com';
  const id = await supabase.addUser(email, 'password123', 'Asha');
  await supabase.db.query(
    `update public.creator_profiles set creator_type = 'travel',
       niche = 'budget trips', preferred_platforms = '{Instagram Reels}',
       preferred_languages = '{English}' where user_id = $1`,
    [id],
  );
  await addProject(id, 'Three hostels in one night', 'recorded');
  const key = await site.createProKey();
  await page.addInitScript(
    (value) => localStorage.setItem('hooklab_license_key', value),
    key,
  );
  await visitor.signIn(email);
  await page.goto('/app/plan?create=1');
  await page.getByLabel('The week from').fill(next[0]);
  await plan.wishFor(3, next[2]);
  await button('Build trust').click();
  await page.getByLabel(/^What is the week about/).fill('The night train');
  await button('Suggest a week').click();
  await page.getByText('2 places are still free').waitFor();

  // Without an answer nothing is lost, and it can be asked again.
  await page.route('**/api/studio', (route) => route.abort());
  await button('Fill with new ideas').click();
  await page.getByRole('alert').first().waitFor();
  await page.unroute('**/api/studio');
  await button('Fill with new ideas').click();
  await page.getByText('New idea', { exact: false }).nth(1).waitFor();
  await button('Add 3 videos to the plan').waitFor();
  await fits('filled');
  const asked = ai.requests.map(({ system, user }) => system + user);
  assert.ok(
    asked.some(
      (text) => /night train/.test(text) && /Three hostels/.test(text),
    ),
    'It was told the theme and what is planned already',
  );
  assert.deepEqual(await stored(email), []);
  await button('Add 3 videos to the plan').click();
  await toast('3 videos are in your plan.');
  const rows = await stored(email);
  assert.equal(rows.length, 3);
  assert.equal(rows.filter(({ idea }) => idea?.hook).length, 2);
  for (const { day } of rows) assert.ok(next.slice(0, 7).includes(day));
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const oldWeek = (day) => ({
  theme: '',
  startDay: day,
  videos: ['First old one', 'Second old one'].map((title, index) => ({
    id: `old-${index}`,
    title,
    angle: 'As it was',
    hook: 'A first line',
    format: 'Quick tip',
    shots: ['One shot'],
    effort: 'quick',
    fill_in: '',
    purpose: 'reach',
    day,
    status: 'todo',
  })),
});

/** Without an account: the old week shows up once, and midnight comes. */
const guestPlan = async () => {
  const visitor = await open(375);
  const { page, button, fits, menuItem, toast, plan } = visitor;
  const late = new Date(atNoon.getTime());
  late.setHours(23, 59, 0, 0);
  await page.clock.install({ time: late });
  await page.goto('/app/plan');
  await visitor.heading('Plan').waitFor();
  const today = (day) => page.getByLabel(`${say(day)}, today`, { exact: true });
  await today(dayAfter(0)).waitFor();
  await page.evaluate(
    (week) => localStorage.setItem('hooklab_week_plan', JSON.stringify(week)),
    oldWeek(next[1]),
  );
  await page.goto(planOf(next[0]));
  await plan.on(next[1]).getByText('First old one').waitFor();
  await page.reload();
  await plan.on(next[1]).getByText('First old one').waitFor();
  assert.equal(await page.getByText('First old one').count(), 1, 'Once');
  await fits('guest');
  await button('More for First old one').click();
  await menuItem('Delete').click();
  await toast('"First old one" was removed.');
  await page.reload();
  await plan.on(next[1]).getByText('Second old one').waitFor();
  assert.equal(await page.getByText('First old one').count(), 0, 'Stays away');

  // Own videos stay in this browser, also after a reload.
  await plan.add(next[3], 'Only in this browser');
  await page.reload();
  await plan.on(next[3]).getByText('Only in this browser').waitFor();
  const { rows } = await supabase.db.query(
    `select 1 from public.calendar_entries where title = 'Only in this browser'`,
  );
  assert.equal(rows.length, 0);

  // The page stays open over midnight.
  await page.goto('/app/plan');
  await page.clock.fastForward('03:00');
  await page.clock.runFor(31_000);
  await today(dayAfter(1)).waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** An account is asked about its old week, and may say no. */
const askAboutOldWeek = async () => {
  const visitor = await open(768);
  const { page, button, fits, plan } = visitor;
  const banner = page.getByRole('region', {
    name: 'A week you planned earlier',
  });
  const start = async (email, name) => {
    const id = await newcomer(visitor, email, name);
    await page.evaluate(
      ([key, week]) => localStorage.setItem(key, JSON.stringify(week)),
      [`hooklab_account_${id}_week_plan`, oldWeek(next[1])],
    );
    await page.goto(planOf(next[0]));
    await banner.waitFor();
  };
  await start('old@example.com', 'Asha');
  assert.deepEqual(await stored('old@example.com'), [], 'Asked first');
  await fits('old-week');
  await plan.cut();
  await button('Add them').click();
  await banner.getByRole('alert').waitFor();
  await plan.mend();
  await button('Add them').click();
  await banner.waitFor({ state: 'hidden' });
  await plan.on(next[1]).getByText('Second old one').waitFor();
  assert.equal((await stored('old@example.com')).length, 2);
  await page.reload();
  await plan.on(next[1]).getByText('Second old one').waitFor();
  assert.equal(await banner.count(), 0);
  await visitor.signOut();

  await start('no@example.com', 'Ravi');
  await button('No, leave them').click();
  await banner.waitFor({ state: 'hidden' });
  await page.reload();
  await button(`Add a video on ${say(next[1])}`).waitFor();
  assert.equal(await banner.count(), 0);
  assert.deepEqual(await stored('no@example.com'), []);
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** No connection, and a second device that deletes what is being changed. */
const lostAndDeleted = async () => {
  const visitor = await open(1440);
  const { page, button, box, fits, plan } = visitor;
  const { dialog, on, field } = plan;
  const email = 'lost@example.com';
  await newcomer(visitor, email);
  await page.goto(planOf(next[0]));

  await plan.cut();
  await plan.add(next[1], 'Typed on a train');
  await button('Try again').waitFor();
  await on(next[1]).getByText('Typed on a train').waitFor({ state: 'hidden' });
  await fits('offline');
  await plan.mend();
  await button('Try again').click();
  await on(next[1]).getByText('Typed on a train').waitFor();
  await eventually(async () =>
    assert.equal((await stored(email)).length, 1, 'Once, not twice'),
  );

  // Status and day in one go: both arrive, or neither.
  const openIt = async (day) => {
    await on(day)
      .getByRole('button', { name: /Typed on a train/ })
      .click();
    await dialog.waitFor();
  };
  await plan.cut();
  await openIt(next[1]);
  await field('Status').selectOption('filmed');
  await field('Goes online on').fill(next[4]);
  await button('Save', dialog).click();
  await button('Try again').waitFor();
  await on(next[1]).getByText('To film').waitFor();
  await plan.mend();
  await button('Try again').click();
  await on(next[4]).getByText('Filmed').waitFor();
  await eventually(async () => {
    const [row] = await stored(email);
    assert.deepEqual([row.day, row.status], [next[4], 'filmed']);
  });

  // Half a date isn't a date, and doesn't take the day away.
  await openIt(next[4]);
  await field('Goes online on').focus();
  await page.keyboard.press('Backspace');
  await box('Video', dialog).focus();
  assert.equal(await field('Goes online on').inputValue(), next[4]);

  // Deleted elsewhere while notes are being typed: nothing is lost.
  await button('Goal and notes', dialog)
    .or(button('Project, goal and notes', dialog))
    .click();
  await box(/^Notes/, dialog).fill('Half a page of notes');
  await supabase.db.query(
    `delete from public.calendar_entries where title = 'Typed on a train'`,
  );
  // Half a minute later the person looks at this window again.
  await page.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 31_000;
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
  await dialog.getByText(/was deleted on another device/).waitFor();
  assert.equal(
    await box(/^Notes/, dialog).inputValue(),
    'Half a page of notes',
  );
  await fits('deleted-elsewhere');
  await button('Put it back', dialog).click();
  await on(next[4]).getByText('Typed on a train').waitFor();
  await eventually(async () => {
    const [row] = await stored(email);
    assert.equal(row.notes, 'Half a page of notes');
  });

  // Deleted elsewhere, and this page only finds out when it saves.
  await openIt(next[4]);
  await box('Video', dialog).fill('Typed on a bus');
  await supabase.db.query(
    `delete from public.calendar_entries where title = 'Typed on a train'`,
  );
  await button('Save', dialog).click();
  await page.getByText('This video was deleted on another device.').waitFor();
  await button('Put it back').click();
  await on(next[4]).getByText('Typed on a bus').waitFor();
  await eventually(async () => {
    const [row] = await stored(email);
    assert.deepEqual(
      [row.title, row.day, row.notes],
      ['Typed on a bus', next[4], 'Half a page of notes'],
    );
  });

  // The plan itself can't be read: it says so and tries again when asked.
  await page.route('**/rest/v1/calendar_entries*', (route) => route.abort());
  await page.reload();
  const again = page
    .getByRole('main')
    .getByRole('button', { name: 'Try again' });
  await again.waitFor({ timeout: 15_000 });
  await page.unroute('**/rest/v1/calendar_entries*');
  await again.click();
  await on(next[4]).getByText('Typed on a bus').waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const passed = await runJourneys(
  {
    'computer: use the plan': () => useThePlan(1440),
    'phone: use the plan': () => useThePlan(375),
    'computer: create my week': () => createMyWeek(1440),
    'phone: create my week': () => createMyWeek(375),
    'pro: fill with new ideas': fillWithIdeas,
    'guest: the old week and midnight': guestPlan,
    'account: asked about the old week': askAboutOldWeek,
    'lost connection and a second device': lostAndDeleted,
  },
  { browser, output, only: process.argv[2] },
);
assert.deepEqual(ai.blocked, [], 'Nothing on the internet was asked');
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
