// The calendar without a browser: days and time zones, moving a video, files
// for other calendars, and planning a week from the creator's own work.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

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
      export * from './src/utils/timeZone.ts';
      export * from './src/utils/planEntries.ts';
      export * from './src/utils/weekBuilder.ts';
      export * from './src/utils/calendar.ts';
      export * from './src/utils/guestCalendar.ts';
      export { addDays } from './src/utils/dates.ts';
      export { weekStore } from './src/utils/workspace.ts';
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

const india = 'Asia/Kolkata';
const newYork = 'America/New_York';
const berlin = 'Europe/Berlin';
const at = (text) => Date.parse(text);

// --- Which day it is ------------------------------------------------------------
{
  // Half past eleven in New York is the next morning in India.
  const moment = at('2026-12-23T04:30:00Z');
  assert.equal(app.todayIn(newYork, moment), '2026-12-22');
  assert.equal(app.todayIn(india, moment), '2026-12-23');
  // The last second of a day and the first of the next.
  assert.equal(app.todayIn(india, at('2026-12-31T18:29:59Z')), '2026-12-31');
  assert.equal(app.todayIn(india, at('2026-12-31T18:30:00Z')), '2027-01-01');
  assert.equal(app.wallAt(at('2026-12-31T18:30:00Z'), india).time, '00:00');

  assert.ok(app.isZone(india) && app.isZone('UTC'));
  for (const wrong of ['Mars/Base', '', null, '../etc', 'Asia/Kolkata ']) {
    assert.equal(app.isZone(wrong), false, `${wrong} is no time zone`);
  }
  assert.ok(app.isTime('00:00') && app.isTime('23:59'));
  assert.ok(!app.isTime('24:00') && !app.isTime('7:30') && !app.isTime(null));
  assert.equal(app.formatTime('00:05'), '12:05 am');
  assert.equal(app.formatTime('12:00'), '12:00 pm');
  assert.equal(app.formatTime('18:30'), '6:30 pm');
  assert.equal(app.zoneName('America/Argentina/Buenos_Aires'), 'Buenos Aires');
  // Browsers know some places under an old name, and each under one of the two.
  assert.equal(app.zoneName('Asia/Calcutta'), 'Kolkata');
  assert.equal(app.zoneName('Asia/Katmandu'), 'Kathmandu');
  assert.ok(app.isSameZone('Asia/Calcutta', 'Asia/Kolkata'));
  assert.ok(!app.isSameZone('Asia/Kolkata', 'Asia/Kathmandu'));
  assert.deepEqual(app.zoneParts('America/Argentina/Salta'), {
    region: 'America',
    place: 'Salta, Argentina',
  });
  assert.ok(app.allZones().includes('UTC'));
  for (const chosen of ['Asia/Calcutta', 'Asia/Kolkata']) {
    const zones = app.allZones(chosen);
    assert.deepEqual(
      zones.filter((zone) => app.zoneName(zone) === 'Kolkata'),
      [chosen],
      'The chosen one is in the list, and the place only once',
    );
  }
}

