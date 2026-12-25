// Results in an account: the database's own rules, tried by one person against
// another, and the code that stores, imports and copies. It all runs against
// the stand-in for Supabase; nothing leaves this computer.
import assert from 'node:assert/strict';

import { build } from 'esbuild';

import { actAs, startSupabase } from './supabase-local.mjs';

const supabase = await startSupabase();
const { db } = supabase;
const asha = await supabase.addUser('asha@example.com', 'password123', 'Asha');
const ravi = await supabase.addUser('ravi@example.com', 'password123', 'Ravi');

// Requests that are meant to fail are not worth a line each.
console.warn = () => {};

const as = (user) => (sql, values) =>
  actAs(db, user, (tx) => tx.query(sql, values));
const [byAsha, byRavi] = [as(asha), as(ravi)];
const refused = (promise, code, label) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `${label}: ${error.message}`);
    return true;
  });
const wrongValue = '23514';
const noSuchRow = '23503';
const tooBig = '22003';

// --- What the database refuses ----------------------------------------------------
const video = (by, id, extra = {}) => {
  const row = {
    client_id: id,
    title: 'Jaipur by bus',
    platform: 'TikTok',
    posted_on: '2026-12-01',
    ...extra,
  };
  const names = Object.keys(row);
  return by(
    `insert into posted_videos (${names.join(', ')})
     values (${names.map((_, index) => `$${index + 1}`).join(', ')})`,
    Object.values(row),
  );
};
const count = (by, id, extra = { views: 900 }, day = '2026-12-08') => {
  const names = Object.keys(extra);
  return by(
    `insert into metric_snapshots (video_id, measured_on, ${names.join(', ')})
     values ($1, $2, ${names.map((_, index) => `$${index + 3}`).join(', ')})`,
    [id, day, ...Object.values(extra)],
  );
};
{
  const make = async (by) => {
    const project = (
      await by(
        `insert into projects (title, platform) values ('Trip', 'TikTok') returning id`,
      )
    ).rows[0].id;
    const script = (
      await by(
        `insert into scripts (title, platform, language) values ('Trip', 'TikTok', 'English') returning id`,
      )
    ).rows[0].id;
    await by(
      `insert into calendar_entries (title, client_id) values ('Trip', 'planned-1')`,
    );
    return { project, script };
  };
  const hers = await make(byAsha);
  const his = await make(byRavi);
  await video(byAsha, 'v1', {
    project_id: hers.project,
    script_id: hers.script,
    calendar_entry_id: 'planned-1',
  });
  await count(byAsha, 'v1');

  // A stolen id leads nowhere, whichever link it is put in.
  await byRavi(
    `insert into calendar_entries (title, client_id) values ('Mine', 'only-his')`,
  );
  for (const [link, id] of [
    ['project_id', his.project],
    ['script_id', his.script],
    ['calendar_entry_id', 'only-his'],
  ]) {
    await refused(video(byAsha, 'x', { [link]: id }), noSuchRow, link);
    await refused(
      byAsha(`update posted_videos set ${link} = $1`, [id]),
      noSuchRow,
      `changed ${link}`,
    );
  }
  await refused(count(byRavi, 'v1'), noSuchRow, 'Numbers for her video');
  await refused(count(byAsha, 'nothing'), noSuchRow, 'Numbers for no video');
  await refused(
    byAsha(`update posted_videos set user_id = $1`, [ravi]),
    '42501',
    'Giving a video away',
  );

  // The same id in two accounts is two videos.
  await video(byRavi, 'v1', { title: 'His own' });
  await count(byRavi, 'v1', { views: 5 });
  const both = await byAsha(
    `select v.title, m.views from posted_videos v join metric_snapshots m on m.video_id = v.client_id`,
  );
  assert.deepEqual(both.rows, [{ title: 'Jaipur by bus', views: 900 }]);

  for (const [label, extra] of [
    ['no title', { title: '  ' }],
    ['long title', { title: 'x'.repeat(201) }],
    ['unknown platform', { platform: 'MySpace' }],
    ['a day long ago', { posted_on: '1999-01-01' }],
    ['a script as address', { url: 'javascript:alert(1)' }],
    ['a space in the address', { url: 'https://a.b/ c' }],
    ['long hook', { hook: 'x'.repeat(401) }],
    ['unknown purpose', { purpose: 'fame' }],
    ['no length', { seconds: 0 }],
    ['unknown verdict', { verdict: 'viral' }],
  ]) {
    await refused(video(byAsha, 'bad', extra), wrongValue, label);
  }
  for (const [label, extra] of [
    ['less than nothing', { views: -1 }],
    ['too many', { likes: 1_000_000_000_001 }],
    ['watched too much', { watched_percent: 1001 }],
    ['watched too long', { watch_seconds: 43_201 }],
    ['unknown source', { views: 1, source: 'guess' }],
    ['no number at all', { views: null }],
  ]) {
    await refused(count(byAsha, 'v1', extra, '2026-12-09'), wrongValue, label);
  }
  await refused(
    count(byAsha, 'v1', { followers: 3_000_000_000 }, '2026-12-09'),
    tooBig,
    'more people than there are',
  );
  await count(byAsha, 'v1', { followers: -12 }, '2026-12-09');
  await refused(count(byAsha, 'v1'), '23505', 'The same day twice');

  // What it came from can go; the video and its numbers stay.
  await byAsha('delete from projects');
  await byAsha('delete from scripts');
  await byAsha('delete from calendar_entries');
  const { rows } = await byAsha(
    'select project_id, script_id, calendar_entry_id, user_id from posted_videos',
  );
  assert.deepEqual(rows, [
    {
      project_id: null,
      script_id: null,
      calendar_entry_id: null,
      user_id: asha,
    },
  ]);
  // The video goes, and its numbers with it. Nobody else's do.
  await byAsha('delete from posted_videos');
  const left = async (by) =>
    (await by('select count(*)::int as n from metric_snapshots')).rows[0].n;
  assert.deepEqual([await left(byAsha), await left(byRavi)], [0, 1]);
  await byRavi('delete from posted_videos');

  await db.query(
    `insert into posted_videos (user_id, title, platform, posted_on)
     select $1, 'v', 'TikTok', '2026-12-01' from generate_series(1, 3000)`,
    [ravi],
  );
  await assert.rejects(video(byRavi, 'one-more'), /limit|full|many/i);
  await video(byAsha, 'hers', {});
  await byAsha('delete from posted_videos');
  await db.query('delete from posted_videos where user_id = $1', [ravi]);
}

