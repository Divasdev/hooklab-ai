// The database rules, on real Postgres with the real migrations: one account
// can never read, change or point at another account's rows.
import assert from 'node:assert/strict';

import {
  actAs,
  openDatabase,
  openEmptyDatabase,
  runMigrations,
} from './supabase-local.mjs';

const db = await openDatabase();
const addUser = async (email, name) =>
  (
    await db.query(
      'insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id',
      [email, { full_name: name }],
    )
  ).rows[0].id;
const asha = await addUser('asha@example.com', 'Asha');
const ravi = await addUser('ravi@example.com', `  ${'R'.repeat(200)}`);

const as = (user) => (sql, values) =>
  actAs(db, user, (tx) => tx.query(sql, values));
const [byAsha, byRavi, byNobody] = [as(asha), as(ravi), as(null)];
const refused = (promise, code, label) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `${label}: ${error.message}`);
    return true;
  });
const notAllowed = '42501';
const noSuchRow = '23503';

// --- New accounts -----------------------------------------------------------
{
  const { rows } = await byAsha(
    `select p.full_name, p.onboarding_completed, c.creator_name, c.is_primary, u.save_history
     from profiles p join creator_profiles c on c.user_id = p.id
     join user_preferences u on u.user_id = p.id`,
  );
  assert.deepEqual(rows, [
    {
      full_name: 'Asha',
      onboarding_completed: false,
      creator_name: 'Asha',
      is_primary: true,
      save_history: true,
    },
  ]);
  const long = await byRavi('select full_name from profiles');
  assert.equal(
    long.rows[0].full_name.length,
    80,
    'A long name is cut, not refused',
  );
}

// --- One row per table for Asha ---------------------------------------------
const project = (
  await byAsha(
    `insert into projects (title, platform, creator_profile_id)
     select 'Jaipur by bus', 'Instagram Reels', id from creator_profiles returning id`,
  )
).rows[0].id;
const addHook = (by, projectId, text, extra = '') =>
  by(
    `insert into project_hooks (project_id, hook_text, platform${extra ? ', user_id' : ''})
     values ($1, $2, 'TikTok'${extra ? `, '${extra}'` : ''}) returning id`,
    [projectId, text],
  );
const hook = (await addHook(byAsha, project, 'My actual bill')).rows[0].id;
await byAsha(
  `insert into saved_hooks (hook_text, platform) values ('Keep me', 'TikTok')`,
);
const run = `insert into generation_history (mode, input_data, result_data`;
await byAsha(`${run}, project_id) values ('generate', '{}', '{}', $1)`, [
  project,
]);
await byAsha(
  `insert into saved_ideas (title, project_id) values ('Step well at dawn', $1)`,
  [project],
);
const addScript = (by, projectId, title = 'Jaipur script') =>
  by(
    `insert into scripts (title, platform, language, project_id)
     values ($1, 'TikTok', 'Hinglish', $2) returning id`,
    [title, projectId],
  );
const script = (await addScript(byAsha, project)).rows[0].id;
const addVersion = (by, scriptId) =>
  by(
    `insert into script_versions (script_id, reason, content) values ($1, 'manual', '{}')`,
    [scriptId],
  );
await addVersion(byAsha, script);
const addProduction = (by, scriptId, plan = '{}') =>
  by(`insert into script_productions (script_id, plan) values ($1, $2)`, [
    scriptId,
    plan,
  ]);
await addProduction(byAsha, script, '{"limits": "Small room"}');
const addEntry = (by, values = {}) =>
  by(
    `insert into calendar_entries (title, project_id, script_id, client_id)
     values ('Weekend in Jaipur', $1, $2, coalesce($3, gen_random_uuid()::text)) returning id`,
    [values.project ?? null, values.script ?? null, values.clientId ?? null],
  );
await addEntry(byAsha, { project, script });
const addPosts = (by, scriptId, transcript = '') =>
  by(`insert into publish_sets (script_id, transcript) values ($1, $2)`, [
    scriptId,
    transcript,
  ]);
await addPosts(byAsha, script);
const addResearch = (by, projectId) =>
  by(
    `insert into research_sources (project_id, kind, title, body)
     values ($1, 'note', 'Bus fare', 'I paid 650 rupees')`,
    [projectId],
  );
await addResearch(byAsha, project);
const addVoice = (by) =>
  by(`insert into voice_profiles (voice) values ('{"summary": "Dry"}')`);
await addVoice(byAsha);
/** Their own rules are in results-accounts.test.mjs. */
const addPosted = async (by, clientId) => {
  await by(
    `insert into posted_videos (title, platform, posted_on, client_id)
     values ('Weekend in Jaipur', 'TikTok', '2026-12-20', $1)`,
    [clientId],
  );
  await by(
    `insert into metric_snapshots (video_id, measured_on, views) values ($1, '2026-12-22', 900)`,
    [clientId],
  );
};
await addPosted(byAsha, 'posted-1');