// --- A wall clock and the moment it means -----------------------------------------
{
  const iso = (day, time, zone) =>
    new Date(app.momentOf(day, time, zone)).toISOString();
  assert.equal(iso('2026-12-22', '18:30', india), '2026-12-22T13:00:00.000Z');
  assert.equal(iso('2026-07-01', '09:00', berlin), '2026-07-01T07:00:00.000Z');
  assert.equal(iso('2026-12-01', '09:00', berlin), '2026-12-01T08:00:00.000Z');
  // 29 March 2026, 02:30 doesn't exist in Berlin: the clock shows 03:30 then.
  assert.equal(iso('2026-03-29', '02:30', berlin), '2026-03-29T01:30:00.000Z');
  assert.deepEqual(
    app.wallAt(app.momentOf('2026-03-29', '02:30', berlin), berlin),
    { day: '2026-03-29', time: '03:30' },
  );
  // 25 October 2026, 02:30 comes twice: the first one is meant.
  assert.equal(iso('2026-10-25', '02:30', berlin), '2026-10-25T00:30:00.000Z');
  // Every hour of the days around both changes reads back as it was written.
  for (const day of ['2026-03-28', '2026-03-29', '2026-10-25', '2026-11-01']) {
    for (const zone of [berlin, newYork, india, 'Pacific/Auckland', 'UTC']) {
      for (let hour = 0; hour < 24; hour += 1) {
        const time = `${String(hour).padStart(2, '0')}:15`;
        const wall = app.wallAt(app.momentOf(day, time, zone), zone);
        const skipped = zone === berlin && day === '2026-03-29' && hour === 2;
        if (!skipped) assert.deepEqual(wall, { day, time }, `${zone} ${time}`);
      }
    }
  }
}

// --- Weeks and months -----------------------------------------------------------
{
  assert.deepEqual(app.weekOf('2026-12-22'), [
    '2026-12-21',
    '2026-12-22',
    '2026-12-23',
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
    '2026-12-27',
  ]);
  assert.equal(app.weekOf('2026-12-27')[0], '2026-12-21', 'Sunday ends a week');
  const december = app.monthOf('2026-12-22');
  assert.equal(december[0], '2026-11-30');
  assert.equal(december.at(-1), '2027-01-03');
  assert.equal(december.length, 35);
  // February 2027 starts on a Monday and has exactly four weeks.
  assert.equal(app.monthOf('2027-02-10').length, 28);
  assert.equal(app.monthOf('2026-08-15').length, 42);
  assert.equal(app.addMonths('2026-12-31', 2), '2027-02-28');
  assert.equal(app.addMonths('2027-01-15', -1), '2026-12-15');
  assert.equal(app.addMonths('2028-01-30', 1), '2028-02-29');
}

// --- Entries ----------------------------------------------------------------------
const entry = (fields) => app.newEntry({ title: 'A video', ...fields });
{
  assert.equal(app.parseEntry(null), null);
  assert.equal(app.parseEntry({ title: '   ' }), null);
  const odd = app.parseEntry({
    title: 'x'.repeat(200),
    status: 'exploded',
    platform: 'Radio',
    day: '2026-02-31',
    time: '18:30',
    zone: india,
    filmMinutes: 1e9,
    notes: 7,
    createdAt: 'yesterday',
  });
  assert.equal(odd.title.length, 120);
  assert.equal(odd.status, 'todo');
  assert.equal(odd.platform, null);
  assert.deepEqual([odd.day, odd.time, odd.zone], [null, null, null]);
  assert.equal(odd.filmMinutes, 600);
  assert.equal(odd.notes, '');
  // A time nobody can place is dropped, the day is kept.
  const unplaced = app.parseEntry({
    title: 'A',
    day: '2026-12-22',
    time: '18:30',
    zone: 'Mars/Base',
  });
  assert.deepEqual(
    [unplaced.day, unplaced.time, unplaced.zone],
    ['2026-12-22', null, null],
  );

  // Without a time it is the same day everywhere; with one it is a moment.
  const someTime = entry({ day: '2026-12-22' });
  assert.deepEqual(app.placeOf(someTime, newYork), {
    day: '2026-12-22',
    time: null,
  });
  const evening = entry({ day: '2026-12-23', time: '07:00', zone: india });
  assert.deepEqual(app.placeOf(evening, india), {
    day: '2026-12-23',
    time: '07:00',
  });
  assert.deepEqual(app.placeOf(evening, newYork), {
    day: '2026-12-22',
    time: '20:30',
  });
  // Moved in New York it keeps the hour seen there, and becomes that moment.
  const moved = { ...evening, ...app.moveTo(evening, '2026-12-25', newYork) };
  assert.deepEqual(
    [moved.day, moved.time, moved.zone],
    ['2026-12-25', '20:30', newYork],
  );
  assert.deepEqual(app.placeOf(moved, india), {
    day: '2026-12-26',
    time: '07:00',
  });
  assert.deepEqual(app.moveTo(evening, null, india), {
    day: null,
    time: null,
    zone: null,
  });

  const placed = app.placeEntries(
    [
      entry({ id: 'none', createdAt: 1 }),
      entry({ id: 'late', day: '2026-12-22', time: '20:00', zone: india }),
      entry({ id: 'early', day: '2026-12-22', time: '08:00', zone: india }),
      entry({ id: 'day', day: '2026-12-22' }),
      entry({ id: 'film', day: '2026-12-24', filmDay: '2026-12-22' }),
      entry({
        id: 'filmed',
        day: '2026-12-25',
        filmDay: '2026-12-22',
        status: 'filmed',
      }),
    ],
    india,
  );
  assert.deepEqual(
    placed.map(({ id }) => id),
    ['day', 'early', 'late', 'film', 'filmed', 'none'],
  );
  const today = app.planOfDay(placed, '2026-12-22');
  assert.deepEqual(
    today.post.map(({ id }) => id),
    ['day', 'early', 'late'],
  );
  assert.deepEqual(
    today.film.map(({ id }) => id),
    ['film'],
    'what is filmed needs no filming day any more',
  );
  assert.ok(app.isLate(placed[0], '2026-12-23'));
  assert.ok(!app.isLate(placed[0], '2026-12-22'), 'today is not late');
  assert.ok(!app.isLate(placed.at(-1), '2026-12-23'));
}

