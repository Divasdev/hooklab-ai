/**
 * From a finished script to the last take, in a real browser on a computer and
 * a phone at the same time: npm run test:ui:film
 *
 * The site answers its own requests with its real code; only the AI and the
 * database are stand-ins on this computer. No real project or quota is touched.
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

const output = await makeOutput('film');
const site = await startSite({ sampleAi: true });
const { supabase, ai } = site;
const browser = await launchBrowser();
const open = (width) =>
  openWindow(browser, { baseURL: site.url, width, output });

const notesOf = async (email) =>
  (
    await supabase.db.query(
      `select p.* from public.script_productions p
       join auth.users u on u.id = p.user_id where u.email = $1`,
      [email],
    )
  ).rows[0];

/** Shortcuts for the filming screens. */
const onSet = (visitor) => {
  const { page, button } = visitor;
  const dialog = page.getByRole('dialog', { name: 'Teleprompter' });
  const frame = (number) =>
    page.getByRole('button', { name: new RegExp(`^Scene ${number}, `) });
  return {
    dialog,
    frame,
    form: (number) =>
      page.getByRole('region', { name: `Scene ${number}`, exact: true }),
    line: (name) => page.getByLabel(name, { exact: true }),
    saved: (text = 'Saved') => page.getByText(text, { exact: true }).waitFor(),
    /** Runs the prompter to its end without waiting for it. */
    readToTheEnd: async () => {
      await button('Start', dialog).click();
      await button('Pause', dialog).waitFor();
      await page.clock.runFor(60_000);
      await button('Again', dialog).waitFor();
    },
  };
};

/** Writes a script with the sample AI and opens its filming page. */
const scriptToFilm = async (visitor, base, topic) => {
  const { page, button, box } = visitor;
  await page.goto(`${base}?new=1`);
  await box(/^What is the video about/).fill(topic);
  await button('Write the script').click();
  await page.waitForURL(/\?script=/);
  const url = page.url();
  await page.getByRole('link', { name: 'Film it' }).click();
  await page.waitForURL(/view=film/);
  return url;
};