// --- Nobody else gets in ----------------------------------------------------
const tables = {
  profiles: { owner: 'id', change: "full_name = 'x'" },
  creator_profiles: { owner: 'user_id', change: "niche = 'x'" },
  user_preferences: { owner: 'user_id', change: "theme = 'night'" },
  projects: { owner: 'user_id', change: "title = 'x'" },
  project_hooks: { owner: 'user_id', change: "hook_text = 'x'" },
  saved_hooks: { owner: 'user_id', change: "labels = 'x'" },
  generation_history: { owner: 'user_id', fixed: "mode = 'roast'" },
  saved_ideas: { owner: 'user_id', change: "facts = 'x'" },
  scripts: { owner: 'user_id', change: "title = 'x'" },
  script_versions: { owner: 'user_id', fixed: "reason = 'restore'" },
  script_productions: { owner: 'user_id', change: "progress = '{}'" },
  calendar_entries: { owner: 'user_id', change: "title = 'x'" },
  publish_sets: { owner: 'user_id', change: "title = 'x'" },
  research_sources: { owner: 'user_id', change: "title = 'x'" },
  voice_profiles: { owner: 'user_id', change: `voice = '{"summary": "x"}'` },
  posted_videos: { owner: 'user_id', change: "title = 'x'" },
  metric_snapshots: { owner: 'user_id', change: 'views = 0' },
};
/** What only teams have: scripts/teams.test.mjs tries every role on these. */
const teamTables = [
  ...['assignments', 'comments', 'review_links', 'reviews', 'team_activity'],
  ...['team_invitations', 'team_members', 'teams'],
];
/** Brand deals, of a person or a team: scripts/deals.test.mjs. */
const dealTables = [
  ...['deals', 'deal_contacts', 'deal_deliverables', 'deal_fees'],
  ...['deal_payments', 'media_kits'],
];
/** These only go together with what they belong to. */
const lasting = ['profiles', 'user_preferences', 'script_productions'];
{
  const { rows } = await db.query(
    `select c.relname as name, c.relrowsecurity as protected,
            has_table_privilege('anon', c.oid, 'select, insert, update, delete') as open
     from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r'`,
  );
  assert.deepEqual(
    rows
      .map(({ name }) => name)
      // Records of the server, with their own checks in billing.test.mjs.
      .filter((name) => !name.startsWith('billing_'))
      .sort(),
    [...Object.keys(tables), ...teamTables, ...dealTables].sort(),
    'Every table is covered by this test or the one for teams or deals',
  );
  for (const { name, protected: isProtected, open } of rows) {
    assert.ok(isProtected, `${name} has row level security`);
    assert.equal(
      open,
      false,
      `${name} is closed to visitors without an account`,
    );
  }
}
for (const [table, { owner, change, fixed }] of Object.entries(tables)) {
  await refused(
    byNobody(`select * from ${table}`),
    notAllowed,
    `visitor reads ${table}`,
  );
  assert.ok(
    (await byAsha(`select 1 from ${table}`)).rows.length > 0,
    `Asha sees her own ${table}`,
  );
  const seen = await byRavi(`select 1 from ${table} where ${owner} = $1`, [
    asha,
  ]);
  assert.equal(seen.rows.length, 0, `Ravi cannot read ${table}`);
  if (change) {
    const changed = await byRavi(
      `update ${table} set ${change} where ${owner} = $1 returning 1`,
      [asha],
    );
    assert.equal(changed.rows.length, 0, `Ravi cannot change ${table}`);
  } else {
    await refused(
      byAsha(`update ${table} set ${fixed}`),
      notAllowed,
      `${table} is a record and stays as it was`,
    );
  }
  if (lasting.includes(table)) {
    await refused(byAsha(`delete from ${table}`), notAllowed, `${table} stays`);
  } else {
    const deleted = await byRavi(
      `delete from ${table} where ${owner} = $1 returning 1`,
      [asha],
    );
    assert.equal(deleted.rows.length, 0, `Ravi cannot delete ${table}`);
  }
}

