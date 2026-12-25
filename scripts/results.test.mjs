// Posted videos and their numbers without a browser: changing and taking back,
// files from spreadsheets, what may be claimed, and the weekly review.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { build } from 'esbuild';

process.env.TZ = 'Asia/Kolkata';
const storage = new Map();
let storageFull = false;
const localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => {
    if (storageFull) throw new Error('QuotaExceededError');
    storage.set(key, String(value));
  },
  removeItem: (key) => storage.delete(key),
};
globalThis.localStorage = localStorage;
globalThis.window = Object.assign(new EventTarget(), { localStorage });

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/utils/results.ts';
      export * from './src/utils/csv.ts';
      export * as file from './src/utils/resultsFile.ts';
      export * as insights from './src/utils/insights.ts';
      export * from './src/utils/weeklyReview.ts';
      export * from './src/utils/browserResults.ts';
      export * from './src/utils/wins.ts';
      export * from './src/types/results.ts';
      export { addDays } from './src/utils/dates.ts';
      export { newEntry } from './src/utils/planEntries.ts';
      export { resultsStore } from './src/utils/workspace.ts';
      export { buildBackup, readBackup, restoreBackup } from './src/utils/backup.ts';
      export { CloudError } from './src/services/cloud.ts';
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
const app = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);
const { file, insights } = app;

const today = '2026-12-25';
const day = (views, on, more = {}) => ({
  ...app.noNumbers,
  views,
  day: on,
  source: 'typed',
  ...more,
});
/** A video with views counted `after` days. */
const video = (id, views, { on = '2026-12-01', after = 7, ...more } = {}) =>
  app.newVideo({
    id,
    title: `Video ${id}`,
    platform: 'TikTok',
    day: on,
    createdAt: 1,
    numbers: views === null ? [] : [day(views, app.addDays(on, after))],
    ...more,
  });
const ids = (videos) => videos.map(({ id }) => id);

// --- Reading what is stored ---------------------------------------------------------
{
  const clean = app.parseVideo({
    id: 'a',
    title: '  A  ',
    platform: 'TikTok',
    day: '2026-12-01',
    url: 'javascript:alert(1)',
    seconds: 0,
    verdict: 'viral',
    numbers: [
      { day: '2026-12-09', views: 10.4, likes: -1, watchSeconds: 7.26 },
      { day: '2026-12-08', views: 5 },
      { day: '2026-12-08', views: 6 },
      { day: 'soon', views: 5 },
      { day: '2026-12-10' },
    ],
  });
  assert.equal(clean.url, '', 'Only a web address becomes a link');
  assert.deepEqual(
    [clean.title, clean.seconds, clean.verdict],
    ['A', null, null],
  );
  assert.deepEqual(
    clean.numbers.map((item) => [item.day, item.views, item.likes]),
    [
      ['2026-12-08', 6, null],
      ['2026-12-09', 10, null],
    ],
    'One per day, in order, and a day without numbers is no day',
  );
  assert.equal(clean.numbers[1].watchSeconds, 7.3);
  for (const wrong of [
    null,
    {},
    { title: 'A', platform: 'Orkut', day: '2026-12-01' },
    { title: 'A', platform: 'TikTok', day: '2026-02-31' },
    { title: ' ', platform: 'TikTok', day: '2026-12-01' },
  ]) {
    assert.equal(app.parseVideo(wrong), null);
  }
  assert.equal(app.cleanUrl('youtu.be/abc'), 'https://youtu.be/abc');
  assert.equal(app.cleanUrl('no address'), '');
  assert.equal(app.cleanUrl(`https://a.example/${'x'.repeat(600)}`), '');
}

// --- Every change can be taken back ---------------------------------------------------
{
  const before = [
    video('a', 10),
    video('b', 20, { title: 'Old' }),
    video('c', 30),
  ];
  const sorted = (videos) =>
    [...videos].sort((x, y) => x.id.localeCompare(y.id));
  const changes = [
    { put: [video('new', 1)] },
    { put: [video('b', 99, { title: 'Other' })] },
    { edit: [{ id: 'b', fields: { title: 'New', verdict: 'worked' } }] },
    { numbers: [{ videoId: 'a', numbers: day(11, '2026-12-08') }] },
    { numbers: [{ videoId: 'a', numbers: day(12, '2026-12-20') }] },
    { dropNumbers: [{ videoId: 'c', day: '2026-12-08' }] },
    { remove: ['a', 'c'] },
    {
      put: [video('new', 1)],
      numbers: [{ videoId: 'a', numbers: day(5, '2026-12-20') }],
      edit: [{ id: 'c', fields: { url: 'https://a.example/1' } }],
      remove: ['b'],
    },
  ];
  for (const change of changes) {
    const back = app.undoOf(before, change);
    const after = app.applyChange(before, change);
    assert.notDeepEqual(sorted(after), before);
    assert.deepEqual(sorted(app.applyChange(after, back)), before);
    assert.deepEqual(
      sorted(app.applyChange(after, change)),
      sorted(after),
      'Doing it twice changes nothing more',
    );
  }
  assert.deepEqual(
    app.applyChange(before, {
      numbers: [{ videoId: 'gone', numbers: day(1, '2026-12-08') }],
      edit: [{ id: 'gone', fields: { title: 'X' } }],
    }),
    before,
    'A video that is gone does not come back by half',
  );
}

