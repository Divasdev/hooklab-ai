// The data that lives in the creator's browser: days, stores shared between
// tabs, ideas, hook sets, what is planned for a day, and backups.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

process.env.TZ = 'Asia/Kolkata';

const storage = new Map();
let storageFull = false;
class FakeStorage {
  getItem(key) {
    return storage.get(key) ?? null;
  }
  setItem(key, value) {
    if (storageFull) throw new Error('QuotaExceededError');
    storage.set(key, String(value));
    this[key] = true;
  }
  removeItem(key) {
    storage.delete(key);
    delete this[key];
  }
}
const localStorage = new FakeStorage();
const events = new EventTarget();
globalThis.localStorage = localStorage;
globalThis.window = Object.assign(events, { localStorage });

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/utils/dates.ts';
      export * from './src/utils/workspace.ts';
      export * from './src/utils/backup.ts';
      export * from './src/utils/guestCalendar.ts';
      export * from './src/utils/guestPosts.ts';
      export * from './src/utils/planEntries.ts';
      export * from './src/utils/plannedSteps.ts';
      export * from './src/utils/projectStep.ts';
      export { mergeText } from './src/utils/mergeChanges.ts';
      export * from './src/utils/weekBuilder.ts';
      export * from './src/utils/draft.ts';
      export * from './src/utils/ideas.ts';
      export * from './src/utils/hookSet.ts';
      export * from './src/utils/guestScripts.ts';
      export * from './src/utils/guestProductions.ts';
      export { applyChange, newVideo } from './src/utils/results.ts';
      export { browserResultsStore } from './src/utils/browserResults.ts';
      export { changeShot, newProduction } from './src/utils/production.ts';
    `,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  platform: 'browser',
  format: 'esm',
  write: false,
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env': '{"DEV":false}',
  },
  logLevel: 'error',
});
/** Each call is a separate browser tab: own memory, same stored data. */
let tabs = 0;
const openTab = () =>
  import(
    `data:text/javascript;base64,${Buffer.from(
      `${bundle.outputFiles[0].text}\n// tab ${(tabs += 1)}`,
    ).toString('base64')}`
  );
const reset = () => {
  for (const key of [...storage.keys()]) localStorage.removeItem(key);
};

const idea = (number) => ({
  title: `Idea ${number}`,
  angle: 'What it really cost',
  hook: 'Here is my actual bill.',
  format: 'Walk and talk',
  shots: ['Ticket', 'Hostel desk'],
  effort: 'quick',
});
/** What tapping the bookmark on an idea stores for a guest. */
const keep = (tab, number) =>
  tab.savedIdeasStore.set((ideas) => [
    { ...idea(number), id: `idea-${number}`, createdAt: number },
    ...ideas,
  ]);

// --- Days -------------------------------------------------------------------
{
  const { addDays, daysBetween, describeDay, isDay, toDay } = await openTab();
  // 1 am in India is still the day before in UTC.
  assert.equal(toDay(new Date('2026-12-21T19:30:00Z')), '2026-12-22');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(daysBetween('2026-12-22', '2027-01-01'), 10);
  assert.equal(describeDay('2026-12-21', '2026-12-22'), 'yesterday');
  assert.equal(describeDay('2026-12-25', '2026-12-22'), 'in 3 days');
  assert.ok(isDay('2026-12-22'));
  for (const bad of ['2026-02-31', '2026-13-01', '22-12-2026', '', null, 5]) {
    assert.equal(isDay(bad), false, `${bad} is not a day`);
  }
  process.env.TZ = 'America/New_York';
  assert.equal(addDays('2026-03-07', 2), '2026-03-09', 'Clocks go forward');
  assert.equal(daysBetween('2026-10-31', '2026-11-02'), 2, 'Clocks go back');
  process.env.TZ = 'Asia/Kolkata';
}

// --- Two tabs, one library --------------------------------------------------
{
  reset();
  const first = await openTab();
  const second = await openTab();
  const post = (tab, title) =>
    tab.browserResultsStore.set((videos) =>
      tab.applyChange(videos, {
        put: [tab.newVideo({ title, platform: 'TikTok' })],
      }),
    );
  // Both tabs have read the empty list; neither is showing it.
  assert.deepEqual(first.browserResultsStore.get(), []);
  assert.deepEqual(second.browserResultsStore.get(), []);
  post(second, 'From tab two');
  post(first, 'From tab one');
  assert.deepEqual(
    JSON.parse(storage.get('hooklab_posted_videos')).map(({ title }) => title),
    ['From tab two', 'From tab one'],
    'A tab must not write its old copy over what another tab saved',
  );
  // Opening a page that shows the list picks up what changed meanwhile.
  second.browserResultsStore.set((videos) => videos.slice(1));
  const stop = first.browserResultsStore.subscribe(() => {});
  assert.equal(first.browserResultsStore.get().length, 1);
  assert.equal(
    first.browserResultsStore.get(),
    first.browserResultsStore.get(),
    'Reading twice gives the same object, or React would render forever',
  );
  stop();
}

// --- When the browser refuses to save ---------------------------------------
{
  reset();
  const tab = await openTab();
  storageFull = true;
  const saved = tab.savedIdeasStore.set([
    { ...idea(1), id: 'a', createdAt: 1 },
  ]);
  assert.equal(saved, false, 'The page is told that saving failed');
  tab.savedIdeasStore.subscribe(() => {})();
  assert.equal(keep(tab, 2), false);
  assert.equal(
    tab.savedIdeasStore.get().length,
    2,
    'It still works until the page is closed',
  );
  storageFull = false;
  assert.equal(keep(tab, 3), true);
  assert.equal(JSON.parse(storage.get('hooklab_saved_ideas')).length, 3);
}

// --- Old, edited or broken stored data --------------------------------------
{
  reset();
  localStorage.setItem('hooklab_creator_profile', '{broken');
  localStorage.setItem(
    'hooklab_results',
    JSON.stringify([
      { text: 'Good', platform: 'TikTok', day: '2026-12-01', views: -4 },
      { text: 'No such day', platform: 'TikTok', day: '2026-02-31' },
      { text: 'No such app', platform: 'Orkut', day: '2026-12-01' },
      null,
    ]),
  );
  const tab = await openTab();
  assert.equal(tab.profileStore.get(), null);
  const posted = tab.resultsStore.get();
  assert.deepEqual(
    posted.map(({ text, views }) => [text, views]),
    [['Good', undefined]],
  );
  assert.equal(tab.parseProfile({ type: 'other', niche: ' ' }), null);
  assert.equal(
    tab.parseProfile({ type: 'travel', platform: 'Orkut' }).platform,
    'Instagram Reels',
  );
  const draft = tab.parseDraft('{"script":"Kept","platform":"Orkut"}', {
    platform: 'TikTok',
  });
  assert.deepEqual([draft.script, draft.platform], ['Kept', 'TikTok']);
}

// --- Ideas ------------------------------------------------------------------
{
  reset();
  // As the first version of the app stored them: no ids, only titles.
  localStorage.setItem('hooklab_dismissed_ideas', '["Old no", "Older no"]');
  localStorage.setItem(
    'hooklab_ideas_today',
    JSON.stringify({
      day: '2026-12-22',
      focus: 'Jaipur',
      ideas: [1, 2, 3].map(idea),
    }),
  );
  const tab = await openTab();
  const titles = () => tab.ideasStore.get().ideas.map(({ title }) => title);
  const no = () => tab.dismissedStore.get().map(({ title }) => title);
  assert.deepEqual(no(), ['Old no', 'Older no'], 'Titles still count');
  const second = tab.ideasStore.get().ideas[1];
  assert.equal(second.id, tab.ideasStore.get().ideas[1].id, 'A lasting id');

  const undo = tab.dismissIdea(second);
  assert.deepEqual(titles(), ['Idea 1', 'Idea 3']);
  assert.deepEqual(no(), ['Idea 2', 'Old no', 'Older no']);
  assert.deepEqual(
    tab.titlesToAvoid([{ title: 'Kept one' }, { title: 'Idea 1' }]),
    ['Idea 2', 'Old no', 'Older no', 'Idea 1', 'Idea 3', 'Kept one'],
    'Rejected, shown and saved ideas, each once',
  );
  undo();
  undo();
  assert.deepEqual(titles(), ['Idea 1', 'Idea 2', 'Idea 3'], 'Back in place');
  assert.deepEqual(no(), ['Old no', 'Older no']);

  // One new idea in the place of one other; the rest are not touched.
  const [first, , third] = tab.ideasStore.get().ideas;
  const fresh = { ...tab.parseIdea(idea(9)), id: 'fresh' };
  assert.equal(tab.swapIdea(second.id, fresh), true);
  assert.deepEqual(tab.ideasStore.get().ideas, [first, fresh, third]);
  assert.equal(tab.swapIdea(second.id, fresh), false, 'That idea is gone');

  // Figures the AI made up never turn into facts.
  const guessed = {
    ...tab.parseIdea(idea(4)),
    title: 'I spent ₹900 in Jaipur',
    hook: '₹900. That was the whole day.',
    check_numbers: ['₹900'],
    facts: 'The bus was 120 rupees',
  };
  const text = tab.ideaToScript(guessed);
  assert.doesNotMatch(text, /900/);
  assert.match(text, /___/);
  assert.match(text, /Real details: The bus was 120 rupees/);
  assert.match(tab.missingDetail(guessed), /___/);
  assert.doesNotMatch(
    JSON.stringify(tab.projectFromIdea(guessed, 'TikTok')),
    /900/,
  );
  const seed = tab.scriptFromIdea(guessed, {
    platform: 'TikTok',
    language: 'Hinglish',
  });
  assert.equal(seed.hook, '', 'Nor a line to say word for word');
  assert.deepEqual(seed.checkNumbers, ['₹900']);
  assert.equal(seed.facts, 'The bus was 120 rupees');
  assert.deepEqual([seed.platform, seed.language], ['TikTok', 'Hinglish']);
  // Typing the real figure confirms it; leaving the guess keeps it marked.
  const fields = (extra) => ({ ...guessed, ...extra });
  assert.deepEqual(
    tab.editIdea(guessed, fields({ angle: 'Mine' })).check_numbers,
    ['₹900'],
  );
  assert.equal(
    tab.editIdea(
      guessed,
      fields({ title: 'I spent ₹640 in Jaipur', hook: 'My real bill.' }),
    ).check_numbers,
    undefined,
  );

  const saved = [
    { ...idea(1), id: 'a', goal: 'trust', series: 'Budget India' },
    { ...idea(2), id: 'b', effort: 'big', hook: 'पहाड़ों में रात' },
  ];
  const find = (filter) =>
    tab.filterIdeas(saved, { ...tab.noFilter, ...filter }).map(({ id }) => id);
  assert.deepEqual(find({}), ['a', 'b']);
  assert.deepEqual(find({ query: ' BUDGET bill ' }), ['a']);
  assert.deepEqual(find({ query: 'पहाड़ों' }), ['b']);
  assert.deepEqual(find({ effort: 'big', goal: 'trust' }), []);
  assert.deepEqual(find({ series: 'Budget India' }), ['a']);
}

// --- A set of hooks -----------------------------------------------------------
{
  const tab = await openTab();
  const score = (value) => ({
    curiosity: value,
    clarity: value,
    scroll_stop: value,
    platform_fit: value,
  });
  const hook = (framework, value, extra = {}) => ({
    framework,
    text: `${framework} line about the 900 rupee bus`,
    why: 'Because',
    timecode: '00:00–00:05',
    best_pick: false,
    scores: score(value),
    on_screen_text: 'OLD OVERLAY',
    visual: 'Old shot',
    check_numbers: ['900'],
    ...extra,
  });
  const set = [
    hook('A', 60),
    hook('B', 90, { best_pick: true }),
    hook('C', 95, { outdated: true, text: 'Short.' }),
  ];
  const order = (by) => tab.sortHooks(set, by).map((item) => item.framework);
  assert.deepEqual(order('best'), ['B', 'A', 'C']);
  assert.deepEqual(order('time'), ['C', 'A', 'B']);
  assert.deepEqual(order('overall'), ['B', 'A', 'C'], 'Old scores rank last');

  const edited = tab.editHook(set[0], '  The bus was 120 rupees  ');
  assert.equal(edited.text, 'The bus was 120 rupees');
  assert.equal(edited.outdated, true);
  assert.equal(edited.check_numbers, undefined, 'The typed figure is theirs');
  const rewritten = tab.applyRewrite(edited, {
    text: 'New words',
    why: 'New reason',
    scores: score(70),
  });
  assert.equal(rewritten.outdated, undefined);
  assert.equal(rewritten.on_screen_text, undefined, 'No overlay of old words');

  const after = [
    hook('A', 10, { best_pick: true }),
    hook('B', 20),
    hook('D', 30),
  ];
  const merged = tab.keepLocked(set, after, new Set(['A', 'C']));
  assert.deepEqual(
    merged.map(({ framework, scores }) => [framework, scores.curiosity]),
    [
      ['A', 60],
      ['B', 20],
      ['D', 30],
      ['C', 95],
    ],
    'Locked hooks stay as they are',
  );
  assert.equal(merged.filter((item) => item.best_pick).length, 1);
  assert.equal(tab.keepLocked(set, after, new Set()), after);

  assert.deepEqual(tab.toggleShortlist(['A', 'B'], 'C'), ['B', 'C']);
  assert.deepEqual(tab.toggleShortlist(['A', 'B'], 'A'), ['B']);
}

// --- What is left to do on a day --------------------------------------------
{
  const tab = await openTab();
  const planned = (title, fields) =>
    tab.newEntry({ id: title, title, createdAt: 1, ...fields });
  const steps = (days, zone = 'Asia/Kolkata') =>
    tab
      .openSteps(
        tab.placeEntries(
          [
            planned('Film first', { filmDay: '2026-12-22', day: '2026-12-24' }),
            planned('Same day', { filmDay: '2026-12-22', day: '2026-12-22' }),
            planned('Late show', {
              day: '2026-12-22',
              time: '23:30',
              zone: 'Asia/Kolkata',
              status: 'filmed',
              filmDay: '2026-12-22',
            }),
            planned('Done', { day: '2026-12-22', status: 'posted' }),
            planned('Someday', {}),
          ],
          zone,
        ),
        days,
      )
      .map(({ entry, day, isFilming }) =>
        [isFilming ? 'film' : 'post', entry.title, day.slice(-2)].join(' '),
      );
  assert.deepEqual(steps(['2026-12-22']), [
    'film Film first 22',
    'post Same day 22',
    'post Late show 22',
  ]);
  assert.deepEqual(steps(['2026-12-23', '2026-12-24']), ['post Film first 24']);
  // 23:30 in India is already the next day in Auckland.
  assert.deepEqual(steps(['2026-12-23'], 'Pacific/Auckland'), [
    'post Late show 23',
  ]);
}

// --- A backup from before the calendar ----------------------------------------
{
  reset();
  const tab = await openTab();
  const week = (title) => ({
    theme: 'Jaipur week',
    startDay: '2026-12-21',
    videos: [
      {
        ...idea(1),
        id: 'v1',
        title,
        purpose: 'reach',
        day: '2026-12-22',
        status: 'filmed',
      },
    ],
  });
  const load = async (data) => {
    const file = JSON.stringify({ app: 'hooklab', version: 1, data });
    assert.equal(tab.restoreBackup(tab.readBackup(file)), true);
    const reloaded = await openTab();
    reloaded.moveGuestWeek();
    await Promise.resolve();
    return reloaded.guestCalendarStore
      .get()
      .map(({ id, title, status }) => [id, title, status]);
  };
  const inPlan = ['week:v1', 'Old bus', 'filmed'];
  assert.deepEqual(await load({ hooklab_week_plan: week('Old bus') }), [
    inPlan,
  ]);
  // Again: it is in the calendar already, and stays there once.
  assert.deepEqual(await load({ hooklab_week_plan: week('Old bus') }), [
    inPlan,
  ]);
  // Deleted since, and then the old file is loaded once more: it comes back.
  localStorage.setItem('hooklab_calendar', '[]');
  assert.deepEqual(await load({ hooklab_week_plan: week('Old bus') }), [
    inPlan,
  ]);
  // A newer file knows it was copied and deleted on purpose.
  localStorage.setItem('hooklab_calendar', '[]');
  assert.deepEqual(
    await load({
      hooklab_week_plan: week('Old bus'),
      hooklab_week_settled: ['week:v1'],
    }),
    [],
  );
}

// --- Backup -----------------------------------------------------------------
{
  reset();
  const tab = await openTab();
  tab.profileStore.set({
    type: 'travel',
    niche: 'Budget trips',
    platform: 'TikTok',
    language: 'Hinglish',
    goal: 'grow',
  });
  keep(tab, 1);
  const script = await tab.guestScripts.create({
    clientId: 'script-1',
    projectId: null,
    title: 'Night bus',
    platform: 'TikTok',
    language: 'Hinglish',
    seconds: 30,
    status: 'draft',
    brief: {},
    scenes: [{ id: 's1', part: 'opening', spoken: 'Ye bus mat lena.' }],
  });
  await tab.guestScripts.addVersion(script.id, 'manual', script);
  await tab.guestProductions.save(
    script.id,
    0,
    tab.changeShot(tab.newProduction(), 's1', () => ({ note: 'Side window' })),
  );
  await tab.guestCalendar.add([
    tab.newEntry({
      id: 'plan-1',
      title: 'Night bus',
      day: '2026-12-24',
      time: '18:30',
      zone: 'Asia/Kolkata',
      scriptId: script.id,
    }),
  ]);
  tab.guestZoneStore.set('Asia/Kolkata');
  await tab.guestPosts.save({ kind: 'script', id: script.id }, 0, {
    title: 'Night bus',
    language: 'Hinglish',
    transcript: '',
    versions: [],
  });
  localStorage.setItem('hooklab_license_key', 'HL1-secret');
  localStorage.setItem('hooklab_ai_history', '{broken');
  const file = tab.buildBackup();
  assert.doesNotMatch(file, /HL1-secret/, 'The Pro key stays out of files');

  tab.deleteLocalData();
  assert.equal(storage.size, 0);
  for (const wrong of [
    '',
    'null',
    '[]',
    '{"app":"else","data":{}}',
    '{"app":"hooklab"}',
  ]) {
    assert.equal(tab.readBackup(wrong), null, `Not a backup: ${wrong}`);
  }
  const edited = JSON.parse(file);
  edited.data.hooklab_license_key = 'HL1-planted';
  edited.data.unrelated = { a: 1 };
  const usable = tab.readBackup(JSON.stringify(edited));
  assert.deepEqual(
    [...usable.keys()].sort(),
    [
      'hooklab_calendar',
      'hooklab_creator_profile',
      'hooklab_posts',
      'hooklab_productions',
      'hooklab_saved_ideas',
      'hooklab_script_versions',
      'hooklab_scripts',
      'hooklab_time_zone',
    ],
    'Only known, valid parts are loaded',
  );
  assert.equal(tab.restoreBackup(usable), true);
  const reloaded = await openTab();
  assert.equal(reloaded.profileStore.get().niche, 'Budget trips');
  assert.equal(reloaded.savedIdeasStore.get()[0].title, 'Idea 1');
  const [restored] = await reloaded.guestScripts.list();
  assert.equal(restored.scenes[0].spoken, 'Ye bus mat lena.');
  assert.equal(
    (await reloaded.guestScripts.listVersions(restored.id)).length,
    1,
  );
  const { content } = await reloaded.guestProductions.load(restored.id);
  assert.equal(content.plan.shots.s1.note, 'Side window');
  const [entry] = reloaded.guestCalendarStore.get();
  assert.deepEqual(
    [entry.id, entry.day, entry.time, entry.zone, entry.scriptId],
    ['plan-1', '2026-12-24', '18:30', 'Asia/Kolkata', restored.id],
  );
  assert.equal(reloaded.guestZoneStore.get(), 'Asia/Kolkata');
  assert.equal(reloaded.guestPostsStore.get()[0].scriptId, restored.id);

  // Deleting a script takes its posts with it and leaves the planned day.
  await reloaded.guestScripts.remove(restored.id);
  assert.equal(reloaded.guestPostsStore.get().length, 0);
  assert.equal(reloaded.guestCalendarStore.get()[0].scriptId, null);
}

// --- Two changes to one text --------------------------------------------------
{
  const { mergeText } = await openTab();
  const cases = [
    // Only one side changed it.
    ['a\nb', 'a\nb', 'a\nc', 'a\nc'],
    ['a\nb', 'a\nc', 'a\nb', 'a\nc'],
    ['a', 'b', 'b', 'b'],
    // Different lines.
    ['a\nb\nc', 'A\nb\nc', 'a\nb\nC', 'A\nb\nC'],
    ['a\nb\nc', 'a\nb', 'x\na\nb\nc', 'x\na\nb'],
    // The same line: both stay, theirs first.
    ['a', 'a mine', 'a theirs', 'a theirs\na mine'],
    ['', 'mine', 'theirs', 'theirs\nmine'],
    ['a\nb', 'a\nb\nmine', 'a\nb\ntheirs', 'a\nb\ntheirs\nmine'],
    // Deleted here, changed there: what was written stays.
    ['a\nb', '', 'a\nb changed', 'a\nb changed'],
    // The same lines again and again don't confuse it.
    ['x\nx\nx', 'x\nx', 'x\nx\nx\nx', 'x\nx\nx'],
  ];
  for (const [base, mine, theirs, both] of cases) {
    assert.equal(mergeText(base, mine, theirs), both, JSON.stringify(both));
  }
}

// --- What a project needs next ------------------------------------------------
{
  const { nextStep } = await openTab();
  const step = (project, scripts = [], finalHook = '') =>
    nextStep(
      { id: 'p1', status: 'idea', teamId: null, ...project },
      scripts.map((status, index) => ({
        id: `s${index}`,
        projectId: 'p1',
        status,
      })),
      finalHook,
    );
  assert.equal(step({}).label, 'Generate hooks');
  assert.equal(step({}, [], 'My bill').label, 'Write script');
  // Whoever started with the script isn't sent back to the hooks.
  assert.match(step({}, ['draft']).to, /script=s0$/);
  assert.equal(step({}, ['draft', 'approved']).label, 'Film it');
  assert.match(step({}, ['draft', 'approved']).to, /s1/);
  assert.equal(
    step({ status: 'recorded' }, ['approved']).label,
    'Write post texts',
  );
  assert.equal(
    step({ status: 'published' }, ['approved']).label,
    'Add its results',
  );
  // Results are personal, so a team's project goes on with its texts.
  assert.equal(
    step({ status: 'published', teamId: 't1' }, ['approved']).label,
    'Write post texts',
  );
  // Another project's script says nothing about this one.
  assert.equal(
    nextStep(
      { id: 'p1', status: 'idea', teamId: null },
      [{ id: 's9', projectId: 'p2', status: 'approved' }],
      '',
    ).label,
    'Generate hooks',
  );
}

// --- Nothing private leaves the browser on the free plan ----------------------
{
  const tab = await openTab();
  tab.voiceStore.set({
    summary: 'Short lines',
    traits: ['Dry'],
    avoid: [],
    phrases: [],
    sample: '',
  });
  assert.deepEqual(Object.keys(tab.buildCreatorContext()), ['profile']);
}

console.log(
  'Days, tabs, stored data, ideas, hook sets, results, planned days and backup tests passed.',
);