// --- Each rule on its own ---------------------------------------------------
// A filter or "returning" makes Postgres apply the read rule as well, which
// would hide a loose write rule. These statements read nothing.
{
  const his = (
    await byRavi(
      `insert into projects (title, platform) values ('His', 'TikTok') returning id`,
    )
  ).rows[0].id;
  await addHook(byRavi, his, 'His line');
  await byRavi(
    `insert into saved_hooks (hook_text, platform) values ('His', 'TikTok')`,
  );
  await byRavi(`insert into saved_ideas (title) values ('His idea')`);
  const hisScript = (await addScript(byRavi, his)).rows[0].id;
  await addVersion(byRavi, hisScript);
  await addProduction(byRavi, hisScript);
  await addEntry(byRavi, { project: his, script: hisScript });
  await addPosts(byRavi, hisScript);
  await addResearch(byRavi, his);
  await addVoice(byRavi);
  await addPosted(byRavi, 'posted-1');
  const hers = async (tx, table, owner) =>
    (
      await tx.query(
        `select to_jsonb(t) as row from ${table} t where ${owner} = $1`,
        [asha],
      )
    ).rows;
  /** What Ravi's statement does to Asha's rows, then undone. */
  const effectOn = async (table, owner, sql) => {
    const before = await hers(db, table, owner);
    let after;
    await actAs(db, ravi, async (tx) => {
      await tx.query(sql);
      await tx.exec('reset role');
      after = await hers(tx, table, owner);
      await tx.rollback();
    });
    assert.ok(before.length > 0, `Asha has something in ${table}`);
    assert.deepEqual(after, before, `${sql} leaves Asha's rows alone`);
  };
  for (const [table, { owner, change }] of Object.entries(tables)) {
    if (change) {
      await effectOn(table, owner, `update ${table} set ${change}`);
      await refused(
        byRavi(`update ${table} set ${owner} = '${asha}'`),
        notAllowed,
        `Ravi gives away ${table}`,
      );
    }
    if (!lasting.includes(table)) {
      await effectOn(table, owner, `delete from ${table}`);
    }
  }
  for (const [sql, label] of [
    [`insert into profiles (id) values ('${asha}')`, 'profile'],
    [`insert into user_preferences (user_id) values ('${asha}')`, 'settings'],
    [
      `insert into project_hooks (project_id, hook_text, platform, user_id)
       values ('${project}', 'x', 'TikTok', '${asha}')`,
      'project hook',
    ],
    [
      `insert into script_versions (script_id, reason, content, user_id)
       values ('${script}', 'manual', '{}', '${asha}')`,
      'script version',
    ],
    [
      `insert into script_productions (script_id, user_id) values ('${script}', '${asha}')`,
      'filming notes',
    ],
    [
      `insert into calendar_entries (title, user_id) values ('x', '${asha}')`,
      'calendar entry',
    ],
    [
      `insert into publish_sets (transcript, user_id) values ('x', '${asha}')`,
      'posts',
    ],
    [
      `insert into posted_videos (title, platform, posted_on, user_id)
       values ('x', 'TikTok', '2026-12-20', '${asha}')`,
      'posted video',
    ],
    [
      `insert into metric_snapshots (video_id, measured_on, views, user_id)
       values ('posted-1', '2026-12-23', 1, '${asha}')`,
      'numbers',
    ],
  ]) {
    await refused(byRavi(sql), notAllowed, `Ravi writes Asha's ${label}`);
  }
  await byRavi('delete from saved_hooks');

  const { rows: open } = await db.query(
    `select proname from pg_proc
     where pronamespace = 'public'::regnamespace
       and has_function_privilege('anon', oid, 'execute')`,
  );
  // These four want the secret of a link; scripts/teams.test.mjs tries them.
  assert.deepEqual(
    open.map(({ proname }) => proname).sort(),
    ['comment_on_review', 'decide_on_review', 'open_review', 'read_invitation'],
    'Visitors cannot call our other functions',
  );
}