// --- The app's own code ----------------------------------------------------------------
const storage = new Map();
const localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem(key, value) {
    storage.set(key, String(value));
    this[key] = true;
  },
  removeItem(key) {
    storage.delete(key);
    delete this[key];
  },
};
globalThis.localStorage = localStorage;
globalThis.window = Object.assign(new EventTarget(), {
  localStorage,
  location: { origin: 'https://hooklab.test' },
});
const { outputFiles } = await build({
  stdin: {
    contents: [
      'lib/accountScope',
      'services/accountExport',
      'services/authService',
      'services/calendarService',
      'services/profileService',
      'services/projectService',
      'services/resultsService',
      'services/scriptService',
      'utils/browserResults',
      'utils/guestImport',
      'utils/guestScripts',
      'utils/planEntries',
      'utils/results',
      'utils/resultsFile',
      'utils/scripts',
      'utils/wins',
      'utils/workspace',
    ]
      .map((file) => `export * from './src/${file}.ts';`)
      .join('\n'),
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  platform: 'browser',
  format: 'esm',
  write: false,
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env': JSON.stringify({
      DEV: false,
      VITE_SUPABASE_URL: supabase.url,
      VITE_SUPABASE_PUBLISHABLE_KEY: supabase.key,
    }),
  },
  logLevel: 'error',
});
const app = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`
);
const become = async (id, email) => {
  await app.signIn(email, 'password123');
  app.setAccountId(id);
};
const failsAs = (promise, problem) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.name, 'CloudError', error.stack);
    assert.equal(error.problem, problem);
    return true;
  });
const day = (date, numbers, source = 'typed') => ({
  ...app.noNumbers,
  day: date,
  source,
  ...numbers,
});
const make = (id, fields = {}) =>
  app.newVideo({
    id,
    title: `Video ${id}`,
    platform: 'TikTok',
    day: '2026-12-01',
    createdAt: 1_796_000_000_000,
    ...fields,
  });
const { cloudResults } = app;
const listed = async () => app.newestFirst(await cloudResults.list());
const scriptContent = (title) =>
  app.contentOf(
    app.parseScript({
      id: 'x',
      clientId: 'x',
      title,
      platform: 'TikTok',
      language: 'English',
      seconds: 30,
      brief: { idea: title, hook: 'Open' },
      scenes: [{ id: 'scene-1', part: 'opening', spoken: 'Open' }],
    }),
  );

await become(asha, 'asha@example.com');

// --- Everything comes back as it went in, and every change can be taken back ----------------
{
  assert.equal(
    (await app.loadPreferences(asha)).saveResults,
    null,
    'Nobody has agreed before being asked',
  );
  const project = await app.createProject({
    title: 'Trip',
    description: '',
    platform: 'TikTok',
    contentType: 'vlog',
    originalIdea: '',
    notes: '',
  });
  const full = make('full', {
    url: 'https://www.tiktok.com/@a/video/1',
    hook: 'My “actual” bill',
    framework: 'BOLD CLAIM',
    purpose: 'reach',
    seconds: 42,
    verdict: 'worked',
    projectId: project.id,
    numbers: [
      day('2026-12-02', { views: 0, likes: null, followers: -3 }),
      day('2026-12-08', { views: 9_000_000_000, watchedPercent: 71.5 }, 'file'),
    ],
  });
  await cloudResults.apply({ put: [full] });
  assert.deepEqual(await cloudResults.list(), [full], 'Zero is not missing');

  const steps = [
    { edit: [{ id: 'full', fields: { title: 'New', verdict: null } }] },
    {
      numbers: [{ videoId: 'full', numbers: day('2026-12-08', { views: 7 }) }],
    },
    {
      numbers: [{ videoId: 'full', numbers: day('2026-12-20', { saves: 1 }) }],
    },
    { dropNumbers: [{ videoId: 'full', day: '2026-12-02' }] },
    { put: [make('second'), { ...full, title: 'Replaced' }] },
    { remove: ['full'] },
  ];
  for (const change of steps) {
    const before = await listed();
    const back = app.undoOf(before, change);
    await cloudResults.apply(change);
    const after = await listed();
    assert.deepEqual(
      after,
      app.newestFirst(app.applyChange(before, change)),
      `The account does what the screen shows: ${JSON.stringify(change)}`,
    );
    await cloudResults.apply(change);
    assert.deepEqual(await listed(), after, 'Twice is once');
    await cloudResults.apply(back);
    assert.deepEqual(await listed(), before, 'Undone');
  }

  // Undo of a delete, when the project went in between.
  await cloudResults.apply({ remove: ['full'] });
  await app.deleteProject(project.id);
  await cloudResults.apply({ put: [full] });
  assert.deepEqual(await cloudResults.list(), [{ ...full, projectId: null }]);
  await failsAs(
    cloudResults.apply({ edit: [{ id: 'gone', fields: { title: 'x' } }] }),
    'missing',
  );
}

// --- A file: the connection goes in the middle, and it is imported once more -------------------
{
  const table = {
    rows: [
      ['Title', 'Date', 'Link', 'Views'],
      ['One', '2026-12-03', 'https://www.tiktok.com/@a/video/2', '1,200'],
      ['Two', '2026-12-04', 'https://www.tiktok.com/@a/video/3', '12.3K'],
      ['Changed', '2026-12-01', 'https://www.tiktok.com/@a/video/1', '50'],
    ],
    lines: [1, 2, 3, 4],
  };
  const settings = {
    columns: app.guessColumns(table.rows),
    order: null,
    year: null,
    platform: 'TikTok',
    measured: '2026-12-22',
  };
  const plan = async () =>
    app.outcomeOf(
      app.planImport(table, settings, await cloudResults.list(), '2026-12-25'),
      'update',
    );
  const first = await plan();
  assert.deepEqual([first.added, first.updated], [2, 1]);
  supabase.failing.add('metric_snapshots');
  await assert.rejects(cloudResults.apply(first.change), {
    name: 'CloudError',
  });
  supabase.failing.clear();
  // The list couldn't be read either, so the same plan is made once more.
  const blind = app.outcomeOf(
    app.planImport(
      table,
      settings,
      app.newestFirst([make('full', { title: 'Changed' })]),
      '2026-12-25',
    ),
    'update',
  );
  assert.deepEqual(
    blind.change.put.map(({ id }) => id),
    first.change.put.map(({ id }) => id),
    'The same video has the same id each time',
  );
  await cloudResults.apply((await plan()).change);
  const videos = await listed();
  assert.equal(videos.length, 3, 'No video twice');
  assert.deepEqual(
    videos.map(({ numbers }) => numbers.at(-1).views),
    [12_300, 1_200, 50],
  );
  const again = await plan();
  assert.deepEqual([again.added, again.updated, again.same], [0, 0, 3]);
  await cloudResults.apply({ remove: videos.map(({ id }) => id) });
}

// --- More than one page -----------------------------------------------------------------------
{
  const many = Array.from({ length: 1100 }, (_, index) =>
    make(`many-${String(index).padStart(4, '0')}`, {
      numbers: [day('2026-12-02', { views: index })],
    }),
  );
  await cloudResults.apply({ put: many });
  const back = await cloudResults.list();
  assert.equal(back.length, 1100);
  assert.equal(new Set(back.map(({ id }) => id)).size, 1100);
  assert.ok(
    back.every(({ id, numbers }) => numbers[0].views === Number(id.slice(5))),
  );
  await cloudResults.apply({ remove: many.map(({ id }) => id) });
  assert.deepEqual(await cloudResults.list(), []);
}

// --- A guest's results -----------------------------------------------------------------------------
const importOptions = {
  saveHistory: true,
  isStillWanted: () => true,
  onProgress: () => {},
};
{
  app.setAccountId(null);
  const script = await app.guestScripts.create({
    ...scriptContent('Guest script'),
    clientId: '7f1c2a34-0000-4000-8000-0000000000a1',
    projectId: null,
  });
  app.resultsStore.set([
    {
      id: 'old-1',
      text: 'From the old list',
      framework: 'BOLD CLAIM',
      platform: 'TikTok',
      day: '2026-12-05',
      views: 400,
      verdict: 'worked',
    },
  ]);
  app.addToBrowser([
    make('guest-1', {
      scriptId: script.id,
      numbers: [day('2026-12-08', { views: 10 })],
    }),
  ]);
  const guests = [...storage].filter(([key]) => !key.includes('copied'));

  app.setAccountId(asha);
  assert.deepEqual(app.browserResultsStore.get(), [], 'Not hers by itself');
  const work = app.findGuestWork();
  assert.equal(work.results.length, 2, 'The old list is offered as well');
  assert.match(app.describeGuestWork(work), /2 posted videos/);

  // Without a yes, nothing about results goes to the account.
  const before = supabase.requests.length;
  await app.importGuestWork(work, { ...importOptions, saveResults: false });
  assert.ok(
    !supabase.requests
      .slice(before)
      .some((line) => /posted_videos|metric_snapshots/.test(line)),
    'Results wait for an answer',
  );
  assert.deepEqual(await cloudResults.list(), []);
  const kept = app.browserResultsStore.get();
  assert.equal(kept.length, 2);
  const [own] = await app.cloudScripts.list();
  assert.equal(
    kept.find(({ id }) => id === 'guest-1').scriptId,
    own.id,
    'It points at the script as the account knows it',
  );
  assert.equal(app.findGuestWork().results.length, 0, 'Not offered again');

  // With a yes they do, once, and what she changed there stays.
  storage.delete('hooklab_guest_copied');
  await cloudResults.apply({ put: [make('guest-1', { title: 'Hers' })] });
  await app.importGuestWork(app.findGuestWork(), {
    ...importOptions,
    saveResults: true,
  });
  const there = await listed();
  assert.deepEqual(there.map(({ title }) => title).sort(), [
    'From the old list',
    'Hers',
  ]);
  assert.deepEqual(
    [...storage].filter(
      ([key]) => !key.includes('copied') && !key.includes('_account_'),
    ),
    guests,
    'The guest’s copy is never touched',
  );
}

// --- The export, the next person, and nobody ---------------------------------------------------------
{
  const file = JSON.parse(await app.buildAccountExport(asha, 'a@example.com'));
  assert.equal(file.results.length, 2);
  assert.ok(file.results.some(({ numbers }) => numbers[0]?.views === 400));

  app.rememberWins(
    Array.from({ length: 5 }, (_, index) =>
      make(`w${index}`, { hook: 'Hers alone', verdict: 'worked' }),
    ),
  );
  assert.ok(app.winsStore.get().hooks.length > 0);

  await app.signOut();
  await become(ravi, 'ravi@example.com');
  assert.deepEqual(await cloudResults.list(), []);
  assert.deepEqual(app.browserResultsStore.get(), []);
  assert.deepEqual(app.winsStore.get().hooks, [], 'Her winners stay hers');
  assert.equal((await app.loadPreferences(ravi)).saveResults, null);
  await cloudResults.apply({ remove: ['guest-1', 'result:old-1'] });
  await failsAs(
    cloudResults.apply({ edit: [{ id: 'guest-1', fields: { title: 'x' } }] }),
    'missing',
  );
  const { rows } = await db.query(
    'select count(*)::int as n from posted_videos where user_id = $1',
    [asha],
  );
  assert.equal(rows[0].n, 2, 'He can neither change nor delete hers');

  await app.signOut();
  await assert.rejects(cloudResults.list(), { name: 'CloudError' });
}

await supabase.close();
console.log('Results stay with their owner, in the database and in the app.');