// --- Files for other programs ------------------------------------------------------
const idea = (title, effort = 'quick', more = {}) => ({
  id: `idea-${title}`,
  title,
  angle: 'Why it works',
  hook: 'First, look',
  format: 'Vlog',
  shots: ['Bus window', 'The bill, close'],
  effort,
  ...more,
});
{
  const now = new Date('2026-12-22T10:00:00Z');
  const entries = [
    entry({
      id: 'week:abc-1',
      title: 'कसोल में एक रात का असली खर्च, पूरा हिसाब और हर एक चीज़ की कीमत',
      day: '2026-12-31',
      idea: idea('Kasol'),
    }),
    entry({
      id: 'timed',
      title: 'Timed; with, signs',
      day: '2026-12-23',
      time: '00:30',
      zone: india,
      filmDay: '2026-12-22',
      filmMinutes: 45,
      status: 'draft',
      notes: 'Two\nlines',
    }),
    entry({ id: 'undated' }),
  ];
  const ics = app.buildCalendarIcs(entries, now);
  const lines = ics.split('\r\n');
  const whole = ics.replace(/\r\n /g, '');
  assert.ok(lines.every((line) => Buffer.byteLength(line) <= 75));
  assert.equal(
    whole.match(/BEGIN:VEVENT/g).length,
    3,
    'two posts, one filming',
  );
  // The year ends in the middle of this event.
  assert.ok(
    whole.includes('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101'),
  );
  assert.ok(whole.includes('UID:abc-1@hooklab'), 'the old export named it so');
  // Half past midnight in India is still the evening before in UTC.
  assert.ok(whole.includes('DTSTART:20261222T190000Z'));
  assert.ok(whole.includes('SUMMARY:Post: Timed\\; with\\, signs'));
  assert.ok(whole.includes('SUMMARY:Film: Timed\\; with\\, signs'));
  assert.ok(whole.includes('About 45 minutes\\nTwo\\nlines'));
  assert.ok(whole.includes('STATUS:TENTATIVE'));
  assert.ok(!whole.includes('undated@'));
  const sequence = (text) => Number(/SEQUENCE:(\d+)/.exec(text)[1]);
  const later = app.buildCalendarIcs(entries, new Date('2026-12-22T10:02:00Z'));
  assert.ok(sequence(later) > sequence(ics), 'a newer file replaces an older');
  // Ids made from a title in Hindi stay apart.
  const ids = ['idea:title:एक', 'idea:title:दो'].map((id) =>
    entry({ id, day: '2026-12-22' }),
  );
  const uids = app.buildCalendarIcs(ids, now).match(/UID:\S+/g);
  assert.equal(new Set(uids).size, 2);

  const csv = app.buildCalendarCsv(
    [
      entries[1],
      entry({ title: '=HYPERLINK("https://bad.example")', projectId: 'p1' }),
    ],
    newYork,
    new Map([['p1', 'My project']]),
  );
  assert.ok(csv.includes('"2026-12-22","14:00","America/New_York","Draft"'));
  assert.ok(csv.includes(`"'=HYPERLINK(""https://bad.example"")"`));
  assert.ok(csv.includes('"My project"'));
}