// --- Made-up owners and stolen ids ------------------------------------------
for (const [table, columns, values] of [
  ['projects', 'title, platform', "'x', 'TikTok'"],
  ['saved_hooks', 'hook_text, platform', "'x', 'TikTok'"],
  ['creator_profiles', 'is_primary', 'false'],
  [
    'generation_history',
    'mode, input_data, result_data',
    "'roast', '{}', '{}'",
  ],
  ['saved_ideas', 'title', "'x'"],
  ['scripts', 'title, platform, language', "'x', 'TikTok', 'Hindi'"],
]) {
  await refused(
    byRavi(
      `insert into ${table} (user_id, ${columns}) values ($1, ${values})`,
      [asha],
    ),
    notAllowed,
    `Ravi writes into Asha's ${table}`,
  );
}
await refused(
  addHook(byRavi, project, 'x', asha),
  notAllowed,
  "hook in Asha's name",
);
await refused(
  addHook(byRavi, project, 'x'),
  noSuchRow,
  "hook in Asha's project",
);
await refused(
  addHook(byRavi, '00000000-0000-4000-8000-000000000000', 'x'),
  noSuchRow,
  'a stolen id looks the same as one that does not exist',
);
await refused(
  byRavi(`${run}, project_id) values ('roast', '{}', '{}', $1)`, [project]),
  noSuchRow,
  "history in Asha's project",
);
await refused(
  byRavi(`insert into saved_ideas (title, project_id) values ('x', $1)`, [
    project,
  ]),
  noSuchRow,
  "idea in Asha's project",
);
await refused(
  byRavi('update saved_ideas set project_id = $1', [project]),
  noSuchRow,
  "idea moved into Asha's project",
);
await refused(
  addScript(byRavi, project),
  noSuchRow,
  "script in Asha's project",
);
await refused(
  byRavi('update scripts set project_id = $1', [project]),
  noSuchRow,
  "script moved into Asha's project",
);
await refused(
  addVersion(byRavi, script),
  noSuchRow,
  "version of Asha's script",
);
for (const [values, what] of [
  [{ project }, 'entry'],
  [{ script }, 'entry for a script'],
]) {
  await refused(addEntry(byRavi, values), noSuchRow, `${what} in Asha's work`);
}
await refused(
  byRavi('update calendar_entries set project_id = $1', [project]),
  noSuchRow,
  "entry moved into Asha's project",
);
await refused(
  byRavi('update calendar_entries set script_id = $1', [script]),
  noSuchRow,
  "entry moved to Asha's script",
);
await refused(
  addPosts(byRavi, (await addScript(byAsha, null, 'Bare')).rows[0].id),
  noSuchRow,
  "posts from Asha's script",
);
await refused(
  addProduction(byRavi, (await addScript(byAsha, null, 'Bare')).rows[0].id),
  noSuchRow,
  "filming notes on Asha's script",
);
await byAsha(`delete from scripts where title = 'Bare'`);
await refused(
  byRavi(`update script_productions set script_id = $1`, [script]),
  '23505',
  "filming notes moved onto Asha's script",
);
const ashaDna = (await byAsha('select id from creator_profiles')).rows[0].id;
await refused(
  byRavi(
    `insert into projects (title, platform, creator_profile_id) values ('x', 'TikTok', $1)`,
    [ashaDna],
  ),
  noSuchRow,
  "Asha's creator profile on Ravi's project",
);
await refused(
  byRavi('update projects set creator_profile_id = $1', [ashaDna]),
  noSuchRow,
  "Asha's creator profile added later",
);
await refused(
  byRavi('select select_project_hook($1, $2)', [project, hook]),
  'P0001',
  "choosing in Asha's project",
);
await refused(
  byRavi('select duplicate_project($1)', [project]),
  'P0001',
  "copying Asha's project",
);
await refused(
  byNobody('select duplicate_project($1)', [project]),
  notAllowed,
  'visitor copies',
);
await refused(
  byAsha('select private.handle_new_user()'),
  notAllowed,
  'private functions',
);
await refused(
  byAsha('select * from auth.users'),
  notAllowed,
  'the list of accounts',
);

// --- One idea, one project ---------------------------------------------------
{
  const start = `insert into projects (title, platform, origin_id)
     values ('From an idea', 'TikTok', $1)
     on conflict (user_id, origin_id) do nothing returning id`;
  assert.equal((await byAsha(start, ['idea-1'])).rows.length, 1);
  assert.equal(
    (await byAsha(start, ['idea-1'])).rows.length,
    0,
    'Pressing again starts nothing new',
  );
  assert.equal(
    (await byRavi(start, ['idea-1'])).rows.length,
    1,
    "Another account's ideas don't get in the way",
  );
  await byAsha(`delete from projects where origin_id = 'idea-1'`);
  assert.equal(
    (await byAsha(start, ['idea-1'])).rows.length,
    1,
    'After deleting the project it can be started again',
  );
  await byAsha(`delete from projects where origin_id = 'idea-1'`);
}

// --- Scripts: revisions and versions -----------------------------------------
{
  const save = (revision, title) =>
    byAsha(
      `update scripts set title = $3 where id = $1 and revision = $2 returning revision`,
      [script, revision, title],
    );
  assert.deepEqual((await save(1, 'Second')).rows, [{ revision: 2 }]);
  assert.equal((await save(1, 'Stale')).rows.length, 0, 'An old tab is late');
  await byAsha('update scripts set revision = 99 where id = $1', [script]);
  assert.deepEqual(
    (
      await byAsha('select title, revision from scripts where id = $1', [
        script,
      ])
    ).rows,
    [{ title: 'Second', revision: 3 }],
    'Nobody can choose a revision',
  );
  await byAsha(
    `insert into script_versions (script_id, reason, content, created_at)
     select $1, 'manual', jsonb_build_object('n', n), now() - n * interval '1 hour'
     from generate_series(1, 60) n`,
    [script],
  );
  const { rows } = await byAsha(
    `select count(*)::int as kept, max((content ->> 'n')::int) as oldest from script_versions`,
  );
  assert.deepEqual(rows, [{ kept: 50, oldest: 49 }], 'Newest 50 versions stay');
  assert.equal(
    (await byRavi('select 1 from script_versions')).rows.length,
    1,
    "Trimming one script leaves other people's versions alone",
  );
}