// --- The same video under other addresses -------------------------------------------------
{
  const same = [
    [
      'https://www.youtube.com/watch?v=abcdefghijk&t=3',
      'https://youtu.be/abcdefghijk?si=x',
      'https://m.youtube.com/shorts/abcdefghijk/',
    ],
    [
      'https://www.instagram.com/reel/AbC_1/?igsh=1',
      'https://instagram.com/someone/reel/AbC_1',
      'instagram.com/p/AbC_1',
    ],
    [
      'https://www.tiktok.com/@a/video/73001?lang=en',
      'https://m.tiktok.com/@b/video/73001',
    ],
  ];
  for (const urls of same) {
    assert.equal(new Set(urls.map(app.urlKey)).size, 1, urls[0]);
  }
  assert.notEqual(
    app.urlKey('https://www.instagram.com/reel/AbC_1/'),
    app.urlKey('https://www.instagram.com/reel/abc_1/'),
    'Letters in a code are not all the same',
  );
  const list = [
    video('one', 1, { title: 'My  Bill!', url: 'https://youtu.be/one' }),
    video('two', 1, { title: 'Bus' }),
  ];
  const index = app.indexVideos(list);
  const find = (more) =>
    index.find({
      title: '',
      platform: 'TikTok',
      day: '2026-12-01',
      url: '',
      ...more,
    })?.id;
  assert.equal(find({ url: 'https://youtube.com/shorts/one' }), 'one');
  assert.equal(find({ title: 'my bill' }), 'one');
  assert.equal(find({ title: 'BUS', url: 'https://youtu.be/two' }), 'two');
  assert.equal(
    find({ title: 'my bill', url: 'https://youtu.be/other' }),
    undefined,
    'Another address is another video, even with the same title',
  );
  assert.equal(find({ title: 'Bus', platform: 'YouTube Shorts' }), undefined);
  assert.equal(find({ title: 'Bus', day: '2026-12-02' }), undefined);
}