/** Plan, suggestions, a changed script, takes, teleprompter, notes to print. */
const planAndFilm = async (width) => {
  const visitor = await open(width);
  const { page, button, box, fits, menuItem, isPhone } = visitor;
  const { dialog, frame, form, line, saved, readToTheEnd } = onSet(visitor);
  const email = `asha-${width}@example.com`;
  await supabase.addUser(email, 'password123', 'Asha');
  await visitor.signIn(email);
  const scriptUrl = await scriptToFilm(
    visitor,
    '/studio/scripts',
    'A weekend in Jaipur by bus, with the real bill',
  );

  // A draft asks first, and only the script changes by saying yes.
  await fits('gate');
  await button("It's ready to film").click();
  await frame(1).waitFor();
  assert.equal(await notesOf(email), undefined, 'Nothing is saved by looking');

  // The kit limits what is suggested, and suggestions wait to be accepted.
  await button('Kit and checklist').click();
  await button('Tripod or stand').click();
  await line('Anything else to work around').fill('Small room');
  await line('Lens wiped').check();
  await fits('kit');
  await button('Scene by scene').click();
  await button('Suggest shots and B-roll').click();
  await button('Add all').waitFor();
  assert.ok(
    ai.requests.some(({ system, user }) => /Small room/.test(system + user)),
  );
  await saved();
  assert.deepEqual((await notesOf(email)).plan.shots, {}, 'Shown first');
  await fits('shot-ideas');
  await button('Add all').click();
  await line('Place').fill('Bus stand');
  await line('Notes').fill('Stand left of the window');
  await button('Add take 1').click();
  await button('Use take 1').click();
  await page.getByText('1 of 4 scenes filmed').waitFor();
  await frame(3).click();
  await line('Place').fill('Fort');
  await line('Notes').fill('Wait for the light');
  await saved();
  const planned = await notesOf(email);
  assert.equal(Object.keys(planned.plan.shots).length, 4);

  // Text on screen: moved with a button and with the keyboard.
  const overlay = page.getByRole('button', { name: /^Text on screen/ });
  if (await button('Text and background').isVisible()) {
    await button('Text and background').click();
  }
  await button('Bottom').click();
  for (let step = 0; step < 12; step += 1) await overlay.press('ArrowDown');
  await page.getByText(/^Part of the text may be covered by/).waitFor();
  await button('Middle').click();
  await overlay.press('ArrowUp');
  await fits('storyboard');

  // The script changes: scene 3 goes first, scene 2 goes away.
  const scene = (number) =>
    page.getByRole('listitem', { name: new RegExp(`^Scene ${number},`) });
  await page.getByRole('link', { name: 'Change the script' }).click();
  await scene(3).waitFor();
  const third = await box('Say', scene(3)).inputValue();
  await button('Move scene 3 up').click();
  await button('More for scene 3').click();
  await menuItem('Delete scene').click();
  await eventually(async () =>
    assert.equal(await box('Say', scene(2)).inputValue(), third),
  );
  await saved();
  await page.getByRole('link', { name: 'Film it' }).click();
  await frame(2).click();
  assert.equal(await line('Notes').inputValue(), 'Wait for the light');
  await frame(1).click();
  assert.equal(await line('Notes').inputValue(), 'Stand left of the window');
  await page.getByText('1 of 3 scenes filmed').waitFor();
  await page.getByText(/no longer in the script/).waitFor();
  await fits('leftover-notes');
  await button(/^Delete: /).click();
  await page.getByText(/no longer in the script/).waitFor({ state: 'hidden' });
  // The one for the deleted scene may still be there as well.
  await button('Undo').last().click();
  await page.getByText(/no longer in the script/).waitFor();
  await page.getByLabel(/^Give to a scene/).selectOption({ index: 3 });
  await frame(3).click();
  await saved();

  // The shot list follows the places; ticking there counts as well.
  await button('Shot list').click();
  await page.getByRole('heading', { name: 'Fort' }).waitFor();
  await line('Scene 2 is filmed').check();
  await page.getByText('2 of 3 scenes filmed').waitFor();
  await fits('shot-list');

  // Reading: speed, size, pause, going on, jumping, and logging takes.
  await page.clock.install();
  await button('Teleprompter').click();
  await dialog.waitFor();
  const words = dialog.getByRole('region', { name: 'Scene 1' });
  const sizeNow = () =>
    words.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  const small = await sizeNow();
  await button('Larger text', dialog).click();
  await eventually(async () => assert.ok((await sizeNow()) > small));
  await dialog.getByText('170 words a minute').waitFor();
  await button('Slower', dialog).click();
  await dialog.getByText('160 words a minute').waitFor();
  for (const control of await dialog.getByRole('button').all()) {
    const { width: w, height: h, x, y } = await control.boundingBox();
    assert.ok(w >= 44 && h >= 44, 'Big enough for a thumb');
    assert.ok(
      x >= 0 && x + w <= width && y >= 0 && y + h <= (isPhone ? 800 : 900),
    );
  }
  await button('Start', dialog).click();
  await page.clock.runFor(4_500);
  await button('Pause', dialog).click();
  const scrolled = () =>
    dialog
      .getByRole('region', { name: 'Script' })
      .evaluate((element) => element.scrollTop);
  const held = await scrolled();
  assert.ok(held > 0, 'It moved');
  await page.clock.runFor(3_000);
  assert.equal(await scrolled(), held, 'And holds still when paused');
  await fits('teleprompter');
  await button('Next scene', dialog).click();
  await dialog.getByText('Scene 2', { exact: true }).waitFor();
  await page.keyboard.press('ArrowLeft');
  await dialog.getByText('Scene 1', { exact: true }).waitFor();
  await button('Go on', dialog).click();
  await page.clock.runFor(60_000);
  await button('Again', dialog).waitFor();
  await button('Log this as a take', dialog).click();
  await visitor.toast('A take logged for 3 scenes.');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await button('Teleprompter').click();
  await dialog.getByText('160 words a minute').waitFor();
  await readToTheEnd();
  await button('Close teleprompter', dialog).click();
  await page.clock.resume();
  await saved();
  const { progress } = await notesOf(email);
  assert.equal(progress.takes.length, 5, 'By hand, ticked, and three read');

  // Notes for the day itself, on paper or as a file.
  await button('Shooting notes').click();
  const file = await readFile(
    await visitor.download(
      () => menuItem('Download shooting notes').click(),
      'notes.txt',
    ),
    'utf8',
  );
  for (const text of ['Bus stand', 'Fort', 'Wait for the light', third]) {
    assert.ok(file.includes(text), `The notes say ${text}`);
  }
  await page.evaluate(() => {
    window.printed = [];
    window.print = () => {
      window.printed.push(document.querySelector('.print-sheet')?.innerText);
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await button('Shooting notes').click();
  await menuItem('Print shooting notes').click();
  await eventually(async () => {
    const [sheet] = await page.evaluate(() => window.printed);
    assert.match(sheet, /Bus stand[\s\S]*Fort/);
  });

  // Everything is still there tomorrow, and nobody else can see it.
  await page.reload();
  await page.getByText('2 of 3 scenes filmed').waitFor();
  assert.equal(await line('Place').inputValue(), 'Bus stand');
  await button('Kit and checklist').click();
  assert.ok(await line('Lens wiped').isChecked());
  await page.goBack();
  await scene(1).waitFor();
  await visitor.signOut();
  const other = `ravi-${width}@example.com`;
  await supabase.addUser(other, 'password123', 'Ravi');
  await visitor.signIn(other);
  await page.goto(`${scriptUrl}&view=film`);
  await visitor.heading('Script not found').waitFor();
  assert.equal(await page.getByText('Bus stand').count(), 0);
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** A phone on set and a computer at home, and a connection that comes and goes. */
const twoDevices = async () => {
  const visitor = await open(1024);
  const { page, button, fits, heading } = visitor;
  const { frame, line, saved } = onSet(visitor);
  const email = 'set@example.com';
  const id = await supabase.addUser(email, 'password123', 'Asha');
  await visitor.signIn(email);
  await scriptToFilm(visitor, '/studio/scripts', 'Two days, two devices');
  await button("It's ready to film").click();
  await line('Notes').fill('From home');
  await saved();

  const phone = await visitor.context.newPage();
  await phone.setViewportSize({ width: 375, height: 800 });
  await phone.goto(page.url());
  await phone.getByRole('button', { name: 'Add take 1' }).click();
  await phone.getByRole('button', { name: 'Use take 1' }).click();
  await phone.getByText('Saved', { exact: true }).waitFor();
  // This page never saw the take; both changes stay.
  await line('Props').fill('Red scarf');
  await eventually(async () => {
    const { plan, progress } = await notesOf(email);
    const [shot] = Object.values(plan.shots);
    assert.deepEqual(
      [shot.note, shot.props, progress.takes.length],
      ['From home', 'Red scarf', 1],
    );
  });
  await page.getByText('1 of 4 scenes filmed').waitFor();
  await phone.close();

  // No connection: it says so, keeps the words, and catches up.
  await visitor.context.route('**/rest/v1/script_productions*', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.abort(),
  );
  await frame(2).click();
  await line('Notes').fill('Typed on the roof');
  await page.getByText('Not saved', { exact: true }).waitFor();
  await fits('film-offline');
  await visitor.context.unroute('**/rest/v1/script_productions*');
  await page.reload();
  await frame(2).click();
  assert.equal(await line('Notes').inputValue(), 'Typed on the roof');
  await eventually(async () =>
    assert.match(
      JSON.stringify((await notesOf(email)).plan),
      /Typed on the roof/,
    ),
  );

  // Without the AI the page still does all the rest.
  await page.route('**/api/studio', (route) => route.abort());
  await button('Suggest shots and B-roll').click();
  await page.getByRole('alert').first().waitFor();
  await line('Place').fill('Roof');
  await saved();
  await page.unroute('**/api/studio');

  // All filmed: the project can say so, if the creator wants it to.
  await supabase.db.query(
    `with made as (insert into public.projects (user_id, title, platform)
       values ($1, 'Roof film', 'Instagram Reels') returning id)
     update public.scripts set project_id = (select id from made)
     where user_id = $1`,
    [id],
  );
  await page.reload();
  await button('Shot list').click();
  for (const number of [2, 3, 4]) {
    await line(`Scene ${number} is filmed`).check();
  }
  await button('Mark the project as recorded').click();
  await visitor.toast(/marked as recorded/);
  await page.getByRole('main').getByRole('link', { name: 'Script' }).waitFor();
  await visitor.go('Projects');
  await heading('Roof film').waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** Without an account: private files stay in the tab, notes in the browser. */
const guestFilming = async (width) => {
  const visitor = await open(width);
  const { page, button, fits } = visitor;
  const { frame, line, saved } = onSet(visitor);
  const url = await scriptToFilm(
    visitor,
    '/app/scripts',
    'Three desk lamps, one honest test',
  );
  await button("It's ready to film").click();
  await line('Place').fill('Desk');
  await saved('Saved in this browser');

  // A photo of the room as background: shown, never sent, never kept.
  const photo = join(output, `room-${width}.png`);
  await writeFile(
    photo,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  );
  const sent = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') sent.push(request.url());
  });
  const picker = page.getByLabel('Photo or video behind the text');
  await picker.setInputFiles(photo);
  const picture = page.locator('main img[src^="blob:"]:visible');
  await picture.first().waitFor();
  await fits('own-background');
  assert.deepEqual(sent, [], 'The photo stays on this device');
  assert.equal(
    await page.evaluate(() =>
      /blob:|iVBORw0KGgo/.test(JSON.stringify(localStorage)),
    ),
    false,
  );
  await picker.setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('no picture'),
  });
  await visitor.toast('Choose a photo or a video.');

  // Played in time: it moves on to the next scene by itself.
  await button('Play the preview').click();
  await eventually(
    async () =>
      assert.equal(await frame(2).getAttribute('aria-current'), 'true'),
    8000,
  );
  await button('Pause the preview').click();
  await page.reload();
  await frame(1).waitFor();
  assert.equal(await picture.count(), 0, 'Gone with the page');
  assert.equal(await line('Place').inputValue(), 'Desk');

  // An account can take the notes along with the script.
  const email = `guest-${width}@example.com`;
  await supabase.addUser(email, 'password123', 'Guest');
  await visitor.signIn(email);
  await button('Import existing data').click();
  await visitor.toast(/Copied 1 item/);
  const copy = await notesOf(email);
  assert.equal(Object.values(copy.plan.shots)[0].place, 'Desk');
  await visitor.signOut();
  await page.goto(`${url}&view=film`);
  await frame(1).waitFor();
  assert.equal(await line('Place').inputValue(), 'Desk', 'Still here too');
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const passed = await runJourneys(
  {
    'computer: plan and film': () => planAndFilm(1440),
    'phone: plan and film': () => planAndFilm(375),
    'two devices and a lost connection': twoDevices,
    'computer: guest filming': () => guestFilming(1440),
    'tablet: guest filming': () => guestFilming(768),
  },
  { browser, output, only: process.argv[2] },
);
assert.deepEqual(ai.blocked, [], 'Nothing on the internet was asked');
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