// --- Filming notes -------------------------------------------------------------
{
  const save = (revision, limits) =>
    byAsha(
      `update script_productions set plan = jsonb_build_object('limits', $3::text)
       where script_id = $1 and revision = $2 returning revision`,
      [script, revision, limits],
    );
  assert.deepEqual((await save(1, 'Tripod')).rows, [{ revision: 2 }]);
  assert.equal((await save(1, 'Stale')).rows.length, 0, 'An old tab is late');
  await refused(addProduction(byAsha, script), '23505', 'a second plan');
  const { rows } = await byAsha('select revision from scripts where id = $1', [
    script,
  ]);
  assert.equal(rows[0].revision, 3, 'Filming never looks like a new text');
  await byAsha(`update script_productions set progress = '{"takes": [1]}'`);
}

// --- Calendar and posts --------------------------------------------------------
{
  const add = (clientId) =>
    byAsha(
      `insert into calendar_entries (title, client_id, post_day, post_time, time_zone)
       values ('Once', $1, '2026-12-31', '23:30', 'Asia/Kolkata')
       on conflict (user_id, client_id) do nothing returning post_day, post_time`,
      [clientId],
    );
  assert.deepEqual((await add('week-1')).rows, [
    { post_day: '2026-12-31', post_time: '23:30:00' },
  ]);
  assert.equal((await add('week-1')).rows.length, 0, 'Trying again adds none');
  await addEntry(byRavi, { clientId: 'week-1' });
  await byAsha(`delete from calendar_entries where client_id = 'week-1'`);
  assert.equal(
    (await byRavi(`select 1 from calendar_entries where client_id = 'week-1'`))
      .rows.length,
    1,
  );

  await refused(addPosts(byAsha, script), '23505', 'a second set of posts');
  await addPosts(byAsha, null, 'Words of an old video');
  await addPosts(byAsha, null, 'Words of an old video');
  const { rows } = await byAsha(
    `update publish_sets set title = 'x', revision = 50 where script_id = $1 returning revision`,
    [script],
  );
  assert.deepEqual(rows, [{ revision: 2 }]);

  // Every status there is, and a transcript started twice by the same tap.
  for (const status of ['draft', 'todo', 'filmed', 'posted']) {
    await byAsha('update calendar_entries set status = $1', [status]);
  }
  const start = (by, clientId) =>
    by(
      `insert into publish_sets (transcript, client_id, revision)
       values ('Words', $1, 40)
       on conflict (user_id, client_id) do nothing returning revision`,
      [clientId],
    );
  assert.deepEqual((await start(byAsha, 'tap-1')).rows, [{ revision: 1 }]);
  assert.equal((await start(byAsha, 'tap-1')).rows.length, 0);
  assert.equal((await start(byRavi, 'tap-1')).rows.length, 1);
  for (const table of ['calendar_entries', 'publish_sets']) {
    const touched = await byAsha(
      `update ${table} set title = 'Later', updated_at = '2020-01-01'
       returning updated_at > now() - interval '1 minute' as is_new`,
    );
    assert.ok(
      touched.rows.length > 0 && touched.rows.every((row) => row.is_new),
    );
  }
  const gone = await byAsha(
    `delete from publish_sets where client_id = 'tap-1' returning 1`,
  );
  assert.equal(gone.rows.length, 1, 'Their own can be deleted');
}

