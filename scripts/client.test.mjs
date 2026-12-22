// The data that lives in the creator's browser: days, stores shared between
// tabs, results, the weekly plan, backups and calendar files.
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
      export * from './src/utils/calendar.ts';
      export * from './src/utils/draft.ts';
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
  effort: 'low',
});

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
  const hook = (text) => ({
    text,
    framework: 'BOLD CLAIM',
    platform: 'TikTok',
  });
  // Both tabs have read the empty list; neither is showing it.
  assert.deepEqual(first.resultsStore.get(), []);
  assert.deepEqual(second.resultsStore.get(), []);
  second.togglePosted(hook('From tab two'));
  first.togglePosted(hook('From tab one'));
  assert.deepEqual(
    JSON.parse(storage.get('hooklab_results')).map(({ text }) => text),
    ['From tab one', 'From tab two'],
    'A tab must not write its old copy over what another tab saved',
  );
  // Opening a page that shows the list picks up what changed meanwhile.
  second.removePosted(second.resultsStore.get()[0].id);
  const stop = first.resultsStore.subscribe(() => {});
  assert.equal(first.resultsStore.get().length, 1);
  assert.equal(
    first.resultsStore.get(),
    first.resultsStore.get(),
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
  tab.toggleSavedIdea(idea(2));
  assert.equal(
    tab.savedIdeasStore.get().length,
    2,
    'It still works until the page is closed',
  );
  storageFull = false;
  tab.toggleSavedIdea(idea(3));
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

// --- Results ----------------------------------------------------------------
{
  const tab = await openTab();
  const posted = (framework, verdict, views, day = '2026-12-01') => ({
    id: `${framework}${verdict}${views}`,
    text: `${framework} ${views}`,
    framework,
    platform: 'TikTok',
    day,
    verdict,
    views,
  });
  const four = [
    posted('BOLD CLAIM', 'worked', 10),
    posted('BOLD CLAIM', 'worked', 90),
    posted('QUESTION', 'flopped', 1),
    posted('QUESTION', 'worked', 50),
  ];
  assert.deepEqual(tab.frameworkRecords(four), [], 'Four results prove little');
  assert.deepEqual(
    tab.frameworkRecords([...four, posted('STAT', 'worked', 5)]),
    [
      { framework: 'BOLD CLAIM', worked: 2, total: 2 },
      { framework: 'QUESTION', worked: 1, total: 2 },
    ],
    'One lucky video is not a pattern',
  );
  assert.deepEqual(
    tab.pickWinners(four).map(({ views }) => views),
    [90, 50, 10],
  );
  assert.deepEqual(
    tab
      .waitingForResult(
        [
          posted('A', undefined, 1, '2026-12-20'),
          posted('B', undefined, 2, '2026-12-21'),
          posted('C', 'worked', 3, '2026-12-01'),
        ],
        '2026-12-22',
      )
      .map(({ framework }) => framework),
    ['A'],
  );
}

// --- The weekly plan and its files ------------------------------------------
{
  const tab = await openTab();
  const videos = [1, 2, 3].map((number) => ({
    ...idea(number),
    purpose: 'reach',
  }));
  const plan = tab.scheduleWeek('Jaipur week', videos, '2026-12-30');
  assert.deepEqual(
    plan.videos.map(({ day }) => day),
    ['2026-12-30', '2027-01-01', '2027-01-03'],
  );
  plan.videos[0].title = `पहाड़ों में रात, आठ बजे; सब बंद ${'और '.repeat(20)}`;
  plan.videos[1].title = '=HYPERLINK("https://bad.example")';
  const ics = tab.buildWeekIcs(plan, new Date('2026-12-22T00:00:00Z'));
  const lines = ics.split('\r\n');
  assert.ok(
    lines.every((line) => Buffer.byteLength(line) <= 75),
    'Calendar apps reject longer lines',
  );
  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('SUMMARY:पहाड़ों में रात\\, आठ बजे\\; सब बंद'));
  assert.ok(unfolded.includes('DTSTART;VALUE=DATE:20270101'));
  assert.ok(unfolded.includes('DTEND;VALUE=DATE:20270102'));
  assert.equal(unfolded.match(/BEGIN:VEVENT/g).length, 3);
  assert.ok(
    tab.buildWeekCsv(plan).includes(`"'=HYPERLINK(""https://bad.example"")"`),
    'A title must not run as a spreadsheet formula',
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
  tab.toggleSavedIdea(idea(1));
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
    ['hooklab_creator_profile', 'hooklab_saved_ideas'],
    'Only known, valid parts are loaded',
  );
  assert.equal(tab.restoreBackup(usable), true);
  const reloaded = await openTab();
  assert.equal(reloaded.profileStore.get().niche, 'Budget trips');
  assert.equal(reloaded.savedIdeasStore.get()[0].title, 'Idea 1');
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
  'Days, tabs, stored data, results, weekly plan, calendar and backup tests passed.',
);