// --- A guest's calendar ---------------------------------------------------------------
{
  const first = entry({ id: 'one' });
  assert.equal(await app.guestCalendar.add([first, entry({ id: 'two' })]), 2);
  await app.guestCalendar.change('one', { title: 'Renamed' });
  assert.equal(await app.guestCalendar.add([first]), 0, 'a retry adds nothing');
  assert.equal(
    app.guestCalendarStore.get().find(({ id }) => id === 'one').title,
    'Renamed',
    'and leaves what was changed since',
  );
  await assert.rejects(app.guestCalendar.change('gone', { title: 'x' }), {
    problem: 'missing',
  });
  await assert.rejects(
    app.guestCalendar.add(
      Array.from({ length: 299 }, (_, index) => entry({ id: `many-${index}` })),
    ),
    { problem: 'full' },
  );
  storageFull = true;
  await assert.rejects(app.guestCalendar.add([entry({ id: 'three' })]), {
    problem: 'full',
  });
  storageFull = false;
  assert.equal(app.guestCalendarStore.get().length, 2, 'nothing half-saved');
  await app.guestCalendar.remove('two');
  assert.deepEqual(
    app.guestCalendarStore.get().map(({ id }) => id),
    ['one'],
  );
}

// --- The week plan from before the calendar ---------------------------------------------
{
  const plan = {
    theme: 'Cheap trips',
    startDay: '2026-12-21',
    videos: ['a', 'b'].map((id) => ({
      ...idea(`Video ${id}`),
      id,
      purpose: 'trust',
      day: '2026-12-23',
      status: id === 'a' ? 'filmed' : 'todo',
    })),
  };
  app.weekStore.set(plan);
  app.moveGuestWeek();
  app.moveGuestWeek();
  await Promise.resolve();
  const copied = app.guestCalendarStore
    .get()
    .filter(({ id }) => id.startsWith('week:'));
  assert.deepEqual(
    copied.map(({ id, status, purpose, day }) => [id, status, purpose, day]),
    [
      ['week:a', 'filmed', 'trust', '2026-12-23'],
      ['week:b', 'todo', 'trust', '2026-12-23'],
    ],
  );
  assert.equal(copied[0].idea.hook, 'First, look');
  assert.deepEqual(app.weekStore.get(), app.weekStore.parse(plan), 'untouched');
  await app.guestCalendar.remove('week:a');
  app.moveGuestWeek();
  await Promise.resolve();
  assert.ok(
    !app.guestCalendarStore.get().some(({ id }) => id === 'week:a'),
    'a deleted copy stays deleted',
  );
}