// --- Final hook, copies, order ----------------------------------------------
{
  const second = (await addHook(byAsha, project, 'Second line')).rows[0].id;
  await refused(
    addHook(byAsha, project, 'Second line'),
    '23505',
    'same line twice',
  );
  const selected = async () =>
    (
      await byAsha(
        'select id from project_hooks where project_id = $1 and is_selected',
        [project],
      )
    ).rows.map(({ id }) => id);
  await byAsha('select select_project_hook($1, $2)', [project, hook]);
  assert.deepEqual(await selected(), [hook]);
  await byAsha('select select_project_hook($1, $2)', [project, second]);
  assert.deepEqual(await selected(), [second], 'Only one final hook');
  await refused(
    byAsha('update project_hooks set is_selected = true'),
    '23505',
    'two final hooks',
  );
  await refused(
    byAsha('select select_project_hook($1, $2)', [project, asha]),
    'P0001',
    'unknown hook',
  );
  assert.deepEqual(
    await selected(),
    [second],
    'A failed choice changes nothing',
  );
  const copy = (await byAsha('select duplicate_project($1) as id', [project]))
    .rows[0].id;
  const { rows } = await byAsha(
    `select p.title, p.status, count(h.id)::int as hooks,
            count(h.id) filter (where h.is_selected)::int as selected
     from projects p join project_hooks h on h.project_id = p.id
     where p.id = $1 group by p.id`,
    [copy],
  );
  assert.deepEqual(rows, [
    { title: 'Jaipur by bus (copy)', status: 'idea', hooks: 2, selected: 1 },
  ]);
  assert.deepEqual(
    (
      await byAsha(
        'select title, status, revision from scripts where project_id = $1',
        [copy],
      )
    ).rows,
    [{ title: 'Second', status: 'draft', revision: 1 }],
    'A copied project has its own copy of the script',
  );
  assert.deepEqual(
    (
      await byAsha(
        `select plan, progress from script_productions
         where script_id = (select id from scripts where project_id = $1)`,
        [copy],
      )
    ).rows,
    [{ plan: { limits: 'Tripod' }, progress: {} }],
    'The plan comes along, what was filmed does not',
  );
  await byAsha('select select_project_hook($1)', [project]);
  assert.deepEqual(await selected(), []);

  // Work inside a project moves it to the top of the list, above the copy.
  for (const [what, work] of [
    ['hook', () => addHook(byAsha, project, 'Third line')],
    [
      'script',
      () =>
        byAsha(`update scripts set title = 'Third' where id = $1`, [script]),
    ],
    [
      'take',
      () =>
        byAsha(
          `update script_productions set progress = '{"takes": [2]}' where script_id = $1`,
          [script],
        ),
    ],
  ]) {
    await byAsha(`update projects set notes = 'x' where id = $1`, [copy]);
    // This database's clock counts in milliseconds, so not in the same one.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await work();
    const { rows: order } = await byAsha(
      'select id from projects order by updated_at desc',
    );
    assert.equal(order[0].id, project, `A new ${what} moves its project up`);
  }

  // Deleting a project takes its hooks along; history, ideas and scripts stay.
  await byAsha('delete from projects where id = $1', [project]);
  assert.equal(
    (
      await byAsha('select 1 from project_hooks where project_id = $1', [
        project,
      ])
    ).rows.length,
    0,
  );
  assert.deepEqual(
    (await byAsha('select project_id from generation_history')).rows,
    [{ project_id: null }],
  );
  assert.deepEqual((await byAsha('select project_id from saved_ideas')).rows, [
    { project_id: null },
  ]);
  assert.deepEqual(
    (await byAsha('select project_id from scripts where id = $1', [script]))
      .rows,
    [{ project_id: null }],
  );
  const entries = 'select project_id, script_id from calendar_entries';
  assert.deepEqual((await byAsha(entries)).rows, [
    { project_id: null, script_id: script },
  ]);
  // Deleting a script takes its posts along; the day in the calendar stays.
  const { rows: scratch } = await byAsha(
    'insert into scripts (title, platform, language, status) select title, platform, language, status from scripts where id = $1 returning id',
    [script],
  );
  await addPosts(byAsha, scratch[0].id);
  await byAsha('update calendar_entries set script_id = $1', [scratch[0].id]);
  await byAsha('delete from scripts where id = $1', [scratch[0].id]);
  assert.deepEqual((await byAsha(entries)).rows, [
    { project_id: null, script_id: null },
  ]);
  assert.equal(
    (await byAsha('select 1 from publish_sets where script_id is not null'))
      .rows.length,
    1,
  );
}

// --- History ----------------------------------------------------------------
{
  const add = `${run}, client_id) values ('generate', '{}', '{}', $1)`;
  await byRavi(add, ['run-1']);
  await refused(byRavi(add, ['run-1']), '23505', 'the same run twice');
  await byAsha(add, ['run-1']);
  await byRavi('update user_preferences set save_history = false');
  await refused(byRavi(add, ['run-2']), notAllowed, 'history is switched off');
  await byAsha(add, ['run-2']);
  await byRavi('update user_preferences set save_history = true');
  await byRavi(
    `${run}, client_id, created_at) select 'generate', '{}', '{}', 'bulk-' || n, now() - n * interval '1 day'
     from generate_series(1, 510) n`,
  );
  const { rows } = await byRavi(
    `select count(*)::int as kept, bool_or(client_id = 'run-1') as newest from generation_history`,
  );
  assert.deepEqual(rows, [{ kept: 500, newest: true }]);
  assert.equal(
    (await byAsha('select count(*)::int as kept from generation_history'))
      .rows[0].kept,
    3,
    "Trimming one account leaves the other's history alone",
  );
}