// --- Tables in every shape spreadsheets make --------------------------------------------------
{
  const rows = (text) => app.parseTable(text).rows;
  assert.deepEqual(rows('a,b\r\n"x, ""y""\nz",2\r\n'), [
    ['a', 'b'],
    ['x, "y"\nz', '2'],
  ]);
  assert.deepEqual(rows('a;b\n1,5;2'), [
    ['a', 'b'],
    ['1,5', '2'],
  ]);
  assert.deepEqual(rows('sep=|\na|b\n1|2'), [
    ['a', 'b'],
    ['1', '2'],
  ]);
  assert.deepEqual(rows('\uFEFFa\tb\n1'), [
    ['a', 'b'],
    ['1', ''],
  ]);
  assert.deepEqual(app.parseTable('a,b\n\n1,2\n,\n3,4').lines, [1, 3, 5]);
  const problem = (text) => app.parseTable(text).problem;
  assert.match(problem(''), /empty/);
  assert.match(problem('a,b'), /no rows/);
  assert.match(problem('a\nb'), /only one column/);
  assert.match(problem('a,b\n"x,2\n3,4'), /never closed/);
  assert.match(problem(`a,b\n${'1,2\n'.repeat(1001)}`), /more than 1000 rows/);
  assert.equal(rows(`a,b\n${'1,2\n'.repeat(1000)}`).length, 1001);
  assert.match(problem(`${'a,'.repeat(90)}\n${'1,'.repeat(90)}`), /91 columns/);

  const read = (bytes, name = 'table.csv') =>
    app.readTable(new File([bytes], name));
  assert.match((await read(new Uint8Array(2_000_001))).problem, /over 2 MB/);
  const zip = Uint8Array.from([0x50, 0x4b, 3, 4, 0, 0]);
  assert.match((await read(zip, 'a.zip')).problem, /zip file/);
  assert.match((await read(zip, 'a.xlsx')).problem, /Excel file/);
  const wide = Buffer.concat([
    Buffer.from([0xff, 0xfe]),
    Buffer.from('a\tb\nकसोल\t2', 'utf16le'),
  ]);
  assert.equal((await read(wide)).rows[1][0], 'कसोल');
  assert.equal(
    (await read(Buffer.from('a,b\ncaf\xe9,2', 'latin1'))).rows[1][0],
    'café',
  );
  assert.match((await read(Buffer.from('a\0b,c'))).problem, /isn't a table/);
}

// --- Numbers as people and platforms write them ------------------------------------------------
{
  const read = (cell, metric = 'views') => file.readNumber(cell, metric);
  for (const [cell, value] of [
    ['1,234', 1234],
    ['1.234', 1234],
    ['1 234', 1234],
    ['1\u00a0234\u00a0567', 1234567],
    ["1'234", 1234],
    ['1,23,456', 123456],
    ['1,234,567', 1234567],
    ['1.234.567', 1234567],
    ['1,234.0', 1234],
    ['12.3K', 12300],
    ['12,3K', 12300],
    ['1.2M', 1200000],
    ['1.234M', 1234000],
    ['1,234K', 1234000],
    ['3 lakh', 300000],
    ['1.5L', 150000],
    ['0', 0],
    ['+7', 7],
    ['1234.0', 1234],
    ['', null],
    ['-', null],
    ['–', null],
    ['N/A', null],
    ['1,2', undefined],
    ['12.5', undefined],
    ['12,34', undefined],
    ['1,2,3', undefined],
    ['1.234,5.6', undefined],
    ['twelve', undefined],
    ['12 people', undefined],
    ['=1+1', undefined],
    ['1e5', undefined],
  ]) {
    assert.equal(read(cell), value, `views "${cell}"`);
  }
  assert.equal(read('-4', 'followers'), -4);
  assert.equal(read("'-4", 'followers'), -4, 'As this app writes it');
  for (const [cell, value] of [
    ['1,2', 1.2],
    ['71.42%', 71.4],
    ['71,4 %', 71.4],
    ['71.425', 71.4],
    ['105', 105],
  ]) {
    assert.equal(read(cell, 'watchedPercent'), value, `percent "${cell}"`);
  }
  for (const [cell, value] of [
    ['0:23', 23],
    ['0:00:23', 23],
    ['1:02:03', 3723],
    ['23', 23],
    ['23.4', 23.4],
    ['23s', 23],
    ['1m 5s', 65],
    ['2 min', 120],
    ['a while', undefined],
  ]) {
    assert.equal(read(cell, 'watchSeconds'), value, `seconds "${cell}"`);
  }
}

// --- Days as people and platforms write them --------------------------------------------------
{
  const read = (cell, order = null, year = null) => {
    const answer = file.readDay(cell, { order, year }, today);
    return answer && ('day' in answer ? answer.day : answer.ask);
  };
  for (const [cell, expected] of [
    ['2026-12-03', '2026-12-03'],
    ['2026/12/3', '2026-12-03'],
    ['2026-12-03 18:30:00', '2026-12-03'],
    ['20261203', '2026-12-03'],
    ['Dec 3, 2026', '2026-12-03'],
    ['December 3, 2026, 6:30 PM', '2026-12-03'],
    ['3 Dec 2026', '2026-12-03'],
    ['3rd December 2026', '2026-12-03'],
    ['3-Dec-26', '2026-12-03'],
    ['Thu, 3 Dec 2026 10:00', '2026-12-03'],
    ['12/12/2026', '2026-12-12'],
    // Half past eight in the evening in London is the next day in India.
    ['2026-12-03T20:30:00Z', '2026-12-04'],
    ['2026-12-03T20:30:00', '2026-12-03'],
    ['12/03/2026', 'order'],
    ['3.12.26', 'order'],
    ['December 3', 'year'],
    ['31/02/2026', null],
    ['2026-02-31', null],
    ['Lifetime', null],
    ['12345', null],
    ['', null],
  ]) {
    const order = cell === '31/02/2026' ? 'dmy' : null;
    assert.equal(read(cell, order), expected, `day "${cell}"`);
  }
  assert.equal(read('12/03/2026 06:30', 'mdy'), '2026-12-03');
  assert.equal(read('12/03/2026', 'dmy'), '2026-03-12');
  assert.equal(read('December 3', null, 2026), '2026-12-03');
  assert.equal(
    read('December 30', null, 2026),
    '2025-12-30',
    'A day still to come was in the year before',
  );
  assert.equal(file.findDayOrder(['03/04/2026', '13/04/2026']), 'dmy');
  assert.equal(file.findDayOrder(['03/04/2026', '04/13/2026']), 'mdy');
  assert.equal(file.findDayOrder(['03/04/2026', '05/06/2026']), null);
  assert.equal(
    file.findDayOrder(['13/04/2026', '04/13/2026']),
    null,
    'When both are used, no order is right for all',
  );
}

// --- Files the way platforms write them (examples written for this test) ------------------------
const example = async (name) => {
  const bytes = await readFile(
    new URL(`./fixtures/results/example-${name}.csv`, import.meta.url),
  );
  const table = await app.readTable(new File([bytes], `${name}.csv`));
  assert.ok(table.rows, table.problem);
  return table;
};
const settingsFor = (table, more = {}) => {
  const columns = file.guessColumns(table.rows);
  const at = columns.indexOf('day');
  return {
    columns,
    order: file.findDayOrder(table.rows.slice(1).map((row) => row[at])),
    year: null,
    platform: file.guessPlatform(table.rows),
    measured: '2026-12-20',
    ...more,
  };
};
{
  const table = await example('youtube-studio');
  const settings = settingsFor(table);
  assert.equal(settings.platform, 'YouTube Shorts');
  const named = Object.fromEntries(
    table.rows[0].map((name, index) => [name, settings.columns[index]]),
  );
  assert.deepEqual(named, {
    Content: 'url',
    'Video title': 'title',
    'Video publish time': 'day',
    Duration: 'seconds',
    'Average percentage viewed (%)': 'watchedPercent',
    Shares: 'shares',
    'Comments added': 'comments',
    Likes: 'likes',
    Subscribers: 'followers',
    Views: 'views',
    'Watch time (hours)': null,
    'Average view duration': 'watchSeconds',
    Impressions: null,
  });
  const plan = file.planImport(table, settings, [], today);
  assert.deepEqual(plan.asks, { order: false, year: false, platform: false });
  assert.match(plan.rows[0].problems[0], /total, not a video/);
  const [first, , third] = plan.rows.slice(1).map((row) => row.video);
  assert.equal(first.title, 'Example: one night in Kasol, the real bill');
  assert.equal(first.url, 'https://www.youtube.com/watch?v=exAmple0001');
  assert.deepEqual([first.day, first.seconds], ['2026-12-03', 34]);
  assert.deepEqual(first.numbers, [
    {
      day: '2026-12-20',
      source: 'file',
      views: 14200,
      likes: 980,
      comments: 31,
      shares: 40,
      saves: null,
      followers: 21,
      watchSeconds: 24,
      watchedPercent: 71.4,
    },
  ]);
  assert.equal(third.title, 'Example: "cheap" hostel, three checks');
  assert.deepEqual(
    [third.numbers[0].followers, third.numbers[0].watchSeconds],
    [-4, null],
    'People can leave, and an empty cell is not zero',
  );

  // Saving, then the same file once more, then a later one.
  const outcome = file.outcomeOf(plan, 'update');
  assert.deepEqual(
    [outcome.added, outcome.updated, outcome.same, outcome.leftOut],
    [3, 0, 0, 1],
  );
  const saved = app.applyChange([], outcome.change);
  const again = file.outcomeOf(
    file.planImport(table, settings, saved, today),
    'update',
  );
  assert.deepEqual([again.added, again.updated, again.same], [0, 0, 3]);
  assert.deepEqual(again.change, {}, 'The same file again changes nothing');
  const later = file.planImport(
    table,
    { ...settings, measured: '2026-12-24' },
    saved,
    today,
  );
  const update = file.outcomeOf(later, 'update');
  assert.deepEqual([update.added, update.updated], [0, 3]);
  const skipped = file.outcomeOf(later, 'skip');
  assert.deepEqual([skipped.updated, skipped.same], [0, 3]);
  assert.deepEqual(skipped.change, {});
  assert.equal(app.applyChange(saved, update.change)[0].numbers.length, 2);
}
{
  const table = await example('instagram');
  const settings = settingsFor(table);
  assert.equal(settings.platform, 'Instagram Reels');
  assert.equal(settings.order, null, '12/03, 12/09 and 12/11 prove nothing');
  assert.equal(settings.columns[table.rows[0].indexOf('Date')], null);
  const asked = file.planImport(table, settings, [], today);
  assert.equal(asked.asks.order, true);
  assert.ok(asked.rows.every(({ video: found }) => found === null));
  assert.match(asked.rows[0].problems[0], /can be two different days/);
  const { rows } = file.planImport(
    table,
    { ...settings, order: 'mdy' },
    [],
    today,
  );
  assert.equal(rows[0].video.title, 'Example: step well at dawn');
  assert.equal(rows[0].video.day, '2026-12-03');
  assert.equal(rows[0].video.numbers[0].saves, 310);
  assert.equal(rows[1].video.numbers[0].followers, null);
  assert.deepEqual(rows[2].video.numbers, []);
  assert.match(rows[2].notes[0], /no numbers yet/);
}
{
  const table = await example('tiktok');
  const settings = settingsFor(table);
  assert.equal(settings.platform, 'TikTok');
  const asked = file.planImport(table, settings, [], today);
  assert.equal(asked.asks.year, true);
  const { rows } = file.planImport(
    table,
    { ...settings, year: 2026 },
    [],
    today,
  );
  assert.equal(rows[0].video.day, '2026-12-05');
  assert.equal(rows[0].video.numbers[0].views, 12300);
  assert.equal(rows[0].video.numbers[0].likes, 1100);
  assert.equal(rows[1].video.numbers[0].comments, 0, 'A zero is a zero');
  assert.equal(rows[1].video.numbers[0].shares, null);
  assert.deepEqual(rows[2].problems, ['It is the same video as row 2.']);

  // The same id each time, so a broken-off import can be done again blindly,
  // and a video keeps its place when its title and address changed here.
  const again = (videos) =>
    file.planImport(table, { ...settings, year: 2026 }, videos, today).rows[1];
  assert.equal(again([]).video.id, rows[1].video.id);
  assert.notEqual(rows[0].video.id, rows[1].video.id);
  const renamed = { ...rows[1].video, title: 'Mine now', url: '' };
  assert.equal(again([renamed]).known, renamed);
}

// --- Problems are said for each row -------------------------------------------------------------
{
  const table = app.parseTable(
    [
      'Title,Posted on,Platform,Views,Likes,Address,Numbers from,Length',
      'Fine,2026-12-01,Reels,10,1,,2026-12-08,20',
      ',2026-12-01,Reels,10,1,,,',
      'No day,,Reels,10,1,,,',
      'Odd day,yesterday,Reels,10,1,,,',
      'Tomorrow,2026-12-26,Reels,10,1,,,',
      'Too early,2026-12-10,Reels,10,1,,2026-12-09,',
      'No place,2026-12-01,,10,1,,,',
      'Odd number,2026-12-01,shorts,lots,3,not a link,,0',
      'Fine,2026-12-01,instagram,20,,,2026-12-15,',
      'Fine,2026-12-01,instagram,20,,,2026-12-15,',
    ].join('\n'),
  );
  const settings = settingsFor(table);
  const { rows, asks } = file.planImport(table, settings, [], today);
  const said = (line) => rows.find((row) => row.line === line);
  assert.equal(asks.platform, true);
  assert.deepEqual(
    [3, 4, 5, 6, 7, 8].map((line) => said(line).problems.length),
    [1, 1, 1, 1, 1, 1],
  );
  assert.match(said(5).problems[0], /"yesterday" isn't a day/);
  assert.match(said(6).problems[0], /still to come/);
  assert.match(said(7).problems[0], /before it was posted/);
  assert.equal(said(9).video.platform, 'YouTube Shorts');
  assert.equal(said(9).notes.length, 3, said(9).notes.join(' '));
  assert.equal(said(9).video.numbers[0].views, null);
  assert.equal(said(10).video.id, said(2).video.id, 'Another day of the same');
  assert.deepEqual(said(11).problems, ['It is the same video as row 10.']);
  const { change, added, leftOut } = file.outcomeOf({ rows, asks }, 'update');
  assert.deepEqual([added, leftOut], [2, 7]);
  assert.deepEqual(
    change.put[0].numbers.map((item) => item.views),
    [10, 20],
  );
}

// --- What is there already wins ---------------------------------------------------------------
{
  const mine = video('mine', null, {
    title: 'Bill',
    hook: 'My own words',
    numbers: [day(100, '2026-12-08', { saves: 7 })],
  });
  const table = app.parseTable(
    [
      'Title,Posted on,Platform,Views,Saves,Address,First line,Numbers from,Length',
      'bill,2026-12-01,TikTok,150,,https://www.tiktok.com/@a/video/1,Theirs,2026-12-08,31',
    ].join('\n'),
  );
  const plan = file.planImport(table, settingsFor(table), [mine], today);
  const { change } = file.outcomeOf(plan, 'update');
  const [after] = app.applyChange([mine], change);
  assert.equal(after.id, 'mine');
  assert.equal(after.hook, 'My own words');
  assert.deepEqual(
    [after.url, after.seconds],
    ['https://www.tiktok.com/@a/video/1', 31],
  );
  assert.deepEqual(
    [after.numbers[0].views, after.numbers[0].saves],
    [150, 7],
    'An empty cell does not wipe a known number',
  );
  assert.deepEqual(
    app.applyChange([after], app.undoOf([mine], change)),
    [mine],
    'An import can be taken back',
  );
}

// --- Out to a file and back ---------------------------------------------------------------------
{
  const list = [
    video('a', 10, {
      title: '=HYPERLINK("https://bad.example","x")',
      hook: '+91 is not a formula, "really"',
      framework: 'QUESTION HOOK',
      purpose: 'trust',
      verdict: 'flopped',
      seconds: 31,
      url: 'https://www.tiktok.com/@a/video/1',
      numbers: [
        day(10, '2026-12-08', { followers: -3, watchedPercent: 71.5 }),
        day(20, '2026-12-20'),
      ],
    }),
    video('b', null, { title: '@home', platform: 'Instagram Reels' }),
  ];
  const csv = file.buildResultsCsv(list);
  for (const cell of csv.split(/,(?=")|\n/)) {
    assert.doesNotMatch(cell, /^"?[=+@]/, 'No cell a spreadsheet would run');
  }
  const table = app.parseTable(csv);
  const settings = settingsFor(table);
  assert.ok(settings.columns.every(Boolean), 'It knows its own headings');
  const { change } = file.outcomeOf(
    file.planImport(table, settings, [], today),
    'update',
  );
  const back = app.applyChange([], change);
  const plain = ({ id: _, createdAt: __, numbers, ...rest }) => ({
    ...rest,
    numbers: numbers.map(({ source: ___, ...item }) => item),
  });
  assert.deepEqual(back.map(plain), list.map(plain));
  const again = file.planImport(table, settings, list, today);
  assert.deepEqual(file.outcomeOf(again, 'update').change, {});
}

// --- A thousand rows next to three thousand videos --------------------------------------------------
{
  const many = Array.from({ length: 3000 }, (_, index) =>
    video(`m${index}`, index, {
      title: `Many ${index}`,
      url: `https://www.tiktok.com/@a/video/${index}`,
    }),
  );
  const table = app.parseTable(
    `Title,Posted on,Video link,Views\n${many
      .slice(0, 1000)
      .map((item) => `${item.title},${item.day},${item.url},5`)
      .join('\n')}`,
  );
  const started = performance.now();
  const plan = file.planImport(table, settingsFor(table), many, today);
  assert.equal(file.outcomeOf(plan, 'update').updated, 1000);
  insights.outcomesOf([...many]);
  assert.ok(performance.now() - started < 2500, 'Fast enough to wait for');
}

// --- Same age, enough of them, and nothing made up ----------------------------------------------------
{
  const { compareViews, enough, numbersAt, valueAt, median } = insights;
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);

  const many = video('v', null, {
    numbers: [
      day(1, '2026-12-01'),
      day(5, '2026-12-05'),
      day(6, '2026-12-06'),
      day(9, '2026-12-09'),
      day(16, '2026-12-16'),
    ],
  });
  assert.equal(numbersAt(many, 'early'), null, 'Day 0 and day 4 are not day 2');
  assert.equal(valueAt(many, 'week', 'views'), 9, 'The day closest to day 7');
  assert.equal(valueAt(many, 'month', 'views'), null);
  assert.equal(valueAt(many, 'week', 'likes'), null);

  const others = [100, 200, 300, 400].map((views, index) =>
    video(`o${index}`, views),
  );
  const good = video('good', 1000);
  assert.equal(enough, 4);
  assert.equal(
    compareViews(good, [good, ...others.slice(1)]),
    null,
    'Three others are too few',
  );
  assert.deepEqual(compareViews(good, [good, ...others]), {
    age: 'week',
    days: 7,
    views: 1000,
    usual: 250,
    others: 4,
    times: 4,
  });
  // A year-old video, another platform and one without views don't count.
  const strangers = [
    video('old', 90000, { on: '2025-01-01', after: 300 }),
    video('reel', 90000, { platform: 'Instagram Reels' }),
    video('none', null),
  ];
  assert.equal(compareViews(good, [good, ...others, ...strangers]).usual, 250);

  const list = [good, ...others, ...strangers];
  const outcomes = insights.outcomesOf(list);
  assert.equal(outcomes.get('good').verdict, 'worked');
  assert.equal(outcomes.get('o0').verdict, 'flopped');
  assert.equal(outcomes.has('none'), false);
  const said = insights.outcomesOf([
    { ...good, verdict: 'flopped' },
    ...others,
  ]);
  assert.equal(said.get('good').verdict, 'flopped', 'The creator knows better');
}

// --- Groups and periods ------------------------------------------------------------------------------
{
  const styled = (id, views, framework, more) =>
    video(id, views, { framework, ...more });
  const list = [
    ...[10, 20, 30, 40].map((v) => styled(`q${v}`, v, 'QUESTION HOOK')),
    ...[1, 2, 3].map((v) => styled(`b${v}`, v, 'BOLD CLAIM')),
    styled('x', 5, ''),
    styled('n', null, 'QUESTION HOOK'),
  ];
  const result = insights.compareGroups(list, {
    dimension: 'framework',
    metric: 'views',
    age: 'week',
  });
  assert.deepEqual(
    result.groups.map((group) => [
      group.label,
      group.median,
      group.videos.length,
    ]),
    [
      ['Question hook', 25, 4],
      ['Bold claim', null, 3],
    ],
    'Three videos are shown, with nothing said about them',
  );
  assert.deepEqual(ids(result.unknownGroup), ['x']);
  assert.deepEqual(ids(result.noNumber), ['n']);

  const lengths = insights.compareGroups(
    [15, 16, 60, 61].map((seconds) => video(`s${seconds}`, 1, { seconds })),
    { dimension: 'length', metric: 'views', age: 'week' },
  );
  assert.deepEqual(
    lengths.groups.map(({ label }) => label),
    ['Up to 15 s', '16 to 30 s', '46 to 60 s', 'Over a minute'],
  );
  assert.equal(insights.groupOf(video('t', 1), 'weekday'), 'Tuesday');

  const periods = insights.comparePeriods(
    [
      ...[1, 2, 3, 4].map((v) => video(`now${v}`, v, { on: '2026-12-10' })),
      video('fresh', null, { on: '2026-12-24' }),
      video('edge', 9, { on: '2026-11-28' }),
      video('before', 9, { on: '2026-11-27' }),
      video('long ago', 9, { on: '2026-10-30' }),
    ],
    { length: 28, metric: 'views', age: 'week' },
    today,
  );
  assert.deepEqual(
    [periods.now.from, periods.now.to, periods.before.from, periods.before.to],
    ['2026-11-28', '2026-12-25', '2026-10-31', '2026-11-27'],
    'Both are 28 days long, and touch without sharing a day',
  );
  assert.equal(periods.now.posted.length, 6);
  assert.equal(periods.now.counted.length, 5);
  assert.equal(periods.now.median, 3);
  assert.deepEqual(ids(periods.before.posted), ['before']);
  assert.equal(periods.before.median, null);
}

// --- What did well, for the next idea -------------------------------------------------------------------
{
  const judged = (id, framework, verdict, more = {}) =>
    video(id, null, { framework, verdict, hook: `Line ${id}`, ...more });
  const list = [
    judged('1', 'QUESTION HOOK', 'worked'),
    judged('2', 'QUESTION HOOK', 'worked'),
    judged('3', 'QUESTION HOOK', 'worked'),
    judged('4', 'QUESTION HOOK', 'flopped'),
    judged('5', 'BOLD CLAIM', 'flopped'),
    judged('6', 'BOLD CLAIM', 'average'),
  ];
  const wins = insights.findWins(list);
  assert.equal(wins[0].reason, '“Question hook” openings did well: 3 of 4');
  assert.deepEqual(ids(wins[0].videos), ['1', '2', '3', '4']);
  assert.equal(wins[1].reason, '“Line 1” did well: you said it worked');
  assert.deepEqual(
    insights.findPatterns(list.slice(0, 3), insights.outcomesOf(list)),
    [],
    'Three of three is still only three',
  );
  const even = list.map((item) => ({ ...item, framework: 'QUESTION HOOK' }));
  assert.equal(
    insights.findPatterns(even, insights.outcomesOf(even)).length,
    0,
    'Half of them is no pattern',
  );
  app.rememberWins(list);
  assert.deepEqual(app.winsStore.get().hooks, ['Line 1', 'Line 2', 'Line 3']);
  assert.equal(app.winsStore.get().reasons.length, 4);
  app.rememberWins([]);
  assert.deepEqual(app.winsStore.get(), { hooks: [], reasons: [] });

  // From numbers alone, as a file brings them: no verdict and no first line.
  const counted = [100, 100, 100, 100].map((views, index) =>
    video(`c${index}`, views),
  );
  const [win] = insights.findWins([
    ...counted,
    video('hit', 210, { title: 'The bill' }),
  ]);
  assert.equal(win.reason, '“The bill” did well: 2.1 times your usual views');
}

// --- Posted, and nobody knows how it did ----------------------------------------------------------------
{
  assert.deepEqual(
    ids(
      app.waitingForResult(
        [
          video('two days', null, { on: '2026-12-23' }),
          video('one day', null, { on: '2026-12-24' }),
          video('said', null, { verdict: 'average' }),
          video('counted', 5),
        ],
        today,
      ),
    ),
    ['two days'],
  );
}

// --- The week in review ----------------------------------------------------------------------------------
{
  const list = [
    ...[100, 200, 300, 400].map((views, index) =>
      video(`o${index}`, views, { on: `2026-11-1${index}` }),
    ),
    video('hit', 1000, { on: '2026-12-15' }),
    video('low', 50, { on: '2026-12-16' }),
    video('fresh', null, { on: '2026-12-23' }),
    video('alone', 80, { on: '2026-12-15', platform: 'Instagram Reels' }),
  ];
  const entries = [
    app.newEntry({ id: 'p1', title: 'Posted, not here', status: 'posted' }),
    app.newEntry({ id: 'p2', title: 'Linked', status: 'posted' }),
    app.newEntry({ id: 'p3', title: 'To film' }),
  ];
  list[0].entryId = 'p2';
  const review = app.reviewWeek(list, entries, today, today);
  assert.deepEqual([review.from, review.to], ['2026-12-19', today]);
  const of = (kind) => review.lines.filter((line) => line.kind === kind);
  assert.equal(
    of('posted')[0].text,
    'You posted 1 video. In the 7 days before: 3.',
  );
  assert.deepEqual(ids(of('posted')[0].videos), ['fresh']);
  assert.equal(
    of('above')[0].text,
    '“Video hit” had 1,000 views 7 days after posting, 5 times your usual. Usual is 200: the middle one of your 5 other TikTok videos at about that age.',
  );
  assert.deepEqual(ids(of('above')[0].videos), ['hit']);
  assert.deepEqual(ids(of('below')[0].videos), ['low']);
  assert.deepEqual(ids(of('little')[0].videos), ['alone']);
  assert.deepEqual(ids(of('measure')[0].videos), ['fresh']);
  assert.match(of('measure')[0].text, /about 2 days after posting/);
  assert.deepEqual(ids(of('plan')[0].entries), ['p1']);
  assert.ok(
    review.lines
      .filter(({ kind }) => kind !== 'plan')
      .every(({ videos }) => videos.length > 0),
    'Every line names its records',
  );

  const { findings, videos, sources } = app.reviewRequest(review.lines);
  assert.equal(findings.length, review.lines.length);
  for (const [index, finding] of findings.entries()) {
    assert.deepEqual(
      finding.videos.map((at) => sources[at].id),
      ids(review.lines[index].videos),
    );
  }
  assert.match(
    videos[sources.findIndex(({ id }) => id === 'hit')].facts,
    /^TikTok, posted .*7 days after posting: views 1,000$/,
  );

  const empty = app.reviewWeek([], [], today, today);
  assert.equal(empty.lines.length, 1);
  assert.match(empty.lines[0].text, /^Nothing here was posted/);
}

// --- In the browser: the old list, a full disk, limits ------------------------------------------------------
{
  storage.clear();
  const old = [
    {
      id: 'h1',
      text: 'My bill',
      framework: 'STAT SHOCK',
      platform: 'TikTok',
      day: '2026-12-01',
      views: 900,
      verdict: 'worked',
    },
    {
      id: 'h2',
      text: 'Bus',
      framework: '',
      platform: 'TikTok',
      day: '2026-12-02',
    },
  ];
  const raw = JSON.stringify(old);
  storage.set('hooklab_results', raw);
  app.browserResultsStore.subscribe(() => {});
  app.resultsStore.subscribe(() => {});
  app.carryOverResults();
  const carried = app.browserResultsStore.get();
  assert.deepEqual(ids(carried), ['result:h1', 'result:h2']);
  assert.deepEqual(
    [carried[0].hook, carried[0].verdict, carried[0].numbers[0].views],
    ['My bill', 'worked', 900],
  );
  assert.deepEqual(carried[1].numbers, [], 'No views is not zero views');
  await app.browserResults.apply({ remove: ['result:h1'] });
  app.carryOverResults();
  assert.deepEqual(
    ids(app.browserResultsStore.get()),
    ['result:h2'],
    'A deleted one does not come back',
  );
  assert.equal(
    storage.get('hooklab_results'),
    raw,
    'The old list is untouched',
  );

  storageFull = true;
  await assert.rejects(
    app.browserResults.apply({ put: [video('z', 1)] }),
    /storage is full/,
  );
  storageFull = false;
  assert.deepEqual(ids(app.browserResultsStore.get()), ['result:h2']);
  await assert.rejects(
    app.browserResults.apply({
      put: Array.from({ length: 500 }, (_, index) => video(`n${index}`, 1)),
    }),
    /keeps 500 posted videos/,
  );
  assert.equal(app.browserResultsStore.get().length, 1, 'All or nothing');
  await assert.rejects(
    app.browserResults.apply({
      numbers: Array.from({ length: 121 }, (_, index) => ({
        videoId: 'result:h2',
        numbers: day(1, app.addDays('2026-01-01', index)),
      })),
    }),
    /120 days of numbers/,
  );

  // A backup has them, and an older backup brings the old list in again.
  const backup = app.readBackup(app.buildBackup());
  assert.ok(backup.has('hooklab_posted_videos'));
  assert.ok(!backup.has('hooklab_wins'), 'Worked out again, so not kept');
  app.restoreBackup(
    new Map([
      ['hooklab_results', old],
      ['hooklab_posted_videos', []],
    ]),
  );
  assert.equal(storage.has('hooklab_results_settled'), false);
}

console.log('Results tests passed.');