// --- Create my week ------------------------------------------------------------------------
const script = (id, fields = {}) => ({
  id,
  clientId: id,
  projectId: null,
  title: `Script ${id}`,
  platform: 'TikTok',
  language: 'English',
  seconds: 30,
  status: 'draft',
  brief: { idea: 'Something', goal: 'reach' },
  scenes: Array.from({ length: 5 }, () => ({})),
  revision: 1,
  ...fields,
});
const project = (id, fields = {}) => ({
  id,
  title: `Project ${id}`,
  description: '',
  platform: 'Instagram Reels',
  contentType: 'talking_head',
  status: 'idea',
  originalIdea: '',
  notes: '',
  isFavorite: false,
  archivedAt: null,
  ...fields,
});
const start = '2026-12-21';
const wishes = {
  videos: 3,
  filmDays: ['2026-12-21', '2026-12-24'],
  minutes: 120,
  topic: '',
  goals: [],
  time: null,
};
const plan = (entries, work, more = {}) => {
  const candidates = app.findCandidates(entries, {
    scripts: [],
    projects: [],
    ideas: [],
    ...work,
  });
  return app.buildWeek({
    start,
    wishes: { ...wishes, ...more },
    entries: app.placeEntries(entries, india),
    candidates,
    zone: india,
  });
};
{
  // The furthest along goes first; one video is suggested once.
  const work = {
    scripts: [
      script('draft'),
      script('ready', { status: 'approved' }),
      script('in-project', { projectId: 'recorded' }),
    ],
    projects: [
      project('recorded', { status: 'recorded' }),
      project('done', { status: 'published' }),
      project('old', { archivedAt: '2026-01-01T00:00:00Z' }),
      project('plain'),
    ],
    ideas: [
      { ...idea('Saved'), createdAt: 1 },
      { ...idea('Placed'), createdAt: 1, projectId: 'plain' },
    ],
  };
  const candidates = app.findCandidates([], work);
  assert.deepEqual(candidates.map(({ entry: { id } }) => id).sort(), [
    'idea:idea-Saved',
    'project:plain',
    'script:draft',
    'script:in-project',
    'script:ready',
  ]);
  const { proposals, leftOut } = plan([], work);
  assert.deepEqual(proposals.map(({ entry: { id } }) => id).sort(), [
    'script:draft',
    'script:in-project',
    'script:ready',
  ]);
  assert.deepEqual(leftOut, []);
  const filmed = proposals.find(
    ({ entry }) => entry.id === 'script:in-project',
  );
  assert.equal(filmed.entry.status, 'filmed');
  assert.equal(filmed.entry.filmDay, null);
  for (const { entry: item } of proposals) {
    assert.ok(item.day >= start && item.day <= '2026-12-27');
    if (item.filmDay)
      assert.ok(item.day > item.filmDay, 'filmed before posted');
  }
  assert.equal(new Set(proposals.map(({ entry: { day } }) => day)).size, 3);
  // The same question has the same answer, ids included.
  const ids = (result) =>
    result.proposals.map(({ entry: { id, day } }) => [id, day]);
  assert.deepEqual(ids(plan([], work)), ids({ proposals }));

  // Applied, nothing is suggested again, and the places are taken.
  const applied = proposals.map((proposal) => proposal.entry);
  assert.deepEqual(plan(applied, work).proposals, []);
  const more = plan(applied, work, { videos: 5 }).proposals;
  assert.deepEqual(more.map(({ entry: { id } }) => id).sort(), [
    'idea:idea-Saved',
    'project:plain',
  ]);
  const days = [...applied, ...more.map((proposal) => proposal.entry)];
  assert.equal(new Set(days.map(({ day }) => day)).size, 5, 'one each day');
}
{
  // Filming time is a limit. What doesn't fit is named, smaller ones still go.
  const ideas = [
    { ...idea('Big one', 'big'), createdAt: 1 },
    { ...idea('Half day', 'medium'), createdAt: 2 },
    { ...idea('Quick', 'quick'), createdAt: 3 },
  ];
  const { proposals, leftOut } = plan(
    [],
    { ideas },
    { minutes: 120, filmDays: [start] },
  );
  assert.deepEqual(
    proposals.map(({ entry: { title } }) => title),
    ['Half day', 'Quick'],
  );
  assert.deepEqual(leftOut, ['Big one']);
  // Filming that was planned before uses the same day.
  const busy = entry({
    id: 'busy',
    day: '2027-01-05',
    filmDay: start,
    filmMinutes: 100,
  });
  assert.deepEqual(plan([busy], { ideas }, { filmDays: [start] }).leftOut, [
    'Big one',
    'Half day',
    'Quick',
  ]);
  assert.deepEqual(
    plan([], { ideas }, { filmDays: [] }).proposals,
    [],
    'without a filming day only filmed videos can be planned',
  );
}
{
  // The topic comes first, a goal helps, and undated entries keep who they are.
  const waiting = entry({
    id: 'waiting',
    title: 'Monsoon trek',
    status: 'draft',
  });
  const work = {
    scripts: [
      script('a', { status: 'approved' }),
      script('b', {
        title: 'Hostel check',
        brief: { idea: '', goal: 'trust' },
      }),
    ],
  };
  const topic = plan([waiting], work, { videos: 1, topic: 'the monsoon' });
  assert.deepEqual(
    topic.proposals.map(({ origin, entry: { id, status } }) => [
      origin,
      id,
      status,
    ]),
    [['draft', 'waiting', 'todo']],
  );
  const goal = plan(
    [],
    { scripts: [script('c'), work.scripts[1]] },
    { videos: 1, goals: ['trust'] },
  );
  assert.equal(goal.proposals[0].entry.id, 'script:b');
}
{
  // Everything filmed on the last day: posting the same day is all that is left.
  const last = '2026-12-27';
  const { proposals } = plan(
    [],
    { ideas: [1, 2].map((n) => ({ ...idea(`I${n}`), createdAt: n })) },
    { filmDays: [last] },
  );
  assert.deepEqual(
    proposals.map(({ entry: { day } }) => day),
    [last, last],
  );
  // A posting time belongs to the calendar's zone.
  const timed = plan(
    [],
    { ideas: [{ ...idea('T'), createdAt: 1 }] },
    { time: '18:30' },
  );
  assert.deepEqual(
    [timed.proposals[0].entry.time, timed.proposals[0].entry.zone],
    ['18:30', india],
  );
}
{
  assert.equal(app.suggestStart('2026-12-21'), '2026-12-21', 'Monday');
  assert.equal(app.suggestStart('2026-12-23'), '2026-12-23', 'Wednesday');
  assert.equal(app.suggestStart('2026-12-24'), '2026-12-28', 'Thursday');
  assert.equal(app.suggestStart('2026-12-27'), '2026-12-28', 'Sunday');
  assert.deepEqual(
    app.moveFilmDays(['2026-12-19', '2026-12-20'], '2026-12-23'),
    ['2026-12-26', '2026-12-27'],
  );

  // The preview comes back after a reload with the same ids.
  const proposals = plan([], {
    ideas: [{ ...idea('T'), createdAt: 1 }],
  }).proposals;
  const draft = {
    start,
    wishes,
    proposals: [{ ...proposals[0], chosen: false }],
    leftOut: ['Big one'],
    isApplying: true,
  };
  app.weekDraftStore.set(draft);
  const stored = app.weekDraftStore.parse(
    JSON.parse(storage.get('hooklab_week_draft')),
  );
  assert.deepEqual(stored, draft);
  assert.equal(app.weekDraftStore.parse({ start: 'soon' }), null);
  assert.deepEqual(
    app.wishesStore.parse({
      videos: 99,
      minutes: -5,
      goals: ['x', 'reach'],
      filmDays: ['no'],
    }),
    {
      videos: 7,
      filmDays: [],
      minutes: 15,
      topic: '',
      goals: ['reach'],
      time: null,
    },
  );
}

console.log(
  'Days, time zones, clock changes, moving, calendar files, the old week plan and planning a week passed.',
);