// --- Values the forms would never send --------------------------------------
for (const [sql, label, code = '23514'] of [
  [
    `insert into projects (title, platform) values ('   ', 'TikTok')`,
    'empty title',
  ],
  [
    `insert into projects (title, platform) values ('x', 'Vimeo')`,
    'unknown platform',
  ],
  [`update projects set status = 'viral'`, 'unknown status'],
  [`update creator_profiles set personality = '{rude}'`, 'unknown trait'],
  [
    `update creator_profiles set words_to_avoid = array_fill('x'::text, array[16])`,
    'too many words',
  ],
  [
    `update creator_profiles set sub_niches = array[repeat('x', 500)]`,
    'too much text',
  ],
  [
    `update profiles set avatar_path = '${ravi}/face.webp'`,
    "someone else's picture",
  ],
  [`update profiles set username = 'Not Allowed'`, 'bad username'],
  [`update saved_ideas set goal = 'fame'`, 'unknown goal'],
  [`update saved_ideas set shots = '{a,b,c,d,e,f,g,h,i}'`, 'too many shots'],
  [`update scripts set target_seconds = 31`, 'unknown length'],
  [`update scripts set scenes = '{}'`, 'scenes that are not a list'],
  [
    `update scripts set scenes = (select jsonb_agg(n) from generate_series(1, 41) n)`,
    'too many scenes',
  ],
  [
    `update scripts set brief = jsonb_build_object('idea', repeat('x', 16000))`,
    'a brief that is too long',
  ],
  [
    `insert into script_versions (script_id, reason, content) values ('${script}', 'x', '{}')`,
    'unknown reason',
  ],
  [`update script_productions set plan = '[]'`, 'a plan that is a list'],
  [`update script_productions set progress = '1'`, 'progress that is a number'],
  [`update calendar_entries set status = 'viral'`, 'unknown entry status'],
  [
    `update calendar_entries set post_day = '2026-02-31'`,
    'a day that is not',
    '22008',
  ],
  [`update calendar_entries set post_time = '10:00'`, 'a time without a day'],
  [
    `update calendar_entries set post_day = '2026-12-22', post_time = '10:00'`,
    'a time without its zone',
  ],
  [
    `update calendar_entries set post_day = '2026-12-22', post_time = '10:00', time_zone = 'x''; drop'`,
    'a zone that is none',
  ],
  [
    `update calendar_entries set post_time = '10:00', time_zone = 'UTC'`,
    'a time and a zone without a day',
  ],
  [`update calendar_entries set client_id = ''`, 'an entry without an id'],
  [`update calendar_entries set title = '  '`, 'an entry without a title'],
  [
    `update calendar_entries set title = repeat('x', 121)`,
    'a title that is too long',
  ],
  [`update calendar_entries set platform = 'Orkut'`, 'an unknown platform'],
  [`update calendar_entries set purpose = 'fame'`, 'an unknown purpose'],
  [
    `update calendar_entries set notes = repeat('x', 2001)`,
    'notes that are too long',
  ],
  [
    `update calendar_entries set idea = jsonb_build_object('x', repeat('x', 12000))`,
    'an idea that is too long',
  ],
  [`update calendar_entries set film_minutes = 0`, 'no time to film'],
  [`update calendar_entries set film_minutes = 601`, 'more than a day of it'],
  [`update calendar_entries set idea = '[]'`, 'an idea that is a list'],
  [`update user_preferences set time_zone = ''`, 'an empty zone'],
  [`update publish_sets set versions = '{}'`, 'versions that are no list'],
  [
    `update publish_sets set versions = '[1, 2, 3, 4]'`,
    'more versions than platforms',
  ],
  [
    `update publish_sets set versions = jsonb_build_array(repeat('x', 120000))`,
    'versions that are too long',
  ],
  [`update publish_sets set client_id = ''`, 'posts without an id'],
  [
    `update publish_sets set title = repeat('x', 121)`,
    'a posts title that is too long',
  ],
  [`update publish_sets set language = 'French'`, 'an unknown language'],
  [
    `insert into publish_sets (title) values ('From nothing')`,
    'posts made from nothing',
  ],
  [
    `insert into publish_sets (transcript) values ('  ')`,
    'posts made from spaces',
  ],
  [
    `update publish_sets set transcript = 'x' where script_id is not null`,
    'posts with two sources',
  ],
  [
    `insert into publish_sets (transcript) values (repeat('x', 12001))`,
    'a transcript that is too long',
  ],
  ...['plan', 'progress'].map((column) => [
    `update script_productions set ${column} = jsonb_build_object('x', repeat('x', 240000))`,
    `a ${column} that is too long`,
  ]),
]) {
  await refused(byAsha(sql), code, label);
}
await refused(
  byAsha("insert into creator_profiles (niche) values ('second')"),
  '23505',
  'a second primary profile',
);
await refused(
  byAsha(
    `insert into creator_profiles (is_primary) select false from generate_series(1, 10)`,
  ),
  'P0001',
  'more profiles than an account may have',
);

// --- How much one account may keep ------------------------------------------
{
  const { rows } = await db.query(
    `select tgrelid::regclass::text as name,
            substring(pg_get_triggerdef(oid) from 'limit_rows\\(''(\\d+)''\\)') as most
     from pg_trigger where pg_get_triggerdef(oid) like '%limit_rows%'`,
  );
  assert.deepEqual(
    Object.fromEntries(rows.map(({ name, most }) => [name, most])),
    {
      creator_profiles: '10',
      projects: '1000',
      project_hooks: '10000',
      saved_hooks: '1000',
      saved_ideas: '1000',
      scripts: '1000',
      script_versions: '20000',
      calendar_entries: '3000',
      publish_sets: '1000',
      research_sources: '1000',
      posted_videos: '3000',
      metric_snapshots: '20000',
      deal_contacts: '1000',
      deals: '1000',
      deal_deliverables: '3000',
      deal_payments: '3000',
    },
  );
  const add = `insert into saved_hooks (hook_text, platform)
     select 'Line ' || n, 'TikTok' from generate_series(1, $1::int) n`;
  await refused(byRavi(add, [1001]), 'P0001', 'more hooks than may be kept');
  await byRavi(add, [1000]);
  await byAsha(add, [1]);
}

// --- Pictures ---------------------------------------------------------------
{
  const upload = `insert into storage.objects (bucket_id, name) values ('avatars', $1)`;
  await byAsha(upload, [`${asha}/face.webp`]);
  await refused(
    byRavi(upload, [`${asha}/other.webp`]),
    notAllowed,
    "Asha's folder",
  );
  await refused(byRavi(upload, ['loose.webp']), notAllowed, 'no folder');
  await refused(
    byNobody(upload, [`${asha}/x.webp`]),
    notAllowed,
    'visitor uploads',
  );
  for (const sql of [
    'select 1 from storage.objects',
    `update storage.objects set name = '${ravi}/taken.webp' returning 1`,
    'delete from storage.objects returning 1',
  ]) {
    assert.equal((await byRavi(sql)).rows.length, 0, sql);
  }
  await byRavi(upload, [`${ravi}/face.webp`]);
  await refused(
    byRavi(`update storage.objects set name = '${asha}/swapped.webp'`),
    notAllowed,
    "Ravi's picture into Asha's folder",
  );
  const { rows } = await db.query(
    'select public, file_size_limit from storage.buckets',
  );
  assert.deepEqual(rows, [{ public: false, file_size_limit: 1048576 }]);
}

// --- Leaving ----------------------------------------------------------------
await db.query('delete from auth.users where id = $1', [asha]);
for (const [table, { owner }] of Object.entries(tables)) {
  const { rows } = await db.query(
    `select 1 from ${table} where ${owner} = $1`,
    [asha],
  );
  assert.equal(rows.length, 0, `${table} goes with the account`);
}

await db.close();

// --- An account from Phase 1 gets the new tables ------------------------------
{
  const old = await openEmptyDatabase();
  const isPhase1 = (file) => file < '20261223';
  assert.equal((await runMigrations(old, isPhase1)).length, 3);
  const { id } = (
    await old.query(
      `insert into auth.users (email, raw_user_meta_data)
       values ('early@example.com', '{"full_name": "Early"}') returning id`,
    )
  ).rows[0];
  const byEarly = (sql, values) =>
    actAs(old, id, (tx) => tx.query(sql, values));
  const early = (
    await byEarly(
      `insert into projects (title, platform, notes) values ('Before', 'TikTok', 'Keep') returning id`,
    )
  ).rows[0].id;
  await byEarly(
    `insert into project_hooks (project_id, hook_text, platform) values ($1, 'First line', 'TikTok')`,
    [early],
  );
  await byEarly(
    `insert into saved_hooks (hook_text, platform) values ('Kept', 'TikTok')`,
  );
  await byEarly(`${run}, project_id) values ('roast', '{}', '{}', $1)`, [
    early,
  ]);
  await byEarly(`update user_preferences set theme = 'night'`);
  const everything = async () => {
    const found = {};
    for (const table of [
      ...['profiles', 'creator_profiles', 'user_preferences', 'projects'],
      ...['project_hooks', 'saved_hooks', 'generation_history'],
    ]) {
      const { rows } = await old.query(
        `select to_jsonb(t) as row from ${table} t`,
      );
      found[table] = rows.map(({ row }) => {
        // Everything that was there stays a person's own.
        assert.equal(row.team_id ?? null, null);
        delete row.team_id;
        return row;
      });
    }
    return found;
  };
  const before = await everything();
  await runMigrations(old, (file) => !isPhase1(file));
  const after = await everything();
  for (const row of after.projects) {
    assert.equal(row.origin_id, null);
    delete row.origin_id;
  }
  for (const row of after.user_preferences) {
    assert.equal(row.time_zone, null);
    delete row.time_zone;
    assert.equal(row.save_results, null, 'Nobody agreed by being here first');
    delete row.save_results;
  }
  assert.deepEqual(after, before, 'Upgrading changes nothing already there');
  await byEarly(
    `insert into scripts (title, platform, language, project_id) values ('New', 'TikTok', 'Hindi', $1)`,
    [early],
  );
  const copy = await byEarly('select duplicate_project($1) as id', [early]);
  assert.ok(copy.rows[0].id, 'The old project works with the new functions');
  assert.equal(
    (
      await byEarly('select 1 from scripts where project_id = $1', [
        copy.rows[0].id,
      ])
    ).rows.length,
    1,
  );
  assert.equal(
    (await byEarly('select 1 from script_productions')).rows.length,
    0,
    'A script nobody planned gets no empty plan',
  );
  await old.close();
}

console.log('Accounts are separated, relations are safe, and limits hold.');
